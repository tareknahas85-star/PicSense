const { contextBridge, ipcRenderer, webUtils } = require('electron');

const invoke = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld('picsenseAPI', {
  getAppInfo: invoke('picsense:get-app-info'),
  getModels: invoke('picsense:get-models'),
  getSettings: invoke('picsense:get-settings'),
  getPrefs: invoke('picsense:get-prefs'),
  savePrefs: invoke('picsense:save-prefs'),
  resetPrefs: invoke('picsense:reset-prefs'),
  saveApiKey: invoke('picsense:save-api-key'),
  clearApiKey: invoke('picsense:clear-api-key'),
  testApiKey: invoke('picsense:test-api-key'),
  pickFiles: invoke('picsense:pick-files'),
  pickFolder: invoke('picsense:pick-folder'),
  ingestFiles: invoke('picsense:ingest-files'),
  retryItem: invoke('picsense:retry-item'),
  retryFailed: invoke('picsense:retry-failed'),
  analyzeLocal: invoke('picsense:analyze-local'),
  pauseQueue: invoke('picsense:pause-queue'),
  resumeQueue: invoke('picsense:resume-queue'),
  cancelQueue: invoke('picsense:cancel-queue'),
  getQueueState: invoke('picsense:get-queue-state'),
  scanDuplicates: invoke('picsense:scan-duplicates'),
  updateItemMeta: invoke('picsense:update-item-meta'),
  deleteFiles: invoke('picsense:delete-files'),
  organizeFiles: invoke('picsense:organize-files'),
  exportResults: invoke('picsense:export-results'),
  getHistory: invoke('picsense:get-history'),
  clearHistory: invoke('picsense:clear-history'),
  getDetailPreview: invoke('picsense:get-detail-preview'),
  revealInFolder: invoke('picsense:reveal-in-folder'),
  openDataFolder: invoke('picsense:open-data-folder'),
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
  },
  onQueueState: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('picsense:queue-state', listener);
    return () => ipcRenderer.removeListener('picsense:queue-state', listener);
  }
});
