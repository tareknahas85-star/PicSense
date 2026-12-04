const test = require('node:test');
const assert = require('node:assert');
const {
  parseGeminiJsonText,
  normalizeCategory,
  mapHttpError,
  buildGenerationConfig,
  analyzeImageWithGemini
} = require('../src/main/geminiService');
const { isNewer, parseVersion, isAllowedReleaseUrl, checkLatest } = require('../src/main/updater');
const { findDuplicateGroups } = require('../src/main/imageProcessor');

test('parseGeminiJsonText accepts clean and fenced JSON', () => {
  const ok = '{"decision":"keep","reason":"صورة واضحة","quality":"high","category":"nature"}';
  assert.deepStrictEqual(parseGeminiJsonText(ok), { decision: 'keep', reason: 'صورة واضحة', quality: 'high', category: 'nature' });
  assert.strictEqual(parseGeminiJsonText('```json\n' + ok + '\n```').decision, 'keep');
});

test('parseGeminiJsonText rejects incomplete answers', () => {
  assert.throws(() => parseGeminiJsonText('hello'), { code: 'INVALID_JSON' });
  assert.throws(() => parseGeminiJsonText('{"decision":"maybe","reason":"x","quality":"high"}'), { code: 'INVALID_JSON' });
  assert.throws(() => parseGeminiJsonText('{"decision":"keep","reason":"","quality":"high"}'), { code: 'INVALID_JSON' });
});

test('normalizeCategory maps aliases and unknowns', () => {
  assert.strictEqual(normalizeCategory('Portrait'), 'people');
  assert.strictEqual(normalizeCategory('pets'), 'animals');
  assert.strictEqual(normalizeCategory('???'), 'other');
  assert.strictEqual(normalizeCategory(undefined), 'other');
});

test('mapHttpError produces the right codes', () => {
  assert.strictEqual(mapHttpError(429, '{}').code, 'RATE_LIMIT');
  assert.strictEqual(mapHttpError(403, '{}').code, 'INVALID_KEY');
  assert.strictEqual(mapHttpError(400, '{"error":{"message":"API key not valid"}}').code, 'INVALID_KEY');
  assert.strictEqual(mapHttpError(404, '{}').code, 'MODEL_NOT_FOUND');
  assert.strictEqual(mapHttpError(503, '{}').code, 'SERVER_ERROR');
});

test('buildGenerationConfig picks thinking settings per model family', () => {
  assert.deepStrictEqual(buildGenerationConfig('gemini-2.5-flash').thinkingConfig, { thinkingBudget: 0 });
  assert.deepStrictEqual(buildGenerationConfig('gemini-3.5-flash-lite').thinkingConfig, { thinkingLevel: 'minimal' });
  assert.strictEqual(buildGenerationConfig('gemini-3.5-flash-lite', { includeThinking: false }).thinkingConfig, undefined);
});

test('analyzeImageWithGemini requires a key and parses a reply', async () => {
  await assert.rejects(analyzeImageWithGemini({ apiKey: '', base64Data: 'x' }), { code: 'MISSING_KEY' });
  const fakeFetch = async () => ({
    ok: true,
    json: async () => ({ candidates: [{ content: { parts: [{ text: '{"decision":"review","reason":"صورة مهزوزة","quality":"low","category":"other"}' }] } }] })
  });
  const r = await analyzeImageWithGemini({ apiKey: 'k', base64Data: 'x', _fetch: fakeFetch, _baseUrl: 'http://x', _useCache: false });
  assert.strictEqual(r.decision, 'review');
  assert.strictEqual(r.quality, 'low');
});

test('updater version comparison', () => {
  assert.deepStrictEqual(parseVersion('v1.2.3'), [1, 2, 3]);
  assert.ok(isNewer('1.0.1', '1.0.0'));
  assert.ok(isNewer('v2.0.0', '1.9.9'));
  assert.ok(!isNewer('1.0.0', '1.0.0'));
  assert.ok(!isNewer('0.9.0', '1.0.0'));
  assert.ok(!isNewer('garbage', '1.0.0'));
});

test('updater only opens project release URLs', () => {
  assert.ok(isAllowedReleaseUrl('https://github.com/tareknahas85-star/PicSense/releases/tag/v1.0.1'));
  assert.ok(!isAllowedReleaseUrl('https://evil.example/PicSense/'));
  assert.ok(!isAllowedReleaseUrl('https://github.com/someone-else/PicSense/'));
});

test('checkLatest handles success, 404 and network failure', async () => {
  const good = await checkLatest('1.0.0', { fetchFn: async () => ({ ok: true, status: 200, json: async () => ({ tag_name: 'v1.1.0', html_url: 'https://github.com/tareknahas85-star/PicSense/releases/tag/v1.1.0', body: 'x' }) }) });
  assert.ok(good.ok && good.isNewer && good.latest === '1.1.0');
  const none = await checkLatest('1.0.0', { fetchFn: async () => ({ ok: false, status: 404 }) });
  assert.ok(none.ok && none.noRelease && !none.isNewer);
  const net = await checkLatest('1.0.0', { fetchFn: async () => { throw new Error('offline'); } });
  assert.ok(!net.ok && net.code === 'NETWORK');
  const evil = await checkLatest('1.0.0', { fetchFn: async () => ({ ok: true, status: 200, json: async () => ({ tag_name: 'v9.0.0', html_url: 'https://evil.example/x' }) }) });
  assert.ok(evil.url.startsWith('https://github.com/tareknahas85-star/PicSense/'));
});

test('findDuplicateGroups clusters identical hashes and keeps the best', async () => {
  const mk = (id, over = {}) => ({ id, fileHash: 'h-' + id, dHash: 'ffffffffffffffff'.replace(/f/g, 'f'), avgRgb: [100, 100, 100], originalWidth: 100, originalHeight: 100, quality: 'medium', fileSize: 10, addedAt: '2026-01-01', ...over });
  const items = [
    mk('a', { fileHash: 'same', quality: 'low' }),
    mk('b', { fileHash: 'same', quality: 'high' }),
    mk('c', { fileHash: 'other', dHash: '0000000000000000', avgRgb: [250, 10, 10] })
  ];
  const { groups, duplicateCount } = await findDuplicateGroups(items);
  assert.strictEqual(groups.length, 1);
  assert.strictEqual(duplicateCount, 2);
  assert.strictEqual(groups[0].keepId, 'b');
  assert.strictEqual(groups[0].dupType, 'exact');
});
