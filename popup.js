class ExtensionManager {
  constructor() {
    this.extensions = [];
    this.bisectState = null;
    this.init();
  }

  async init() {
    await this.loadExtensions();
    this.setupEventListeners();
    this.render();
  }

  async loadExtensions() {
    this.extensions = await chrome.management.getAll();
    this.extensions = this.extensions
      .filter(ext => ext.id !== chrome.runtime.id)
      .sort((a, b) => a.name.localeCompare(b.name));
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
    for (const ext of this.extensions) {
      if (ext.id !== chrome.runtime.id) {
        await chrome.management.setEnabled(ext.id, enable);
      }
    }
    await this.loadExtensions();
    this.render();
  }

  startBisect() {
    const enabledExtensions = this.extensions.filter(ext => ext.enabled);
    
    if (enabledExtensions.length === 0) {
      alert('No extensions are enabled to bisect');
      return;
    }

    this.bisectState = {
      suspects: enabledExtensions.map(ext => ext.id),
      history: []
    };

    this.performBisectStep();
    document.getElementById('bisectPanel').classList.remove('hidden');
    document.getElementById('bisectMode').disabled = true;
  }

  async performBisectStep() {
    if (this.bisectState.suspects.length === 1) {
      alert(`Found problematic extension: ${this.extensions.find(ext => ext.id === this.bisectState.suspects[0]).name}`);
      this.cancelBisect();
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

    document.getElementById('bisectGroup').textContent = `Testing ${secondHalf.length} extensions`;
    await this.loadExtensions();
    this.render();
  }

  async bisectGood() {
    // The problem was in the disabled group
    this.bisectState.suspects = this.bisectState.currentTest.disabled;
    this.bisectState.history.push('good');
    await this.performBisectStep();
  }

  async bisectBad() {
    // The problem is in the enabled group
    this.bisectState.suspects = this.bisectState.currentTest.enabled;
    this.bisectState.history.push('bad');
    await this.performBisectStep();
  }

  async cancelBisect() {
    this.bisectState = null;
    document.getElementById('bisectPanel').classList.add('hidden');
    document.getElementById('bisectMode').disabled = false;
    await this.loadExtensions();
    this.render();
  }

  async toggleExtension(id, enabled) {
    await chrome.management.setEnabled(id, enabled);
    await this.loadExtensions();
    this.render();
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
      
      const icon = ext.icons && ext.icons.length > 0 
        ? ext.icons[ext.icons.length - 1].url 
        : 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMzIiIGhlaWdodD0iMzIiIHZpZXdCb3g9IjAgMCAzMiAzMiIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHJlY3Qgd2lkdGg9IjMyIiBoZWlnaHQ9IjMyIiByeD0iOCIgZmlsbD0iI0U1RTVFNSIvPgo8L3N2Zz4=';

      item.innerHTML = `
        <div class="extension-info">
          <img src="${icon}" alt="${ext.name}" class="extension-icon">
          <div class="extension-details">
            <div class="extension-name">${ext.name}</div>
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