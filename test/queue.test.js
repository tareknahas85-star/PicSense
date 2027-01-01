const test = require('node:test');
const assert = require('node:assert');
const { AnalysisQueue } = require('../src/main/analysisQueue');
const { PicSenseError } = require('../src/main/geminiService');

test('AnalysisQueue prevents deleted in-flight items from re-entering history', async () => {
  const saved = [];
  const updates = [];
  let releaseAnalyze;

  const q = new AnalysisQueue(u => updates.push(u), {
    getLang: () => 'en',
    getApiKeyFn: () => 'fake-key',
    prepareImageFn: async fp => ({
      fileName: 'a.jpg',
      filePath: fp,
      fileSize: 10,
      originalWidth: 10,
      originalHeight: 10,
      sentWidth: 10,
      sentHeight: 10,
      mimeType: 'image/jpeg',
      base64Data: 'x',
    }),
    analyzeFn: () =>
      new Promise(resolve => {
        releaseAnalyze = () =>
          resolve({
            decision: 'keep',
            reason: 'Nice',
            quality: 'high',
            category: 'nature',
            model: 'm',
          });
      }),
    upsertHistoryFn: items => saved.push(...items),
  });

  q.enqueue([{ id: 'del-1', filePath: '/tmp/a.jpg' }]);
  await new Promise(r => setTimeout(r, 15));
  q.removeById('del-1');
  releaseAnalyze();
  await new Promise(r => setTimeout(r, 25));

  assert.strictEqual(saved.length, 0);
  assert.ok(!updates.some(u => u.id === 'del-1' && u.status === 'done'));
});

test('AnalysisQueue auto-pauses on INVALID_KEY and resumes cleanly', async () => {
  const states = [];
  const updates = [];
  let calls = 0;

  const q = new AnalysisQueue(u => updates.push(u), {
    getLang: () => 'en',
    getConcurrency: () => 1,
    getApiKeyFn: () => 'bad-key',
    prepareImageFn: async fp => ({
      fileName: 'a.jpg',
      filePath: fp,
      fileSize: 10,
      originalWidth: 10,
      originalHeight: 10,
      sentWidth: 10,
      sentHeight: 10,
      mimeType: 'image/jpeg',
      base64Data: 'x',
    }),
    analyzeFn: async () => {
      calls += 1;
      if (calls === 1) throw new PicSenseError('INVALID_KEY', 'Bad key', 403);
      return { decision: 'keep', reason: 'Good', quality: 'high', category: 'nature', model: 'm' };
    },
    upsertHistoryFn: () => {},
    onStateChange: s => states.push(s),
  });

  q.enqueue([
    { id: '1', filePath: '/tmp/1.jpg' },
    { id: '2', filePath: '/tmp/2.jpg' },
  ]);
  await new Promise(r => setTimeout(r, 30));

  assert.strictEqual(q.getState().paused, true);
  assert.strictEqual(q.getState().pauseReason, 'INVALID_KEY');
  assert.strictEqual(calls, 1);

  q.resume();
  await new Promise(r => setTimeout(r, 30));
  assert.strictEqual(calls, 2);
  assert.ok(updates.some(u => u.id === '2' && u.status === 'done'));
  assert.ok(states.length > 0);
});

test('AnalysisQueue cancelAll clears queued items and emits local status', () => {
  const updates = [];
  const q = new AnalysisQueue(u => updates.push(u), {
    getLang: () => 'en',
    getApiKeyFn: () => 'k',
    prepareImageFn: async () => new Promise(() => {}),
    analyzeFn: async () => new Promise(() => {}),
    upsertHistoryFn: () => {},
  });
  q.pause('USER');
  q.enqueue([
    { id: 'q1', filePath: '/tmp/q1.jpg' },
    { id: 'q2', filePath: '/tmp/q2.jpg' },
  ]);
  q.cancelAll();
  assert.strictEqual(q.getState().queuedCount, 0);
  assert.strictEqual(updates.filter(u => u.status === 'local').length, 2);
});
