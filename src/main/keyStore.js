const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const { app, safeStorage } = require('electron');

const SECRETS_FILE = 'picsense-secrets.json';

function getSecretsPath() {
  return path.join(app.getPath('userData'), SECRETS_FILE);
}

function getFallbackKey() {
  const material = `${os.hostname()}|${os.userInfo().username}|${app.getPath('userData')}|picsense-v1`;
  return crypto.scryptSync(material, 'picsense-fallback-salt-2026', 32);
}

function encryptFallback(plaintext) {
  const iv = crypto.randomBytes(12);
  const key = getFallbackKey();
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    method: 'aes-256-gcm-fallback',
    payload: enc.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64')
  };
}

function decryptFallback(record) {
  const key = getFallbackKey();
  const iv = Buffer.from(record.iv, 'base64');
  const tag = Buffer.from(record.tag, 'base64');
  const data = Buffer.from(record.payload, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const dec = Buffer.concat([decipher.update(data), decipher.final()]);
  return dec.toString('utf8');
}

function maskKey(key) {
  if (!key || typeof key !== 'string') return '';
  const clean = key.trim();
  if (clean.length <= 8) return '••••••••';
  return `${clean.slice(0, 4)}••••••${clean.slice(-4)}`;
}

function readRecord() {
  const filePath = getSecretsPath();
  if (!fs.existsSync(filePath)) return null;
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeRecordAtomic(record) {
  const filePath = getSecretsPath();
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.tmp`;
  const content = JSON.stringify(record, null, 2);
  fs.writeFileSync(tmpPath, content, { encoding: 'utf8', mode: 0o600 });
  try {
    fs.renameSync(tmpPath, filePath);
  } catch {
    fs.writeFileSync(filePath, content, { encoding: 'utf8', mode: 0o600 });
    try { fs.unlinkSync(tmpPath); } catch { /* ignore */ }
  }
}

function saveApiKey(rawKey) {
  const key = typeof rawKey === 'string' ? rawKey.trim() : '';
  if (!key) {
    throw new Error('يرجى إدخال مفتاح Gemini API صالح قبل الحفظ.');
  }

  let record;
  if (safeStorage.isEncryptionAvailable()) {
    const encrypted = safeStorage.encryptString(key);
    record = {
      version: 1,
      method: 'safeStorage',
      payload: encrypted.toString('base64'),
      updatedAt: new Date().toISOString()
    };
  } else {
    const fallback = encryptFallback(key);
    record = {
      version: 1,
      ...fallback,
      updatedAt: new Date().toISOString()
    };
  }

  writeRecordAtomic(record);
  return {
    ok: true,
    hasKey: true,
    maskedKey: maskKey(key),
    encryptionMethod: record.method
  };
}

function getApiKey() {
  const record = readRecord();
  if (!record || !record.payload) return null;

  try {
    if (record.method === 'safeStorage') {
      if (!safeStorage.isEncryptionAvailable()) return null;
      const buf = Buffer.from(record.payload, 'base64');
      return safeStorage.decryptString(buf);
    }
    if (record.method === 'aes-256-gcm-fallback') {
      return decryptFallback(record);
    }
    return null;
  } catch {
    return null;
  }
}

function clearApiKey() {
  const filePath = getSecretsPath();
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
  return { ok: true, hasKey: false, maskedKey: '' };
}

function getSettingsSummary() {
  const record = readRecord();
  const key = getApiKey();
  return {
    hasKey: Boolean(key),
    maskedKey: key ? maskKey(key) : '',
    encryptionMethod: record?.method || (safeStorage.isEncryptionAvailable() ? 'safeStorage' : 'aes-256-gcm-fallback'),
    updatedAt: record?.updatedAt || null
  };
}

module.exports = {
  saveApiKey,
  getApiKey,
  clearApiKey,
  getSettingsSummary,
  maskKey
};
