const { contextBridge, ipcRenderer, webUtils } = require('electron');

const invoke = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld('picsenseAPI', {
  getAppInfo: invoke('picsense:get-app-info'),
  getSettings: invoke('picsense:get-settings'),
  saveApiKey: invoke('picsense:save-api-key'),
  clearApiKey: invoke('picsense:clear-api-key'),
  testApiKey: invoke('picsense:test-api-key'),
  pickFiles: invoke('picsense:pick-files'),
  ingestFiles: invoke('picsense:ingest-files'),
  retryItem: invoke('picsense:retry-item'),
  retryFailed: invoke('picsense:retry-failed'),
  scanDuplicates: invoke('picsense:scan-duplicates'),
  deleteFiles: invoke('picsense:delete-files'),
  getHistory: invoke('picsense:get-history'),
  clearHistory: invoke('picsense:clear-history'),
  getDetailPreview: invoke('picsense:get-detail-preview'),
  revealInFolder: invoke('picsense:reveal-in-folder'),
  openAiStudio: invoke('picsense:open-ai-studio'),
  checkUpdate: invoke('picsense:check-update'),
  openRelease: invoke('picsense:open-release'),
  openGithub: invoke('picsense:open-github'),
  setTheme: (theme) => ipcRenderer.send('picsense:set-theme', theme),
  setLang: (lang) => ipcRenderer.send('picsense:set-lang', lang),
  getPathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return '';
    }
  },
  onAnalysisUpdate: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('picsense:analysis-update', listener);
    return () => ipcRenderer.removeListener('picsense:analysis-update', listener);
  }
});
