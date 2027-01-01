const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createSettingsStore, DEFAULT_SETTINGS } = require('../src/main/settingsStore');
const { createKeyStore } = require('../src/main/keyStore');
const { createHistoryStore } = require('../src/main/historyStore');

function makeTmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('settingsStore defaults to light theme and persists updates/reset', () => {
  const dir = makeTmpDir('picsense-settings-');
  try {
    const store = createSettingsStore(() => dir);
    const initial = store.get();
    assert.strictEqual(initial.themeMode, 'light');
    assert.strictEqual(DEFAULT_SETTINGS.themeMode, 'light');

    const updated = store.update({ themeMode: 'system', concurrency: 99, dupSensitivity: 'loose' });
    assert.strictEqual(updated.themeMode, 'system');
    assert.strictEqual(updated.concurrency, 4);
    assert.strictEqual(updated.dupSensitivity, 'loose');

    const reloaded = createSettingsStore(() => dir).get();
    assert.strictEqual(reloaded.themeMode, 'system');
    assert.strictEqual(reloaded.dupSensitivity, 'loose');

    const reset = store.reset();
    assert.strictEqual(reset.themeMode, 'light');
    assert.strictEqual(reset.concurrency, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('keyStore uses safeStorage when available and reports fallback when not', () => {
  const dir = makeTmpDir('picsense-keys-');
  try {
    const mockSafe = {
      isEncryptionAvailable: () => true,
      encryptString: s => Buffer.from('ENC:' + s, 'utf8'),
      decryptString: b => b.toString('utf8').replace(/^ENC:/, ''),
    };
    const s1 = createKeyStore({ getUserDataDir: () => dir, safeStorage: mockSafe });
    const saved1 = s1.saveApiKey('AIzaSyFakeKey123456');
    assert.strictEqual(saved1.isFallback, false);
    assert.strictEqual(s1.getApiKey(), 'AIzaSyFakeKey123456');
    assert.ok(!fs.readFileSync(s1.getSecretsPath(), 'utf8').includes('AIzaSyFakeKey123456'));

    const s2 = createKeyStore({
      getUserDataDir: () => dir,
      safeStorage: { isEncryptionAvailable: () => false },
    });
    const saved2 = s2.saveApiKey('FallbackKey987654');
    assert.strictEqual(saved2.isFallback, true);
    assert.strictEqual(s2.getApiKey(), 'FallbackKey987654');
    assert.strictEqual(s2.getSettingsSummary().isFallback, true);
    assert.throws(() => s2.saveApiKey('x', 'en'), /valid Gemini API key/i);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('historyStore externalizes thumbnails, tracks missing files, updates items, and cleans up on remove', () => {
  const dir = makeTmpDir('picsense-hist-');
  const dummyPhoto = path.join(dir, 'sample.jpg');
  fs.writeFileSync(dummyPhoto, 'fake');
  try {
    const store = createHistoryStore(() => dir);
    const thumb = 'data:image/jpeg;base64,' + Buffer.from('thumb-bytes').toString('base64');
    store.upsertHistoryItems(
      [
        {
          id: 'item-1',
          filePath: dummyPhoto,
          fileName: 'sample.jpg',
          decision: 'keep',
          category: 'nature',
          quality: 'high',
          analyzedAt: '2026-12-01T00:00:00.000Z',
          thumbnailDataUrl: thumb,
        },
      ],
      { immediate: true }
    );

    const rawJson = fs.readFileSync(store.getHistoryPath(), 'utf8');
    assert.ok(!rawJson.includes('data:image/jpeg;base64,'));
    assert.ok(fs.existsSync(path.join(dir, 'thumbs', 'item-1.jpg')));

    assert.ok(store.hasKnownPath(dummyPhoto));
    assert.ok(!store.hasKnownPath(path.join(dir, 'other.jpg')));

    const list1 = store.getAllHistory();
    assert.strictEqual(list1.length, 1);
    assert.strictEqual(list1[0].fileMissing, false);
    assert.strictEqual(list1[0].thumbnailDataUrl, thumb);

    store.updateHistoryItem('item-1', {
      decision: 'review',
      category: 'documents',
      userOverridden: true,
    });
    store.updateHashesBatch([{ id: 'item-1', fileHash: 'abc', dHash: '1234', avgRgb: [1, 2, 3] }]);
    store.flushNow();

    const reloaded = createHistoryStore(() => dir);
    const list2 = reloaded.getAllHistory();
    assert.strictEqual(list2[0].decision, 'review');
    assert.strictEqual(list2[0].fileHash, 'abc');

    fs.unlinkSync(dummyPhoto);
    assert.strictEqual(reloaded.getAllHistory()[0].fileMissing, true);

    reloaded.removeHistoryItems({ ids: ['item-1'] });
    assert.strictEqual(reloaded.getAllHistory().length, 0);
    assert.ok(!fs.existsSync(path.join(dir, 'thumbs', 'item-1.jpg')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
