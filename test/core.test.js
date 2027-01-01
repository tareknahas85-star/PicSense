const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  parseGeminiJsonText,
  normalizeCategory,
  mapHttpError,
  buildGenerationConfig,
  analyzeImageWithGemini,
  testApiKeyWithGemini,
} = require('../src/main/geminiService');
const { isNewer, parseVersion, isAllowedReleaseUrl, checkLatest } = require('../src/main/updater');
const {
  findDuplicateGroups,
  collectImagePaths,
  isSupportedImagePath,
  hammingHex,
} = require('../src/main/imageProcessor');

test('parseGeminiJsonText accepts clean and fenced JSON', () => {
  const ok = '{"decision":"keep","reason":"صورة واضحة","quality":"high","category":"nature"}';
  assert.deepStrictEqual(parseGeminiJsonText(ok), {
    decision: 'keep',
    reason: 'صورة واضحة',
    quality: 'high',
    category: 'nature',
  });
  assert.strictEqual(parseGeminiJsonText('```json\n' + ok + '\n```').decision, 'keep');
});

test('parseGeminiJsonText rejects incomplete answers and localizes error', () => {
  assert.throws(() => parseGeminiJsonText('hello', 'en'), {
    code: 'INVALID_JSON',
    message: /valid JSON/i,
  });
  assert.throws(() => parseGeminiJsonText('{"decision":"maybe","reason":"x","quality":"high"}'), {
    code: 'INVALID_JSON',
  });
  assert.throws(() => parseGeminiJsonText('{"decision":"keep","reason":"","quality":"high"}'), {
    code: 'INVALID_JSON',
  });
});

test('normalizeCategory maps aliases and unknowns', () => {
  assert.strictEqual(normalizeCategory('Portrait'), 'people');
  assert.strictEqual(normalizeCategory('pets'), 'animals');
  assert.strictEqual(normalizeCategory('???'), 'other');
  assert.strictEqual(normalizeCategory(undefined), 'other');
});

test('mapHttpError produces the right codes in ar and en', () => {
  assert.strictEqual(mapHttpError(429, '{}').code, 'RATE_LIMIT');
  assert.strictEqual(mapHttpError(403, '{}').code, 'INVALID_KEY');
  assert.strictEqual(
    mapHttpError(400, '{"error":{"message":"API key not valid"}}').code,
    'INVALID_KEY'
  );
  assert.strictEqual(mapHttpError(404, '{}').code, 'MODEL_NOT_FOUND');
  assert.strictEqual(mapHttpError(503, '{}').code, 'SERVER_ERROR');
  assert.match(mapHttpError(429, '{}', 'en').message, /rate limit/i);
});

test('buildGenerationConfig picks thinking settings per model family', () => {
  assert.deepStrictEqual(buildGenerationConfig('gemini-2.5-flash').thinkingConfig, {
    thinkingBudget: 0,
  });
  assert.deepStrictEqual(buildGenerationConfig('gemini-3.5-flash-lite').thinkingConfig, {
    thinkingLevel: 'minimal',
  });
  assert.strictEqual(
    buildGenerationConfig('gemini-3.5-flash-lite', { includeThinking: false }).thinkingConfig,
    undefined
  );
});

test('analyzeImageWithGemini respects preferredModel and AbortSignal', async () => {
  await assert.rejects(analyzeImageWithGemini({ apiKey: '', base64Data: 'x' }), {
    code: 'MISSING_KEY',
  });
  let calledUrl = '';
  const fakeFetch = async url => {
    calledUrl = url;
    return {
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: '{"decision":"review","reason":"Blurry shot","quality":"low","category":"other"}',
                },
              ],
            },
          },
        ],
      }),
    };
  };
  const r = await analyzeImageWithGemini({
    apiKey: 'k',
    base64Data: 'x',
    lang: 'en',
    preferredModel: 'gemini-2.5-flash',
    _fetch: fakeFetch,
    _baseUrl: 'http://x',
    _useCache: false,
  });
  assert.strictEqual(r.decision, 'review');
  assert.strictEqual(r.model, 'gemini-2.5-flash');
  assert.match(calledUrl, /gemini-2\.5-flash:generateContent$/);

  const ac = new AbortController();
  ac.abort();
  await assert.rejects(
    analyzeImageWithGemini({
      apiKey: 'k',
      base64Data: 'x',
      signal: ac.signal,
      _fetch: fakeFetch,
      _baseUrl: 'http://x',
      _useCache: false,
    }),
    { code: 'CANCELLED' }
  );
});

test('testApiKeyWithGemini supports English prompt and message', async () => {
  let bodySent = '';
  const fakeFetch = async (_url, opts) => {
    bodySent = opts.body;
    return {
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text: 'Ready' }] } }] }),
    };
  };
  const res = await testApiKeyWithGemini('test-key', {
    lang: 'en',
    _fetch: fakeFetch,
    _baseUrl: 'http://x',
    _useCache: false,
  });
  assert.ok(res.ok);
  assert.match(bodySent, /Ready/);
  assert.match(res.message, /API key verified/i);
});

test('updater version comparison and URL allowlist', () => {
  assert.deepStrictEqual(parseVersion('v1.2.3'), [1, 2, 3]);
  assert.ok(isNewer('1.0.1', '1.0.0'));
  assert.ok(isNewer('v2.0.0', '1.9.9'));
  assert.ok(!isNewer('1.0.0', '1.0.0'));
  assert.ok(!isNewer('0.9.0', '1.0.0'));
  assert.ok(!isNewer('garbage', '1.0.0'));
  assert.ok(
    isAllowedReleaseUrl('https://github.com/tareknahas85-star/PicSense/releases/tag/v1.0.1')
  );
  assert.ok(!isAllowedReleaseUrl('https://evil.example/PicSense/'));
});

test('checkLatest handles success, 404 and network failure', async () => {
  const good = await checkLatest('1.0.0', {
    fetchFn: async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        tag_name: 'v1.1.0',
        html_url: 'https://github.com/tareknahas85-star/PicSense/releases/tag/v1.1.0',
        body: 'x',
      }),
    }),
  });
  assert.ok(good.ok && good.isNewer && good.latest === '1.1.0');
  const none = await checkLatest('1.0.0', { fetchFn: async () => ({ ok: false, status: 404 }) });
  assert.ok(none.ok && none.noRelease && !none.isNewer);
  const net = await checkLatest('1.0.0', {
    fetchFn: async () => {
      throw new Error('offline');
    },
  });
  assert.ok(!net.ok && net.code === 'NETWORK');
  const evil = await checkLatest('1.0.0', {
    fetchFn: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ tag_name: 'v9.0.0', html_url: 'https://evil.example/x' }),
    }),
  });
  assert.ok(evil.url.startsWith('https://github.com/tareknahas85-star/PicSense/'));
});

test('findDuplicateGroups handles exact, similar, mixed groups, and sensitivity', async () => {
  const mk = (id, over = {}) => ({
    id,
    fileHash: 'h-' + id,
    dHash: 'ffffffffffffffff',
    avgRgb: [100, 100, 100],
    originalWidth: 100,
    originalHeight: 100,
    quality: 'medium',
    fileSize: 10,
    addedAt: '2026-01-01',
    ...over,
  });

  // Mixed group: 2 exact copies + 1 visually similar copy (hamming distance = 4)
  const items = [
    mk('a', { fileHash: 'same', dHash: 'f0f0f0f0f0f0f0f0', quality: 'low' }),
    mk('b', { fileHash: 'same', dHash: 'f0f0f0f0f0f0f0f0', quality: 'high' }),
    mk('c', { fileHash: 'near', dHash: 'f0f0f0f0f0f0f0ff', quality: 'medium' }),
    mk('d', { fileHash: 'other', dHash: '0000000000000000', avgRgb: [250, 10, 10] }),
  ];
  assert.strictEqual(hammingHex('f0f0f0f0f0f0f0f0', 'f0f0f0f0f0f0f0ff'), 4);

  const balanced = await findDuplicateGroups(items, { sensitivity: 'balanced' });
  assert.strictEqual(balanced.groups.length, 1);
  assert.strictEqual(balanced.groups[0].dupType, 'mixed');
  assert.strictEqual(balanced.groups[0].keepId, 'b');
  assert.strictEqual(balanced.metaById.get('a').dupIsExactCopy, true);
  assert.strictEqual(balanced.metaById.get('c').dupIsExactCopy, false);

  const strict = await findDuplicateGroups(items, { sensitivity: 'strict' });
  assert.strictEqual(strict.groups.length, 1);
  assert.strictEqual(strict.duplicateCount, 2);
  assert.strictEqual(strict.groups[0].dupType, 'exact');
});

test('collectImagePaths expands nested folders and checks expanded extensions', () => {
  assert.ok(isSupportedImagePath('photo.HEIC') === false);
  assert.ok(isSupportedImagePath('photo.avif'));
  assert.ok(isSupportedImagePath('photo.tiff'));
  assert.ok(isSupportedImagePath('photo.bmp'));

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'picsense-walk-'));
  try {
    fs.mkdirSync(path.join(tmp, 'sub'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'a.jpg'), 'x');
    fs.writeFileSync(path.join(tmp, 'sub', 'b.avif'), 'x');
    fs.writeFileSync(path.join(tmp, 'sub', 'skip.txt'), 'x');
    const found = collectImagePaths([tmp]);
    assert.strictEqual(found.length, 2);
    assert.ok(found.some(f => f.endsWith('a.jpg')));
    assert.ok(found.some(f => f.endsWith('b.avif')));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
