const fs = require('fs');
const path = require('path');

const SETTINGS_FILE = 'picsense-settings.json';
const VALID_THEMES = ['light', 'dark', 'system'];
const VALID_LANGS = ['ar', 'en'];
const VALID_SENSITIVITIES = ['strict', 'balanced', 'loose'];

const DEFAULT_SETTINGS = {
  themeMode: 'light',
  lang: 'ar',
  concurrency: 2,
  dupSensitivity: 'balanced',
  preferredModel: '',
  autoAnalyze: true,
  maxHistoryItems: 1000,
  windowBounds: {
    width: 1360,
    height: 860,
    x: undefined,
    y: undefined,
    maximized: false,
  },
};

function clampInt(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function sanitizeSettings(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const wb = src.windowBounds && typeof src.windowBounds === 'object' ? src.windowBounds : {};
  return {
    themeMode: VALID_THEMES.includes(src.themeMode) ? src.themeMode : DEFAULT_SETTINGS.themeMode,
    lang: VALID_LANGS.includes(src.lang) ? src.lang : DEFAULT_SETTINGS.lang,
    concurrency: clampInt(src.concurrency, 1, 4, DEFAULT_SETTINGS.concurrency),
    dupSensitivity: VALID_SENSITIVITIES.includes(src.dupSensitivity)
      ? src.dupSensitivity
      : DEFAULT_SETTINGS.dupSensitivity,
    preferredModel:
      typeof src.preferredModel === 'string' ? src.preferredModel.trim().slice(0, 80) : '',
    autoAnalyze:
      typeof src.autoAnalyze === 'boolean' ? src.autoAnalyze : DEFAULT_SETTINGS.autoAnalyze,
    maxHistoryItems: clampInt(src.maxHistoryItems, 100, 5000, DEFAULT_SETTINGS.maxHistoryItems),
    windowBounds: {
      width: clampInt(wb.width, 900, 4096, DEFAULT_SETTINGS.windowBounds.width),
      height: clampInt(wb.height, 640, 2560, DEFAULT_SETTINGS.windowBounds.height),
      x: Number.isFinite(Number(wb.x)) ? Math.round(Number(wb.x)) : undefined,
      y: Number.isFinite(Number(wb.y)) ? Math.round(Number(wb.y)) : undefined,
      maximized: Boolean(wb.maximized),
    },
  };
}

function createSettingsStore(getUserDataDir) {
  let cache = null;

  function getPath() {
    return path.join(getUserDataDir(), SETTINGS_FILE);
  }

  function load() {
    const filePath = getPath();
    if (!fs.existsSync(filePath)) {
      cache = sanitizeSettings(DEFAULT_SETTINGS);
      return { ...cache, windowBounds: { ...cache.windowBounds } };
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      cache = sanitizeSettings(parsed);
    } catch {
      cache = sanitizeSettings(DEFAULT_SETTINGS);
    }
    return { ...cache, windowBounds: { ...cache.windowBounds } };
  }

  function get() {
    if (!cache) return load();
    return { ...cache, windowBounds: { ...cache.windowBounds } };
  }

  function writeAtomic(data) {
    const filePath = getPath();
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmpPath = `${filePath}.${process.pid}.tmp`;
    const content = JSON.stringify(data);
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

  function update(patch = {}) {
    const current = get();
    const merged = sanitizeSettings({
      ...current,
      ...patch,
      windowBounds: patch.windowBounds
        ? { ...current.windowBounds, ...patch.windowBounds }
        : current.windowBounds,
    });
    cache = merged;
    writeAtomic(merged);
    return { ...merged, windowBounds: { ...merged.windowBounds } };
  }

  function reset() {
    cache = sanitizeSettings(DEFAULT_SETTINGS);
    writeAtomic(cache);
    return { ...cache, windowBounds: { ...cache.windowBounds } };
  }

  return { get, load, update, reset, getPath };
}

let defaultStore = null;
function getDefaultStore() {
  if (!defaultStore) {
    const { app } = require('electron');
    defaultStore = createSettingsStore(() => app.getPath('userData'));
  }
  return defaultStore;
}

module.exports = {
  DEFAULT_SETTINGS,
  VALID_THEMES,
  VALID_LANGS,
  VALID_SENSITIVITIES,
  sanitizeSettings,
  createSettingsStore,
  getSettings: () => getDefaultStore().get(),
  updateSettings: patch => getDefaultStore().update(patch),
  resetSettings: () => getDefaultStore().reset(),
};
