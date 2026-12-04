const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { pathToFileURL } = require('url');
const { app, BrowserWindow, ipcMain, dialog, shell, session, Menu } = require('electron');

// Allow isolated userData path during automated testing
if (process.env.PICSENSE_USER_DATA_DIR) {
  app.setPath('userData', path.resolve(process.env.PICSENSE_USER_DATA_DIR));
}

const { saveApiKey, getApiKey, clearApiKey, getSettingsSummary } = require('./keyStore');
const {
  getAllHistory,
  removeHistoryItems,
  clearHistory,
  getHistoryPath
} = require('./historyStore');
const {
  isSupportedImagePath,
  inspectAndThumb,
  findDuplicateGroups,
  getDetailPreview
} = require('./imageProcessor');
const { testApiKeyWithGemini, GEMINI_MODEL, PicSenseError } = require('./geminiService');
const { AnalysisQueue } = require('./analysisQueue');
const { checkLatest, isAllowedReleaseUrl, RELEASE_URL_PREFIX } = require('./updater');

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
  "frame-ancestors 'none'"
].join('; ');

let mainWindow = null;
let analysisQueue = null;
let currentLang = 'ar';
const sessionItemsMap = new Map();

function createMainWindow() {
  const iconPng = path.join(__dirname, '../../build/icon.png');
  const iconOpt = fs.existsSync(iconPng) ? iconPng : undefined;

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 1160,
    minWidth: 900,
    minHeight: 640,
    show: false,
    backgroundColor: '#F8F7F3',
    title: 'PicSense — فرز ذكي للصور',
    autoHideMenuBar: true,
    icon: iconOpt,
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: false
    }
  });

  Menu.setApplicationMenu(null);

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowedPrefix = pathToFileURL(path.join(__dirname, '../renderer')).href;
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
      'Content-Security-Policy': [CSP_HEADER]
    };
    callback({ responseHeaders });
  });
}

function registerIpcHandlers() {
  analysisQueue = new AnalysisQueue((update) => {
    const existing = sessionItemsMap.get(update.id);
    if (existing) {
      sessionItemsMap.set(update.id, { ...existing, ...update });
    }
    sendToRenderer('picsense:analysis-update', update);
  }, () => currentLang);

  ipcMain.handle('picsense:get-app-info', () => ({
    name: 'PicSense',
    version: app.getVersion(),
    model: GEMINI_MODEL,
    historyPath: getHistoryPath()
  }));

  ipcMain.handle('picsense:get-settings', () => getSettingsSummary());

  ipcMain.handle('picsense:save-api-key', (_event, rawKey) => {
    try {
      return saveApiKey(rawKey);
    } catch (err) {
      return {
        ok: false,
        errorCode: 'INVALID_INPUT',
        message: err?.message || 'تعذر حفظ المفتاح.'
      };
    }
  });

  ipcMain.handle('picsense:clear-api-key', () => clearApiKey());

  ipcMain.handle('picsense:test-api-key', async (_event, candidateKey) => {
    const keyToTest =
      typeof candidateKey === 'string' && candidateKey.trim()
        ? candidateKey.trim()
        : getApiKey();

    try {
      return await testApiKeyWithGemini(keyToTest);
    } catch (err) {
      const code = err instanceof PicSenseError ? err.code : 'API_ERROR';
      return {
        ok: false,
        errorCode: code,
        message: err?.message || 'تعذر التحقق من مفتاح Gemini API.'
      };
    }
  });

  ipcMain.handle('picsense:pick-files', async () => {
    const parent = mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;
    const result = await dialog.showOpenDialog(parent, {
      title: currentLang === 'en' ? 'Select photos to analyze in PicSense' : 'اختر صوراً للتحليل في PicSense',
      buttonLabel: 'إضافة للتحليل',
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: 'الصور المدعومة (JPG, PNG, WEBP)',
          extensions: ['jpg', 'jpeg', 'png', 'webp']
        }
      ]
    });

    if (result.canceled || !Array.isArray(result.filePaths)) {
      return { canceled: true, filePaths: [] };
    }

    return { canceled: false, filePaths: result.filePaths };
  });

  ipcMain.handle('picsense:ingest-files', async (_event, rawPaths) => {
    const hasKey = Boolean(getApiKey());
    if (!Array.isArray(rawPaths) || rawPaths.length === 0) {
      return { accepted: [], rejected: [], missingKey: !hasKey };
    }

    const accepted = [];
    const rejected = [];
    const uniquePaths = Array.from(
      new Set(rawPaths.filter((p) => typeof p === 'string' && p.trim().length > 0))
    );

    for (const filePath of uniquePaths) {
      if (!isSupportedImagePath(filePath)) {
        rejected.push({
          filePath,
          fileName: path.basename(filePath),
          reason: 'صيغة غير مدعومة (المدعوم: JPG وPNG وWEBP فقط).'
        });
        continue;
      }

      try {
        const meta = await inspectAndThumb(filePath);
        const id = crypto.randomUUID();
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
          status: hasKey ? 'queued' : 'error',
          decision: null,
          reason: null,
          quality: null,
          category: null,
          model: GEMINI_MODEL,
          errorCode: hasKey ? null : 'MISSING_KEY',
          errorMessage: hasKey
            ? null
            : 'لم يتم إعداد مفتاح Gemini API بعد. افتح الإعدادات لإضافة المفتاح المجاني ثم أعد المحاولة.'
        };

        sessionItemsMap.set(id, item);
        accepted.push({
          ...item,
          historyThumbDataUrl: undefined
        });
      } catch (err) {
        rejected.push({
          filePath,
          fileName: path.basename(filePath),
          reason: err?.message || 'تعذر قراءة الصورة.'
        });
      }
    }

    if (accepted.length > 0 && hasKey) {
      const queueItems = accepted.map((a) => sessionItemsMap.get(a.id)).filter(Boolean);
      setImmediate(() => {
        analysisQueue.enqueue(queueItems);
      });
    }

    return {
      accepted,
      rejected,
      missingKey: !hasKey
    };
  });

  ipcMain.handle('picsense:retry-item', async (_event, itemId) => {
    if (typeof itemId !== 'string' || !itemId) {
      return { ok: false, message: 'معرّف الصورة غير صالح.' };
    }
    const item = sessionItemsMap.get(itemId);
    if (!item) {
      return { ok: false, message: 'تعذر العثور على الصورة لإعادة المحاولة.' };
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
        message: 'لم يتم إعداد مفتاح Gemini API بعد. افتح الإعدادات لإضافة المفتاح المجاني.'
      };
    }

    const failedItems = Array.from(sessionItemsMap.values()).filter(
      (item) => item && item.status === 'error'
    );

    if (failedItems.length === 0) {
      return { ok: true, count: 0, message: 'لا توجد صور متعذّرة لإعادة تحليلها.' };
    }

    const queuedCount = analysisQueue.retryMany(failedItems);
    return { ok: true, count: queuedCount };
  });

  ipcMain.handle('picsense:scan-duplicates', async (_event, payload = {}) => {
    const scope = payload?.scope === 'history' ? 'history' : 'workspace';
    const sourceItems =
      scope === 'history'
        ? getAllHistory()
        : Array.from(sessionItemsMap.values());

    const { groups, metaById, duplicateCount } = await findDuplicateGroups(sourceItems);
    const itemsMeta = {};

    for (const [id, meta] of metaById.entries()) {
      itemsMeta[id] = {
        isDuplicate: meta.isDuplicate,
        dupGroupId: meta.dupGroupId,
        dupType: meta.dupType,
        dupRecommendedKeep: meta.dupRecommendedKeep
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
            dupRecommendedKeep: meta.dupRecommendedKeep
          });
        }
      }
    }

    return {
      ok: true,
      scope,
      groupCount: groups.length,
      duplicateCount,
      groups,
      itemsMeta
    };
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
      const fileName = filePath ? path.basename(filePath) : 'صورة';

      if (!filePath || !isSupportedImagePath(filePath)) {
        failed.push({
          id,
          filePath,
          fileName,
          message: 'مسار الملف غير صالح أو ليس صورة مدعومة.'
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
          message: err?.message || 'تعذر نقل الصورة إلى سلة المحذوفات.'
        });
      }
    }

    const deletedPathSet = new Set(deletedPaths.map((p) => path.resolve(p).toLowerCase()));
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
      failed
    };
  });

  ipcMain.handle('picsense:get-history', () => getAllHistory());

  ipcMain.handle('picsense:clear-history', () => clearHistory());

  ipcMain.handle('picsense:get-detail-preview', async (_event, filePath) => {
    if (typeof filePath !== 'string' || !filePath) return null;
    return await getDetailPreview(filePath);
  });

  ipcMain.handle('picsense:reveal-in-folder', (_event, filePath) => {
    if (typeof filePath !== 'string' || !filePath) return { ok: false };
    if (!fs.existsSync(filePath)) {
      return { ok: false, message: 'الملف لم يعد موجوداً في هذا المسار.' };
    }
    shell.showItemInFolder(filePath);
    return { ok: true };
  });

  ipcMain.on('picsense:set-theme', (_event, theme) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setBackgroundColor(theme === 'dark' ? '#141412' : '#F8F7F3');
    }
  });

  ipcMain.on('picsense:set-lang', (_event, lang) => {
    currentLang = lang === 'en' ? 'en' : 'ar';
  });

  let lastUpdateUrl = '';
  ipcMain.handle('picsense:check-update', async () => {
    const result = await checkLatest(app.getVersion());
    if (result.url) lastUpdateUrl = result.url;
    return result;
  });

  ipcMain.handle('picsense:open-release', async () => {
    const url = isAllowedReleaseUrl(lastUpdateUrl) ? lastUpdateUrl : `${RELEASE_URL_PREFIX}releases/latest`;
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
