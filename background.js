chrome.runtime.onInstalled.addListener(() => {
  console.log('Extension Bisect Manager installed');
});

chrome.management.onEnabled.addListener((info) => {
  console.log(`Extension enabled: ${info.name}`);
});

chrome.management.onDisabled.addListener((info) => {
  console.log(`Extension disabled: ${info.name}`);
});