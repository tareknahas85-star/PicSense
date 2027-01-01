const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { pathToFileURL } = require('url');
const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  shell,
  session,
  Menu,
  nativeTheme,
} = require('electron');

// Allow isolated userData path during automated testing
const isIsolatedTest = Boolean(process.env.PICSENSE_USER_DATA_DIR);
if (isIsolatedTest) {
  app.setPath('userData', path.resolve(process.env.PICSENSE_USER_DATA_DIR));
}

const { saveApiKey, getApiKey, clearApiKey, getSettingsSummary } = require('./keyStore');
const { getSettings, updateSettings, resetSettings } = require('./settingsStore');
const {
  getAllHistory,
  upsertHistoryItems,
  updateHistoryItem,
  updateHashesBatch,
  removeHistoryItems,
  clearHistory,
  hasKnownPath,
  flushHistory,
  getHistoryPath,
} = require('./historyStore');
const {
  ALLOWED_EXTENSIONS,
  isSupportedImagePath,
  collectImagePaths,
  inspectAndThumb,
  findDuplicateGroups,
  getDetailPreview,
} = require('./imageProcessor');
const {
  testApiKeyWithGemini,
  GEMINI_MODEL,
  GEMINI_CANDIDATE_MODELS,
  VALID_CATEGORIES,
  PicSenseError,
} = require('./geminiService');
const { AnalysisQueue } = require('./analysisQueue');
const { checkLatest, isAllowedReleaseUrl, RELEASE_URL_PREFIX } = require('./updater');
const { msg } = require('./messages');

const CSP_HEADER = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self' data: blob:",
  "connect-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

let mainWindow = null;
let analysisQueue = null;
let currentLang = 'ar';
let currentThemeMode = 'light';
const sessionItemsMap = new Map();

// Prevent duplicate app instances racing on history/secrets files
if (!isIsolatedTest) {
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
  } else {
    app.on('second-instance', () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
      }
    });
  }
}

function getEffectiveBg(themeMode) {
  const resolved =
    themeMode === 'system' ? (nativeTheme.shouldUseDarkColors ? 'dark' : 'light') : themeMode;
  return resolved === 'dark' ? '#0B192C' : '#F4F7FB';
}

function isKnownAppPath(filePath) {
  if (!filePath || typeof filePath !== 'string') return false;
  const resolved = path.resolve(filePath).toLowerCase();
  for (const item of sessionItemsMap.values()) {
    if (item?.filePath && path.resolve(item.filePath).toLowerCase() === resolved) {
      return true;
    }
  }
  return hasKnownPath(resolved);
}

function findSessionItemByPath(filePath) {
  if (!filePath || typeof filePath !== 'string') return null;
  const resolved = path.resolve(filePath).toLowerCase();
  for (const item of sessionItemsMap.values()) {
    if (item?.filePath && path.resolve(item.filePath).toLowerCase() === resolved) {
      return item;
    }
  }
  return null;
}

function toCsvCell(val) {
  const str = String(val ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildCsvReport(items) {
  const headers = [
    'fileName',
    'filePath',
    'status',
    'decision',
    'category',
    'quality',
    'reason',
    'fileSize',
    'originalWidth',
    'originalHeight',
    'isDuplicate',
    'dupGroupId',
    'dupType',
    'dupRecommendedKeep',
    'model',
    'analyzedAt',
  ];
  const rows = [headers.join(',')];
  for (const item of items) {
    rows.push(headers.map(h => toCsvCell(item?.[h])).join(','));
  }
  return '\uFEFF' + rows.join('\r\n');
}

function createMainWindow() {
  const prefs = getSettings();
  currentLang = prefs.lang === 'en' ? 'en' : 'ar';
  currentThemeMode = prefs.themeMode || 'light';
  nativeTheme.themeSource = currentThemeMode;

  const iconPng = path.join(__dirname, '../../build/icon.png');
  const iconOpt = fs.existsSync(iconPng) ? iconPng : undefined;
  const wb = prefs.windowBounds || {};

  mainWindow = new BrowserWindow({
    width: wb.width || 1360,
    height: wb.height || 860,
    x: Number.isFinite(wb.x) ? wb.x : undefined,
    y: Number.isFinite(wb.y) ? wb.y : undefined,
    minWidth: 900,
    minHeight: 640,
    show: false,
    backgroundColor: getEffectiveBg(currentThemeMode),
    title: msg(currentLang, 'appTitle'),
    autoHideMenuBar: true,
    icon: iconOpt,
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: false,
    },
  });

  if (wb.maximized) {
    mainWindow.maximize();
  }

  Menu.setApplicationMenu(null);

  let boundsSaveTimer = null;
  const persistBounds = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const maximized = mainWindow.isMaximized();
    const bounds = maximized ? mainWindow.getNormalBounds() : mainWindow.getBounds();
    updateSettings({
      windowBounds: {
        width: bounds.width,
        height: bounds.height,
        x: bounds.x,
        y: bounds.y,
        maximized,
      },
    });
  };
  const scheduleBoundsSave = () => {
    if (boundsSaveTimer) clearTimeout(boundsSaveTimer);
    boundsSaveTimer = setTimeout(persistBounds, 300);
  };

  mainWindow.on('resize', scheduleBoundsSave);
  mainWindow.on('move', scheduleBoundsSave);
  mainWindow.on('close', persistBounds);

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const rendererDir = path.join(__dirname, '../renderer');
    const allowedPrefix = pathToFileURL(rendererDir + path.sep).href;
    if (!url.startsWith(allowedPrefix)) {
      event.preventDefault();
    }
  });

  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents) {
    mainWindow.webContents.send(channel, payload);
  }
}

function setupCsp() {
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const responseHeaders = {
      ...details.responseHeaders,
      'Content-Security-Policy': [CSP_HEADER],
    };
    callback({ responseHeaders });
  });
}

function registerIpcHandlers() {
  analysisQueue = new AnalysisQueue(
    update => {
      const existing = sessionItemsMap.get(update.id);
      if (existing) {
        sessionItemsMap.set(update.id, { ...existing, ...update });
      }
      sendToRenderer('picsense:analysis-update', update);
    },
    {
      getLang: () => currentLang,
      getConcurrency: () => getSettings().concurrency,
      getPreferredModel: () => getSettings().preferredModel,
      onStateChange: queueState => sendToRenderer('picsense:queue-state', queueState),
    }
  );

  ipcMain.handle('picsense:get-app-info', () => ({
    name: 'PicSense',
    version: app.getVersion(),
    model: getSettings().preferredModel || GEMINI_MODEL,
    defaultModel: GEMINI_MODEL,
    supportedExtensions: Array.from(ALLOWED_EXTENSIONS),
    historyPath: getHistoryPath(),
    userDataPath: app.getPath('userData'),
  }));

  ipcMain.handle('picsense:get-models', () => ({
    defaultModel: GEMINI_MODEL,
    models: GEMINI_CANDIDATE_MODELS,
  }));

  ipcMain.handle('picsense:get-settings', () => getSettingsSummary());

  ipcMain.handle('picsense:get-prefs', () => getSettings());

  ipcMain.handle('picsense:save-prefs', (_event, patch = {}) => {
    const updated = updateSettings(patch);
    if (patch.lang) {
      currentLang = updated.lang;
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.setTitle(msg(currentLang, 'appTitle'));
      }
    }
    if (patch.themeMode) {
      currentThemeMode = updated.themeMode;
      nativeTheme.themeSource = currentThemeMode;
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.setBackgroundColor(getEffectiveBg(currentThemeMode));
      }
    }
    return updated;
  });

  ipcMain.handle('picsense:reset-prefs', () => {
    const updated = resetSettings();
    currentLang = updated.lang;
    currentThemeMode = updated.themeMode;
    nativeTheme.themeSource = currentThemeMode;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setTitle(msg(currentLang, 'appTitle'));
      mainWindow.setBackgroundColor(getEffectiveBg(currentThemeMode));
    }
    return updated;
  });

  ipcMain.handle('picsense:save-api-key', (_event, rawKey) => {
    try {
      return saveApiKey(rawKey, currentLang);
    } catch (err) {
      return {
        ok: false,
        errorCode: 'INVALID_INPUT',
        message: err?.message || msg(currentLang, 'keySaveFailed'),
      };
    }
  });

  ipcMain.handle('picsense:clear-api-key', () => clearApiKey());

  ipcMain.handle('picsense:test-api-key', async (_event, candidateKey) => {
    const keyToTest =
      typeof candidateKey === 'string' && candidateKey.trim() ? candidateKey.trim() : getApiKey();

    try {
      return await testApiKeyWithGemini(keyToTest, {
        lang: currentLang,
        preferredModel: getSettings().preferredModel,
      });
    } catch (err) {
      const code = err instanceof PicSenseError ? err.code : 'API_ERROR';
      return {
        ok: false,
        errorCode: code,
        message: err?.message || msg(currentLang, 'keyTestFailed'),
      };
    }
  });

  ipcMain.handle('picsense:pick-files', async () => {
    const parent = mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;
    const exts = Array.from(ALLOWED_EXTENSIONS).map(e => e.replace(/^\./, ''));
    const result = await dialog.showOpenDialog(parent, {
      title: msg(currentLang, 'pickFilesTitle'),
      buttonLabel: msg(currentLang, 'pickFilesBtn'),
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: `${msg(currentLang, 'pickFilesFilter')} (${exts.join(', ').toUpperCase()})`,
          extensions: exts,
        },
      ],
    });

    if (result.canceled || !Array.isArray(result.filePaths)) {
      return { canceled: true, filePaths: [] };
    }
    return { canceled: false, filePaths: result.filePaths };
  });

  ipcMain.handle('picsense:pick-folder', async () => {
    const parent = mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;
    const result = await dialog.showOpenDialog(parent, {
      title: msg(currentLang, 'pickFolderTitle'),
      buttonLabel: msg(currentLang, 'pickFolderBtn'),
      properties: ['openDirectory', 'multiSelections'],
    });

    if (result.canceled || !Array.isArray(result.filePaths)) {
      return { canceled: true, folderPaths: [], filePaths: [] };
    }
    const expanded = collectImagePaths(result.filePaths);
    return { canceled: false, folderPaths: result.filePaths, filePaths: expanded };
  });

  ipcMain.handle('picsense:ingest-files', async (_event, arg) => {
    const isOptionsObj = arg && !Array.isArray(arg) && typeof arg === 'object';
    const rawPaths = isOptionsObj ? arg.paths : arg;
    const mode = isOptionsObj && arg.mode === 'duplicates' ? 'duplicates' : 'analyze';
    const prefs = getSettings();
    const hasKey = Boolean(getApiKey());

    if (!Array.isArray(rawPaths) || rawPaths.length === 0) {
      return {
        accepted: [],
        rejected: [],
        skippedDuplicates: 0,
        missingKey: mode === 'analyze' && !hasKey,
      };
    }

    const accepted = [];
    const rejected = [];
    let skippedDuplicates = 0;

    // Expand directories recursively while preserving unsupported direct files for rejection reporting
    const expandedPaths = collectImagePaths(
      rawPaths.filter(p => typeof p === 'string' && p.trim().length > 0)
    );

    const shouldQueueAnalyze = mode === 'analyze' && hasKey && prefs.autoAnalyze;

    for (const filePath of expandedPaths) {
      if (!isSupportedImagePath(filePath)) {
        rejected.push({
          filePath,
          fileName: path.basename(filePath),
          reason: msg(currentLang, 'unsupportedFormat'),
        });
        continue;
      }

      if (findSessionItemByPath(filePath)) {
        skippedDuplicates += 1;
        continue;
      }

      try {
        const meta = await inspectAndThumb(filePath, { lang: currentLang });
        const id = crypto.randomUUID();
        let status;
        let errorCode = null;
        let errorMessage = null;

        if (mode === 'duplicates' || (mode === 'analyze' && hasKey && !prefs.autoAnalyze)) {
          status = 'local';
        } else if (hasKey) {
          status = 'queued';
        } else {
          status = 'error';
          errorCode = 'MISSING_KEY';
          errorMessage = msg(currentLang, 'missingKey');
        }

        const item = {
          id,
          filePath: meta.filePath,
          fileName: meta.fileName,
          fileSize: meta.fileSize,
          originalWidth: meta.originalWidth,
          originalHeight: meta.originalHeight,
          sentWidth: null,
          sentHeight: null,
          thumbnailDataUrl: meta.thumbnailDataUrl,
          historyThumbDataUrl: meta.historyThumbDataUrl,
          fileHash: meta.fileHash,
          dHash: meta.dHash,
          avgRgb: meta.avgRgb,
          addedAt: new Date().toISOString(),
          analyzedAt: null,
          status,
          decision: null,
          reason: null,
          quality: null,
          category: null,
          model: prefs.preferredModel || GEMINI_MODEL,
          errorCode,
          errorMessage,
        };

        sessionItemsMap.set(id, item);
        accepted.push({
          ...item,
          historyThumbDataUrl: undefined,
        });
      } catch (err) {
        rejected.push({
          filePath,
          fileName: path.basename(filePath),
          reason: err?.message || msg(currentLang, 'unreadableImage'),
        });
      }
    }

    if (accepted.length > 0 && shouldQueueAnalyze) {
      const queueItems = accepted.map(a => sessionItemsMap.get(a.id)).filter(Boolean);
      setImmediate(() => {
        analysisQueue.enqueue(queueItems);
      });
    }

    return {
      accepted,
      rejected,
      skippedDuplicates,
      missingKey: mode === 'analyze' && !hasKey,
    };
  });

  ipcMain.handle('picsense:analyze-local', async (_event, itemIds) => {
    if (!getApiKey()) {
      return {
        ok: false,
        errorCode: 'MISSING_KEY',
        count: 0,
        message: msg(currentLang, 'missingKeyShort'),
      };
    }
    const idSet = Array.isArray(itemIds) && itemIds.length > 0 ? new Set(itemIds) : null;
    const targets = Array.from(sessionItemsMap.values()).filter(
      item =>
        item &&
        (item.status === 'local' || item.status === 'error') &&
        (!idSet || idSet.has(item.id))
    );
    const queuedCount = analysisQueue.retryMany(targets);
    return { ok: true, count: queuedCount };
  });

  ipcMain.handle('picsense:retry-item', async (_event, itemId) => {
    if (typeof itemId !== 'string' || !itemId) {
      return { ok: false, message: msg(currentLang, 'invalidItemId') };
    }
    const item = sessionItemsMap.get(itemId);
    if (!item) {
      return { ok: false, message: msg(currentLang, 'itemNotFound') };
    }
    analysisQueue.retry(item);
    return { ok: true };
  });

  ipcMain.handle('picsense:retry-failed', async () => {
    if (!getApiKey()) {
      return {
        ok: false,
        errorCode: 'MISSING_KEY',
        count: 0,
        message: msg(currentLang, 'missingKeyShort'),
      };
    }

    const failedItems = Array.from(sessionItemsMap.values()).filter(
      item => item && item.status === 'error'
    );

    if (failedItems.length === 0) {
      return { ok: true, count: 0, message: msg(currentLang, 'noFailedItems') };
    }

    const queuedCount = analysisQueue.retryMany(failedItems);
    return { ok: true, count: queuedCount };
  });

  ipcMain.handle('picsense:pause-queue', () => {
    analysisQueue.pause('USER');
    return analysisQueue.getState();
  });

  ipcMain.handle('picsense:resume-queue', () => {
    analysisQueue.resume();
    return analysisQueue.getState();
  });

  ipcMain.handle('picsense:cancel-queue', () => {
    analysisQueue.cancelAll();
    return analysisQueue.getState();
  });

  ipcMain.handle('picsense:get-queue-state', () => analysisQueue.getState());

  ipcMain.handle('picsense:scan-duplicates', async (_event, payload = {}) => {
    const scope = payload?.scope === 'history' ? 'history' : 'workspace';
    const sensitivity = payload?.sensitivity || getSettings().dupSensitivity || 'balanced';
    const sourceItems =
      scope === 'history' ? getAllHistory() : Array.from(sessionItemsMap.values());

    const { groups, metaById, duplicateCount, newlyComputed } = await findDuplicateGroups(
      sourceItems,
      { sensitivity }
    );
    const itemsMeta = {};

    for (const [id, meta] of metaById.entries()) {
      itemsMeta[id] = {
        isDuplicate: meta.isDuplicate,
        dupGroupId: meta.dupGroupId,
        dupType: meta.dupType,
        dupIsExactCopy: meta.dupIsExactCopy,
        dupRecommendedKeep: meta.dupRecommendedKeep,
        dupDistance: meta.dupDistance,
      };
      if (scope === 'workspace') {
        const existing = sessionItemsMap.get(id);
        if (existing) {
          sessionItemsMap.set(id, {
            ...existing,
            fileHash: meta.fileHash || existing.fileHash,
            dHash: meta.dHash || existing.dHash,
            avgRgb: meta.avgRgb || existing.avgRgb,
            isDuplicate: meta.isDuplicate,
            dupGroupId: meta.dupGroupId,
            dupType: meta.dupType,
            dupIsExactCopy: meta.dupIsExactCopy,
            dupRecommendedKeep: meta.dupRecommendedKeep,
            dupDistance: meta.dupDistance,
          });
        }
      }
    }

    if (scope === 'history' && newlyComputed.length > 0) {
      updateHashesBatch(newlyComputed);
    }

    return {
      ok: true,
      scope,
      sensitivity,
      groupCount: groups.length,
      duplicateCount,
      groups,
      itemsMeta,
    };
  });

  ipcMain.handle('picsense:update-item-meta', (_event, payload = {}) => {
    const id = typeof payload?.id === 'string' ? payload.id : '';
    if (!id) return { ok: false, message: msg(currentLang, 'invalidItemId') };

    const patch = {};
    if (payload.decision === 'keep' || payload.decision === 'review') {
      patch.decision = payload.decision;
      patch.userOverridden = true;
    }
    if (typeof payload.category === 'string' && VALID_CATEGORIES.includes(payload.category)) {
      patch.category = payload.category;
      patch.userOverridden = true;
    }
    if (Object.keys(patch).length === 0) return { ok: false };

    const existing = sessionItemsMap.get(id);
    if (existing) {
      const updated = { ...existing, ...patch };
      sessionItemsMap.set(id, updated);
      if (updated.status === 'done') {
        updateHistoryItem(id, patch);
      }
    } else {
      updateHistoryItem(id, patch);
    }
    return { ok: true, id, patch };
  });

  ipcMain.handle('picsense:delete-files', async (_event, payload = {}) => {
    const reqItems = Array.isArray(payload?.items) ? payload.items : [];
    if (reqItems.length === 0) {
      return { ok: false, deletedIds: [], deletedPaths: [], missingCount: 0, failed: [] };
    }

    const deletedIds = [];
    const deletedPaths = [];
    const failed = [];
    let missingCount = 0;

    for (const entry of reqItems) {
      const id = typeof entry?.id === 'string' ? entry.id : '';
      const filePath = typeof entry?.filePath === 'string' ? entry.filePath : '';
      const fileName = filePath ? path.basename(filePath) : msg(currentLang, 'defaultPhotoName');

      if (!filePath || !isSupportedImagePath(filePath) || !isKnownAppPath(filePath)) {
        failed.push({
          id,
          filePath,
          fileName,
          message: msg(currentLang, 'invalidDeletePath'),
        });
        continue;
      }

      try {
        if (fs.existsSync(filePath)) {
          await shell.trashItem(filePath);
        } else {
          missingCount += 1;
        }
        if (id) deletedIds.push(id);
        deletedPaths.push(filePath);
      } catch (err) {
        failed.push({
          id,
          filePath,
          fileName,
          message: err?.message || msg(currentLang, 'trashFailed'),
        });
      }
    }

    const deletedPathSet = new Set(deletedPaths.map(p => path.resolve(p).toLowerCase()));
    const deletedIdSet = new Set(deletedIds);

    for (const [sid, sItem] of Array.from(sessionItemsMap.entries())) {
      const sPath = sItem?.filePath ? path.resolve(sItem.filePath).toLowerCase() : '';
      if (deletedIdSet.has(sid) || (sPath && deletedPathSet.has(sPath))) {
        analysisQueue.removeById(sid);
        sessionItemsMap.delete(sid);
        if (!deletedIdSet.has(sid)) {
          deletedIds.push(sid);
          deletedIdSet.add(sid);
        }
      }
    }

    if (deletedIds.length > 0 || deletedPaths.length > 0) {
      removeHistoryItems({ ids: deletedIds, filePaths: deletedPaths });
    }

    return {
      ok: failed.length === 0,
      deletedIds,
      deletedPaths,
      missingCount,
      failed,
    };
  });

  ipcMain.handle('picsense:organize-files', async (_event, payload = {}) => {
    const mode = payload?.mode === 'move' ? 'move' : 'copy';
    const groupByCategory = Boolean(payload?.groupByCategory);
    const items = Array.isArray(payload?.items) ? payload.items : [];
    if (items.length === 0) return { canceled: true, processed: 0, failed: [] };

    const parent = mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;
    const pick = await dialog.showOpenDialog(parent, {
      title: msg(currentLang, 'pickOrganizeTitle'),
      buttonLabel: msg(currentLang, 'pickOrganizeBtn'),
      properties: ['openDirectory', 'createDirectory'],
    });

    if (pick.canceled || !pick.filePaths?.[0]) {
      return { canceled: true, processed: 0, failed: [] };
    }

    const destRoot = pick.filePaths[0];
    let processed = 0;
    const failed = [];
    const movedUpdates = [];

    for (const entry of items) {
      const id = typeof entry?.id === 'string' ? entry.id : '';
      const srcPath = typeof entry?.filePath === 'string' ? entry.filePath : '';
      const cat =
        typeof entry?.category === 'string' && VALID_CATEGORIES.includes(entry.category)
          ? entry.category
          : 'other';

      if (!srcPath || !isSupportedImagePath(srcPath) || !isKnownAppPath(srcPath)) {
        failed.push({ id, filePath: srcPath, message: msg(currentLang, 'invalidDeletePath') });
        continue;
      }

      if (!fs.existsSync(srcPath)) {
        failed.push({ id, filePath: srcPath, message: msg(currentLang, 'fileMissingOnDisk') });
        continue;
      }

      try {
        const targetDir = groupByCategory ? path.join(destRoot, cat) : destRoot;
        fs.mkdirSync(targetDir, { recursive: true });
        const ext = path.extname(srcPath);
        const base = path.basename(srcPath, ext);
        let targetPath = path.join(targetDir, `${base}${ext}`);
        let counter = 1;
        while (
          fs.existsSync(targetPath) &&
          path.resolve(targetPath).toLowerCase() !== path.resolve(srcPath).toLowerCase()
        ) {
          targetPath = path.join(targetDir, `${base}_${counter}${ext}`);
          counter += 1;
        }

        if (path.resolve(targetPath).toLowerCase() === path.resolve(srcPath).toLowerCase()) {
          processed += 1;
          continue;
        }

        if (mode === 'move') {
          try {
            fs.renameSync(srcPath, targetPath);
          } catch {
            fs.copyFileSync(srcPath, targetPath);
            fs.unlinkSync(srcPath);
          }
          const existing = sessionItemsMap.get(id);
          if (existing) {
            sessionItemsMap.set(id, {
              ...existing,
              filePath: targetPath,
              fileName: path.basename(targetPath),
            });
          }
          updateHistoryItem(id, { filePath: targetPath, fileName: path.basename(targetPath) });
          movedUpdates.push({ id, filePath: targetPath, fileName: path.basename(targetPath) });
        } else {
          fs.copyFileSync(srcPath, targetPath);
        }
        processed += 1;
      } catch (err) {
        failed.push({
          id,
          filePath: srcPath,
          message: err?.message || msg(currentLang, 'organizeFailed'),
        });
      }
    }

    return { canceled: false, mode, destRoot, processed, failed, movedUpdates };
  });

  ipcMain.handle('picsense:export-results', async (_event, payload = {}) => {
    const format = payload?.format === 'csv' ? 'csv' : 'json';
    const scope = payload?.scope === 'history' ? 'history' : 'workspace';
    const sourceItems =
      scope === 'history' ? getAllHistory() : Array.from(sessionItemsMap.values());

    // Strip heavy base64 thumbnails from exported reports
    const cleanItems = sourceItems.map(item => {
      const copy = { ...item };
      delete copy.thumbnailDataUrl;
      delete copy.historyThumbDataUrl;
      return copy;
    });

    const parent = mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;
    const defaultName = `picsense-${scope}-${new Date().toISOString().slice(0, 10)}.${format}`;
    const result = await dialog.showSaveDialog(parent, {
      title: msg(currentLang, 'exportTitle'),
      defaultPath: defaultName,
      filters:
        format === 'csv'
          ? [{ name: msg(currentLang, 'exportCsvFilter'), extensions: ['csv'] }]
          : [{ name: msg(currentLang, 'exportJsonFilter'), extensions: ['json'] }],
    });

    if (result.canceled || !result.filePath) {
      return { canceled: true };
    }

    const content =
      format === 'csv'
        ? buildCsvReport(cleanItems)
        : JSON.stringify(
            {
              exportedAt: new Date().toISOString(),
              scope,
              count: cleanItems.length,
              items: cleanItems,
            },
            null,
            2
          );

    fs.writeFileSync(result.filePath, content, 'utf8');
    return {
      canceled: false,
      ok: true,
      filePath: result.filePath,
      count: cleanItems.length,
      format,
    };
  });

  ipcMain.handle('picsense:get-history', () => getAllHistory());

  ipcMain.handle('picsense:clear-history', () => clearHistory());

  ipcMain.handle('picsense:get-detail-preview', async (_event, filePath) => {
    if (typeof filePath !== 'string' || !filePath || !isKnownAppPath(filePath)) return null;
    return await getDetailPreview(filePath);
  });

  ipcMain.handle('picsense:reveal-in-folder', (_event, filePath) => {
    if (typeof filePath !== 'string' || !filePath || !isKnownAppPath(filePath)) {
      return { ok: false, message: msg(currentLang, 'invalidDeletePath') };
    }
    if (!fs.existsSync(filePath)) {
      return { ok: false, message: msg(currentLang, 'fileMissingOnDisk') };
    }
    shell.showItemInFolder(filePath);
    return { ok: true };
  });

  ipcMain.handle('picsense:open-data-folder', async () => {
    const dir = app.getPath('userData');
    fs.mkdirSync(dir, { recursive: true });
    await shell.openPath(dir);
    return { ok: true, path: dir };
  });

  ipcMain.on('picsense:set-theme', (_event, themeMode) => {
    const valid = ['light', 'dark', 'system'].includes(themeMode) ? themeMode : 'light';
    currentThemeMode = valid;
    nativeTheme.themeSource = valid;
    updateSettings({ themeMode: valid });
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setBackgroundColor(getEffectiveBg(valid));
    }
  });

  ipcMain.on('picsense:set-lang', (_event, lang) => {
    currentLang = lang === 'en' ? 'en' : 'ar';
    updateSettings({ lang: currentLang });
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setTitle(msg(currentLang, 'appTitle'));
    }
  });

  let lastUpdateUrl = '';
  ipcMain.handle('picsense:check-update', async () => {
    const result = await checkLatest(app.getVersion());
    if (result.url) lastUpdateUrl = result.url;
    return result;
  });

  ipcMain.handle('picsense:open-release', async () => {
    const url = isAllowedReleaseUrl(lastUpdateUrl)
      ? lastUpdateUrl
      : `${RELEASE_URL_PREFIX}releases/latest`;
    await shell.openExternal(url);
    return { ok: true };
  });

  ipcMain.handle('picsense:open-github', async () => {
    await shell.openExternal(RELEASE_URL_PREFIX);
    return { ok: true };
  });

  ipcMain.handle('picsense:open-ai-studio', async () => {
    await shell.openExternal('https://aistudio.google.com/apikey');
    return { ok: true };
  });
}

nativeTheme.on('updated', () => {
  if (currentThemeMode === 'system' && mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setBackgroundColor(getEffectiveBg('system'));
  }
});

app.on('before-quit', () => {
  try {
    if (analysisQueue) analysisQueue.cancelAll();
    flushHistory();
  } catch {
    // ignore
  }
});

app.whenReady().then(() => {
  setupCsp();
  registerIpcHandlers();
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
