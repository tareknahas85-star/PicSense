const fs = require('fs');
const path = require('path');
const { app } = require('electron');

const HISTORY_FILE = 'picsense-history.json';
const MAX_HISTORY_ITEMS = 500;

function getHistoryPath() {
  return path.join(app.getPath('userData'), HISTORY_FILE);
}

function readHistoryFile() {
  const filePath = getHistoryPath();
  if (!fs.existsSync(filePath)) {
    return { version: 1, items: [] };
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.items)) {
      return { version: 1, items: [] };
    }
    return parsed;
  } catch {
    return { version: 1, items: [] };
  }
}

function writeHistoryAtomic(data) {
  const filePath = getHistoryPath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.tmp`;
  const content = JSON.stringify(data, null, 2);
  fs.writeFileSync(tmpPath, content, 'utf8');
  try {
    fs.renameSync(tmpPath, filePath);
  } catch {
    fs.writeFileSync(filePath, content, 'utf8');
    try { fs.unlinkSync(tmpPath); } catch { /* ignore */ }
  }
}

function getAllHistory() {
  const data = readHistoryFile();
  return data.items.slice().sort((a, b) => new Date(b.analyzedAt) - new Date(a.analyzedAt));
}

function upsertHistoryItems(newItems) {
  if (!Array.isArray(newItems) || newItems.length === 0) return getAllHistory();
  const data = readHistoryFile();
  const map = new Map();

  for (const item of data.items) {
    if (item && item.id) map.set(item.id, item);
  }
  for (const item of newItems) {
    if (item && item.id) {
      map.set(item.id, item);
    }
  }

  const merged = Array.from(map.values())
    .sort((a, b) => new Date(b.analyzedAt) - new Date(a.analyzedAt))
    .slice(0, MAX_HISTORY_ITEMS);

  writeHistoryAtomic({ version: 1, items: merged });
  return merged;
}

function removeHistoryItems({ ids = [], filePaths = [] } = {}) {
  const idSet = new Set(Array.isArray(ids) ? ids.filter(Boolean) : []);
  const pathSet = new Set(
    Array.isArray(filePaths) ? filePaths.filter(Boolean).map((p) => path.resolve(p).toLowerCase()) : []
  );

  if (idSet.size === 0 && pathSet.size === 0) {
    return getAllHistory();
  }

  const data = readHistoryFile();
  const remaining = data.items.filter((item) => {
    if (!item) return false;
    if (item.id && idSet.has(item.id)) return false;
    if (item.filePath && pathSet.has(path.resolve(item.filePath).toLowerCase())) return false;
    return true;
  });

  writeHistoryAtomic({ version: 1, items: remaining });
  return remaining.slice().sort((a, b) => new Date(b.analyzedAt) - new Date(a.analyzedAt));
}

function clearHistory() {
  writeHistoryAtomic({ version: 1, items: [] });
  return { ok: true, items: [] };
}

module.exports = {
  getAllHistory,
  upsertHistoryItems,
  removeHistoryItems,
  clearHistory,
  getHistoryPath
};
