chrome.runtime.onInstalled.addListener(() => {
  console.log('Extension Bisect Manager installed');
});

chrome.management.onEnabled.addListener((info) => {
  console.log(`Extension enabled: ${info.name}`);
});

chrome.management.onDisabled.addListener((info) => {
  console.log(`Extension disabled: ${info.name}`);
});

// Handle messages from popup for storage operations
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'saveBisectState') {
    if (request.state) {
      chrome.storage.local.set({ bisectState: request.state }, () => {
        sendResponse({ success: true });
      });
    } else {
      chrome.storage.local.remove('bisectState', () => {
        sendResponse({ success: true });
      });
    }
    return true; // Keep message channel open for async response
  }
  
  if (request.action === 'getBisectState') {
    chrome.storage.local.get('bisectState', (result) => {
      sendResponse({ state: result.bisectState });
    });
    return true; // Keep message channel open for async response
  }
});