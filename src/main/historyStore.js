const fs = require('fs');
const path = require('path');

const HISTORY_FILE = 'picsense-history.json';
const THUMBS_DIR = 'thumbs';
const DEFAULT_MAX_HISTORY_ITEMS = 1000;

function safeThumbFilename(id) {
  const clean = String(id || '').replace(/[^a-zA-Z0-9_-]/g, '');
  return clean ? `${clean}.jpg` : null;
}

function createHistoryStore(
  getUserDataDir,
  { getMaxItems = () => DEFAULT_MAX_HISTORY_ITEMS } = {}
) {
  let cachedItems = null;
  let flushTimer = null;

  function getHistoryPath() {
    return path.join(getUserDataDir(), HISTORY_FILE);
  }

  function getThumbsDir() {
    return path.join(getUserDataDir(), THUMBS_DIR);
  }

  function writeThumbToDisk(id, dataUrl) {
    if (!dataUrl || typeof dataUrl !== 'string') return '';
    const match = dataUrl.match(/^data:image\/[a-zA-Z0-9+.-]+;base64,(.+)$/);
    if (!match) return '';
    const fileName = safeThumbFilename(id);
    if (!fileName) return '';
    try {
      const dir = getThumbsDir();
      fs.mkdirSync(dir, { recursive: true });
      const target = path.join(dir, fileName);
      fs.writeFileSync(target, Buffer.from(match[1], 'base64'));
      return fileName;
    } catch {
      return '';
    }
  }

  function readThumbDataUrl(item) {
    if (
      item.thumbnailDataUrl &&
      typeof item.thumbnailDataUrl === 'string' &&
      item.thumbnailDataUrl.startsWith('data:')
    ) {
      return item.thumbnailDataUrl;
    }
    if (!item.thumbFile) return '';
    const fileName = path.basename(item.thumbFile);
    const full = path.join(getThumbsDir(), fileName);
    if (!fs.existsSync(full)) return '';
    try {
      const buf = fs.readFileSync(full);
      return `data:image/jpeg;base64,${buf.toString('base64')}`;
    } catch {
      return '';
    }
  }

  function deleteThumbFile(item) {
    const fileName = item?.thumbFile ? path.basename(item.thumbFile) : safeThumbFilename(item?.id);
    if (!fileName) return;
    const full = path.join(getThumbsDir(), fileName);
    try {
      if (fs.existsSync(full)) fs.unlinkSync(full);
    } catch {
      // ignore
    }
  }

  function readFromDisk() {
    const filePath = getHistoryPath();
    if (!fs.existsSync(filePath)) return [];
    try {
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.items)) return [];
      // Migrate any legacy inline base64 thumbnails out to disk lazily on next flush
      let migrated = false;
      const items = parsed.items.filter(Boolean).map(item => {
        if (item.thumbnailDataUrl && item.thumbnailDataUrl.startsWith('data:') && !item.thumbFile) {
          const thumbFile = writeThumbToDisk(item.id, item.thumbnailDataUrl);
          if (thumbFile) {
            migrated = true;
            const copy = { ...item, thumbFile };
            delete copy.thumbnailDataUrl;
            return copy;
          }
        }
        return item;
      });
      if (migrated) {
        writeAtomic(items);
      }
      return items;
    } catch {
      return [];
    }
  }

  function writeAtomic(items) {
    const filePath = getHistoryPath();
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmpPath = `${filePath}.${process.pid}.tmp`;
    // Compact JSON (no pretty indent) to keep file small and fast
    const content = JSON.stringify({ version: 2, items });
    fs.writeFileSync(tmpPath, content, 'utf8');
    try {
      fs.renameSync(tmpPath, filePath);
    } catch {
      fs.writeFileSync(filePath, content, 'utf8');
      try {
        fs.unlinkSync(tmpPath);
      } catch {
        /* ignore */
      }
    }
  }

  function ensureLoaded() {
    if (cachedItems === null) {
      cachedItems = readFromDisk();
    }
    return cachedItems;
  }

  function flushNow() {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    if (cachedItems !== null) {
      writeAtomic(cachedItems);
    }
  }

  function scheduleFlush() {
    if (flushTimer) return;
    flushTimer = setTimeout(() => {
      flushTimer = null;
      if (cachedItems !== null) {
        writeAtomic(cachedItems);
      }
    }, 150);
    if (typeof flushTimer.unref === 'function') flushTimer.unref();
  }

  function sortItems(items) {
    return items
      .slice()
      .sort(
        (a, b) =>
          new Date(b.analyzedAt || b.addedAt || 0) - new Date(a.analyzedAt || a.addedAt || 0)
      );
  }

  function hydrate(item) {
    const missing = Boolean(item.filePath && !fs.existsSync(item.filePath));
    return {
      ...item,
      thumbnailDataUrl: readThumbDataUrl(item),
      fileMissing: missing,
    };
  }

  function getAllHistory() {
    const items = ensureLoaded();
    return sortItems(items).map(hydrate);
  }

  function getAllHistoryRaw() {
    return sortItems(ensureLoaded());
  }

  function hasKnownPath(targetPath) {
    if (!targetPath || typeof targetPath !== 'string') return false;
    const norm = path.resolve(targetPath).toLowerCase();
    return ensureLoaded().some(
      item => item?.filePath && path.resolve(item.filePath).toLowerCase() === norm
    );
  }

  function upsertHistoryItems(newItems, { immediate = false } = {}) {
    if (!Array.isArray(newItems) || newItems.length === 0) return getAllHistory();
    const current = ensureLoaded();
    const map = new Map();
    for (const item of current) {
      if (item && item.id) map.set(item.id, item);
    }

    for (const item of newItems) {
      if (!item || !item.id) continue;
      const copy = { ...item };
      if (copy.thumbnailDataUrl && copy.thumbnailDataUrl.startsWith('data:')) {
        const thumbFile = writeThumbToDisk(copy.id, copy.thumbnailDataUrl);
        if (thumbFile) {
          copy.thumbFile = thumbFile;
          delete copy.thumbnailDataUrl;
        }
      }
      delete copy.fileMissing;
      map.set(copy.id, copy);
    }

    const maxItems = Math.max(50, Number(getMaxItems()) || DEFAULT_MAX_HISTORY_ITEMS);
    const sorted = sortItems(Array.from(map.values()));
    const kept = sorted.slice(0, maxItems);
    const evicted = sorted.slice(maxItems);
    for (const old of evicted) {
      deleteThumbFile(old);
    }

    cachedItems = kept;
    if (immediate) flushNow();
    else scheduleFlush();
    return kept.map(hydrate);
  }

  function updateHistoryItem(id, patch = {}) {
    if (!id) return null;
    const current = ensureLoaded();
    const idx = current.findIndex(i => i && i.id === id);
    if (idx === -1) return null;
    const updated = { ...current[idx], ...patch };
    delete updated.thumbnailDataUrl;
    delete updated.fileMissing;
    current[idx] = updated;
    scheduleFlush();
    return hydrate(updated);
  }

  function updateHashesBatch(entries = []) {
    if (!Array.isArray(entries) || entries.length === 0) return false;
    const current = ensureLoaded();
    const byId = new Map(current.map(i => [i.id, i]));
    let changed = false;
    for (const e of entries) {
      const target = byId.get(e.id);
      if (!target) continue;
      if (
        (e.fileHash && target.fileHash !== e.fileHash) ||
        (e.dHash && target.dHash !== e.dHash) ||
        (e.avgRgb && !target.avgRgb)
      ) {
        if (e.fileHash) target.fileHash = e.fileHash;
        if (e.dHash) target.dHash = e.dHash;
        if (e.avgRgb) target.avgRgb = e.avgRgb;
        changed = true;
      }
    }
    if (changed) scheduleFlush();
    return changed;
  }

  function removeHistoryItems({ ids = [], filePaths = [] } = {}) {
    const idSet = new Set(Array.isArray(ids) ? ids.filter(Boolean) : []);
    const pathSet = new Set(
      Array.isArray(filePaths)
        ? filePaths.filter(Boolean).map(p => path.resolve(p).toLowerCase())
        : []
    );
    if (idSet.size === 0 && pathSet.size === 0) return getAllHistory();

    const current = ensureLoaded();
    const remaining = [];
    for (const item of current) {
      if (!item) continue;
      const matchId = item.id && idSet.has(item.id);
      const matchPath = item.filePath && pathSet.has(path.resolve(item.filePath).toLowerCase());
      if (matchId || matchPath) {
        deleteThumbFile(item);
      } else {
        remaining.push(item);
      }
    }
    cachedItems = remaining;
    flushNow();
    return sortItems(remaining).map(hydrate);
  }

  function clearHistory() {
    const current = ensureLoaded();
    for (const item of current) {
      deleteThumbFile(item);
    }
    try {
      const dir = getThumbsDir();
      if (fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    } catch {
      // ignore
    }
    cachedItems = [];
    flushNow();
    return { ok: true, items: [] };
  }

  function reloadFromDisk() {
    cachedItems = null;
    return ensureLoaded();
  }

  return {
    getAllHistory,
    getAllHistoryRaw,
    upsertHistoryItems,
    updateHistoryItem,
    updateHashesBatch,
    removeHistoryItems,
    clearHistory,
    hasKnownPath,
    flushNow,
    reloadFromDisk,
    getHistoryPath,
  };
}

let defaultStore = null;
function getDefaultStore() {
  if (!defaultStore) {
    const { app } = require('electron');
    const { getSettings } = require('./settingsStore');
    defaultStore = createHistoryStore(() => app.getPath('userData'), {
      getMaxItems: () => getSettings().maxHistoryItems,
    });
  }
  return defaultStore;
}

module.exports = {
  createHistoryStore,
  DEFAULT_MAX_HISTORY_ITEMS,
  getAllHistory: () => getDefaultStore().getAllHistory(),
  getAllHistoryRaw: () => getDefaultStore().getAllHistoryRaw(),
  upsertHistoryItems: (items, opts) => getDefaultStore().upsertHistoryItems(items, opts),
  updateHistoryItem: (id, patch) => getDefaultStore().updateHistoryItem(id, patch),
  updateHashesBatch: entries => getDefaultStore().updateHashesBatch(entries),
  removeHistoryItems: opts => getDefaultStore().removeHistoryItems(opts),
  clearHistory: () => getDefaultStore().clearHistory(),
  hasKnownPath: p => getDefaultStore().hasKnownPath(p),
  flushHistory: () => getDefaultStore().flushNow(),
  getHistoryPath: () => getDefaultStore().getHistoryPath(),
};
