class ExtensionManager {
  constructor() {
    this.extensions = [];
    this.bisectState = null;
    this.problematicExtensions = new Set();
    this.init();
  }

  async init() {
    await this.loadExtensions();
    await this.restoreBisectState();
    this.setupEventListeners();
    this.render();
  }

  async restoreBisectState() {
    try {
      const response = await chrome.runtime.sendMessage({ action: 'getBisectState' });
      if (response.state) {
        this.bisectState = response.state;
        document.getElementById('bisectPanel').classList.remove('hidden');
        document.getElementById('bisectMode').disabled = true;
        document.getElementById('bisectGroup').textContent = `Testing ${this.bisectState.currentTest?.enabled?.length || 0} extensions`;
      }
    } catch (error) {
      console.error('Error restoring bisect state:', error);
    }
  }

  async saveBisectState() {
    try {
      await chrome.runtime.sendMessage({ 
        action: 'saveBisectState', 
        state: this.bisectState 
      });
    } catch (error) {
      console.error('Error saving bisect state:', error);
    }
  }

  showNotification(message, type = 'error') {
    const notificationsContainer = document.getElementById('notifications');
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.textContent = message;
    
    notificationsContainer.appendChild(notification);
    
    // Auto-remove after 5 seconds
    setTimeout(() => {
      if (notification.parentNode) {
        notification.parentNode.removeChild(notification);
      }
    }, 5000);
    
    // Keep only last 3 notifications
    const notifications = notificationsContainer.children;
    while (notifications.length > 3) {
      notificationsContainer.removeChild(notifications[0]);
    }
  }

  async retryOperation(operation, maxRetries = 2, delay = 500) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return await operation();
      } catch (error) {
        console.log(`Attempt ${attempt} failed:`, error.message);
        if (attempt === maxRetries) {
          throw error;
        }
        await new Promise(resolve => setTimeout(resolve, delay * attempt));
      }
    }
  }

  isProblematicExtensionType(ext) {
    // Known problematic extension patterns
    const problematicPatterns = [
      /new tab/i,
      /quote/i,
      /random/i,
      /newtab/i,
      /startup/i,
      /homepage/i
    ];
    
    const problematicTypes = [
      'new-tab-page'
    ];
    
    return problematicPatterns.some(pattern => 
      pattern.test(ext.name) || pattern.test(ext.description || '')
    ) || problematicTypes.includes(ext.type);
  }

  async loadExtensions() {
    try {
      const allExtensions = await chrome.management.getAll();
      console.log('All extensions from API:', allExtensions);
      
      this.extensions = allExtensions
        .filter(ext => ext.id !== chrome.runtime.id)
        .sort((a, b) => a.name.localeCompare(b.name));
        
      console.log('Filtered extensions:', this.extensions);
    } catch (error) {
      console.error('Error loading extensions:', error);
      this.extensions = [];
    }
  }

  setupEventListeners() {
    document.getElementById('searchBox').addEventListener('input', (e) => {
      this.filterExtensions(e.target.value);
    });

    document.getElementById('enableAll').addEventListener('click', () => {
      this.bulkToggle(true);
    });

    document.getElementById('disableAll').addEventListener('click', () => {
      this.bulkToggle(false);
    });

    document.getElementById('bisectMode').addEventListener('click', () => {
      this.startBisect();
    });

    document.getElementById('bisectGood').addEventListener('click', () => {
      this.bisectGood();
    });

    document.getElementById('bisectBad').addEventListener('click', () => {
      this.bisectBad();
    });

    document.getElementById('bisectCancel').addEventListener('click', () => {
      this.cancelBisect();
    });
  }

  filterExtensions(query) {
    const items = document.querySelectorAll('.extension-item');
    const lowerQuery = query.toLowerCase();
    
    items.forEach(item => {
      const name = item.querySelector('.extension-name').textContent.toLowerCase();
      if (name.includes(lowerQuery)) {
        item.style.display = '';
      } else {
        item.style.display = 'none';
      }
    });
  }

  async bulkToggle(enable) {
    const button = enable ? document.getElementById('enableAll') : document.getElementById('disableAll');
    const originalText = button.textContent;
    
    try {
      let processed = 0;
      let failed = 0;
      const total = this.extensions.length;
      button.disabled = true;
      
      for (const ext of this.extensions) {
        if (ext.id !== chrome.runtime.id) {
          // Skip known problematic extensions
          if (this.problematicExtensions.has(ext.id)) {
            this.showNotification(`Skipping problematic extension: ${ext.name}`, 'warning');
            continue;
          }
          
          try {
            await this.retryOperation(async () => {
              await chrome.management.setEnabled(ext.id, enable);
            });
            processed++;
            button.textContent = `${processed}/${total}`;
            
            // Add small delay to prevent overwhelming the system
            if (processed % 5 === 0) {
              await new Promise(resolve => setTimeout(resolve, 100));
            }
          } catch (error) {
            failed++;
            this.problematicExtensions.add(ext.id);
            this.showNotification(`Failed to toggle ${ext.name}: ${error.message}`, 'error');
            console.error(`Failed to ${enable ? 'enable' : 'disable'} extension ${ext.name}:`, error);
          }
        }
      }
      
      await this.loadExtensions();
      this.render();
      
      if (failed > 0) {
        this.showNotification(`Completed with ${failed} failures. Problematic extensions will be skipped in future operations.`, 'warning');
      } else if (processed > 0) {
        this.showNotification(`Successfully ${enable ? 'enabled' : 'disabled'} ${processed} extensions`, 'success');
      }
    } catch (error) {
      this.showNotification(`Bulk operation failed: ${error.message}`, 'error');
      console.error('Bulk toggle error:', error);
    } finally {
      button.disabled = false;
      button.textContent = originalText;
    }
  }

  async startBisect() {
    const enabledExtensions = this.extensions.filter(ext => ext.enabled);
    
    if (enabledExtensions.length === 0) {
      alert('No extensions are enabled to bisect');
      return;
    }

    this.bisectState = {
      suspects: enabledExtensions.map(ext => ext.id),
      history: [],
      originallyEnabled: enabledExtensions.map(ext => ext.id)
    };

    await this.saveBisectState();
    this.performBisectStep();
    document.getElementById('bisectPanel').classList.remove('hidden');
    document.getElementById('bisectMode').disabled = true;
  }

  async performBisectStep() {
    if (this.bisectState.suspects.length === 1) {
      alert(`Found problematic extension: ${this.extensions.find(ext => ext.id === this.bisectState.suspects[0]).name}`);
      await this.cancelBisect();
      return;
    }

    if (this.bisectState.suspects.length === 0) {
      alert('No problematic extension found');
      await this.cancelBisect();
      return;
    }

    const midpoint = Math.floor(this.bisectState.suspects.length / 2);
    const firstHalf = this.bisectState.suspects.slice(0, midpoint);
    const secondHalf = this.bisectState.suspects.slice(midpoint);

    // Disable first half for testing
    for (const id of firstHalf) {
      await chrome.management.setEnabled(id, false);
    }

    // Keep second half enabled
    for (const id of secondHalf) {
      await chrome.management.setEnabled(id, true);
    }

    this.bisectState.currentTest = {
      disabled: firstHalf,
      enabled: secondHalf
    };

    await this.saveBisectState();
    document.getElementById('bisectGroup').textContent = `Testing ${secondHalf.length} extensions`;
    await this.loadExtensions();
    this.render();
  }

  async bisectGood() {
    // The problem was in the disabled group
    this.bisectState.suspects = this.bisectState.currentTest.disabled;
    this.bisectState.history.push('good');
    await this.saveBisectState();
    await this.performBisectStep();
  }

  async bisectBad() {
    // The problem is in the enabled group
    this.bisectState.suspects = this.bisectState.currentTest.enabled;
    this.bisectState.history.push('bad');
    await this.saveBisectState();
    await this.performBisectStep();
  }

  async cancelBisect() {
    this.bisectState = null;
    await this.saveBisectState();
    document.getElementById('bisectPanel').classList.add('hidden');
    document.getElementById('bisectMode').disabled = false;
    await this.loadExtensions();
    this.render();
  }

  async toggleExtension(id, enabled) {
    const ext = this.extensions.find(e => e.id === id);
    const extName = ext ? ext.name : id;
    
    // Add visual feedback
    const extElement = document.querySelector(`[data-id="${id}"]`)?.closest('.extension-item');
    if (extElement) {
      extElement.classList.add('processing');
    }
    
    try {
      // Special handling for potentially problematic extensions
      const isProblematic = ext && this.isProblematicExtensionType(ext);
      if (isProblematic) {
        this.showNotification(`${extName} may require special handling - attempting carefully...`, 'warning');
        
        // Use longer delays for problematic extensions
        await this.retryOperation(async () => {
          await chrome.management.setEnabled(id, enabled);
        }, 3, 1000); // 3 retries with 1s delay
      } else {
        await this.retryOperation(async () => {
          await chrome.management.setEnabled(id, enabled);
        });
      }
      
      await this.loadExtensions();
      this.render();
      
      // Remove from problematic list if it succeeded
      if (this.problematicExtensions.has(id)) {
        this.problematicExtensions.delete(id);
        this.showNotification(`${extName} is working again`, 'success');
      }
    } catch (error) {
      this.problematicExtensions.add(id);
      
      // More detailed error message for specific extension types
      let errorMsg = `Failed to toggle ${extName}`;
      if (ext && this.isProblematicExtensionType(ext)) {
        errorMsg += ` (New Tab extensions often conflict with Chrome's management system)`;
      }
      errorMsg += `: ${error.message}`;
      
      this.showNotification(errorMsg, 'error');
      console.error(`Extension details:`, ext);
      console.error(`Failed to toggle extension ${extName}:`, error);
      
      // Revert the toggle switch if the operation failed
      await this.loadExtensions();
      this.render();
    } finally {
      if (extElement) {
        extElement.classList.remove('processing');
      }
    }
  }

  render() {
    const listElement = document.getElementById('extensionList');
    listElement.innerHTML = '';

    const enabledCount = this.extensions.filter(ext => ext.enabled).length;
    document.getElementById('enabledCount').textContent = enabledCount;
    document.getElementById('totalCount').textContent = this.extensions.length;

    this.extensions.forEach(ext => {
      const item = document.createElement('div');
      item.className = 'extension-item';
      
      // Mark problematic extensions visually
      if (this.problematicExtensions.has(ext.id)) {
        item.classList.add('error');
      }
      
      const icon = ext.icons && ext.icons.length > 0 
        ? ext.icons[ext.icons.length - 1].url 
        : 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMzIiIGhlaWdodD0iMzIiIHZpZXdCb3g9IjAgMCAzMiAzMiIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHJlY3Qgd2lkdGg9IjMyIiBoZWlnaHQ9IjMyIiByeD0iOCIgZmlsbD0iI0U1RTVFNSIvPgo8L3N2Zz4=';

      let problemBadge = '';
      if (this.problematicExtensions.has(ext.id)) {
        problemBadge = '<span style="color: #f56565; font-size: 10px;"> ⚠️</span>';
      } else if (this.isProblematicExtensionType(ext)) {
        problemBadge = '<span style="color: #ed8936; font-size: 10px;" title="May require special handling"> ⚡</span>';
      }
      
      item.innerHTML = `
        <div class="extension-info">
          <img src="${icon}" alt="${ext.name}" class="extension-icon">
          <div class="extension-details">
            <div class="extension-name">${ext.name}${problemBadge}</div>
            <div class="extension-version">v${ext.version}</div>
          </div>
        </div>
        <label class="toggle-switch">
          <input type="checkbox" ${ext.enabled ? 'checked' : ''} data-id="${ext.id}">
          <span class="toggle-slider"></span>
        </label>
      `;

      const toggle = item.querySelector('input[type="checkbox"]');
      toggle.addEventListener('change', (e) => {
        this.toggleExtension(ext.id, e.target.checked);
      });

      listElement.appendChild(item);
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new ExtensionManager();
});