const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { MESSAGES } = require('../src/main/messages');

test('main process messages have 100% ar/en key parity', () => {
  const arKeys = Object.keys(MESSAGES.ar).sort();
  const enKeys = Object.keys(MESSAGES.en).sort();
  assert.deepStrictEqual(arKeys, enKeys);
});

test('renderer i18n has 100% ar/en key parity and covers all index.html attributes', () => {
  const i18nPath = path.join(__dirname, '../src/renderer/i18n.js');
  const htmlPath = path.join(__dirname, '../src/renderer/index.html');
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(i18nPath, 'utf8'), ctx);
  const { ar, en } = ctx.window.PicSenseI18n.STRINGS;

  assert.deepStrictEqual(Object.keys(ar).sort(), Object.keys(en).sort());

  const html = fs.readFileSync(htmlPath, 'utf8');
  const attrRegex = /data-i18n(?:-(?:placeholder|title|aria))?="([^"]+)"/g;
  const missing = [];
  let m;
  while ((m = attrRegex.exec(html)) !== null) {
    if (!(m[1] in ar)) missing.push(m[1]);
  }
  assert.deepStrictEqual(missing, []);
});
