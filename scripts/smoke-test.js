// End-to-end smoke test: launches the real Electron app against a fake local Gemini server.
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const sharp = require('sharp');
const { _electron: electron } = require('playwright-core');

const root = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'picsense-smoke-'));
const userData = path.join(tmp, 'userData');
const photos = path.join(tmp, 'photos');
fs.mkdirSync(photos, { recursive: true });

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
}

async function makeImages() {
  const grad = (w, h, r, g, b) =>
    sharp({ create: { width: w, height: h, channels: 3, background: { r, g, b } } });
  // a: varied shapes, like a real photo. Flat stripes give an unstable dHash after resizing.
  const stripes = Buffer.alloc(200 * 150 * 3);
  for (let y = 0; y < 150; y += 1)
    for (let x = 0; x < 200; x += 1) {
      const o = (y * 200 + x) * 3;
      const v = Math.round(125 + 60 * Math.sin(x / 23 + y / 31) + 50 * Math.cos(y / 17 - x / 41));
      stripes[o] = v;
      stripes[o + 1] = v / 2;
      stripes[o + 2] = 100;
    }
  const base = sharp(stripes, { raw: { width: 200, height: 150, channels: 3 } });
  await base.clone().jpeg({ quality: 90 }).toFile(path.join(photos, 'a.jpg'));
  fs.copyFileSync(path.join(photos, 'a.jpg'), path.join(photos, 'a_copy.jpg'));
  await base.clone().resize(100, 75).jpeg({ quality: 80 }).toFile(path.join(photos, 'a_small.jpg'));
  await grad(120, 90, 200, 30, 30).png().toFile(path.join(photos, 'red.png'));
  await grad(120, 90, 20, 160, 60).webp().toFile(path.join(photos, 'green.webp'));
  await grad(120, 90, 90, 90, 200).png().toFile(path.join(photos, 'nokey.png'));
  fs.writeFileSync(path.join(photos, 'broken.jpg'), 'not an image at all');
  fs.writeFileSync(path.join(photos, 'notes.txt'), 'hello');
}

function startFakeGemini() {
  let calls = 0;
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', c => (body += c));
    req.on('end', () => {
      calls += 1;
      res.setHeader('Content-Type', 'application/json');
      if (req.method === 'GET') {
        res.end(JSON.stringify({ models: [] }));
        return;
      }
      // Simulate one transient 429 to exercise retry.
      if (calls === 3) {
        res.statusCode = 429;
        res.setHeader('retry-after', '1');
        res.end('{"error":{"message":"quota"}}');
        return;
      }
      const isJson = body.includes('responseSchema');
      const text = isJson
        ? JSON.stringify({
            decision: 'keep',
            reason: 'صورة واضحة وملوّنة',
            quality: 'high',
            category: 'nature',
          })
        : 'جاهز';
      res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }));
    });
  });
  return new Promise(resolve =>
    server.listen(0, '127.0.0.1', () =>
      resolve({ server, port: server.address().port, calls: () => calls })
    )
  );
}

(async () => {
  await makeImages();
  const fake = await startFakeGemini();
  const app = await electron.launch({
    ...(process.env.PICSENSE_EXE
      ? { executablePath: process.env.PICSENSE_EXE, args: [] }
      : { args: [root] }),
    env: {
      ...process.env,
      PICSENSE_USER_DATA_DIR: userData,
      PICSENSE_GEMINI_BASE_URL: `http://127.0.0.1:${fake.port}/v1beta/models`,
    },
  });
  const win = await app.firstWindow();
  const consoleErrors = [];
  win.on('console', m => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
  win.on('pageerror', e => consoleErrors.push(String(e)));
  await win.waitForLoadState('domcontentloaded');
  await win.waitForTimeout(800);

  check('window title is PicSense', (await win.title()).includes('PicSense'));
  check(
    'RTL Arabic by default',
    (await win.evaluate(() => document.documentElement.dir)) === 'rtl'
  );

  const info = await win.evaluate(() => window.picsenseAPI.getAppInfo());
  check('app info returned', info.name === 'PicSense' && !!info.version, info.version);

  // Without a key, ingest must report missing key (no crash, no analysis).
  // Uses its own photo: the app skips a path that is already in the session.
  const noKey = await win.evaluate(
    p => window.picsenseAPI.ingestFiles([p]),
    path.join(photos, 'nokey.png')
  );
  check(
    'ingest without key flags missingKey',
    noKey.missingKey === true && noKey.accepted.length === 1
  );

  // Save + test key
  const saved = await win.evaluate(() => window.picsenseAPI.saveApiKey('FAKE-TEST-KEY-1234567890'));
  check('key saves encrypted', saved.ok === true, saved.encryptionMethod || '');
  const tested = await win.evaluate(() => window.picsenseAPI.testApiKey());
  check('key test passes against fake Gemini', tested.ok === true, tested.model || tested.message);
  const settings = await win.evaluate(() => window.picsenseAPI.getSettings());
  check(
    'key is masked in settings',
    settings.hasKey && !settings.maskedKey.includes('FAKE-TEST-KEY-1234567890')
  );
  const secretFile = fs.readdirSync(userData).find(f => f.includes('secrets'));
  check(
    'plain key not written to disk',
    secretFile &&
      !fs.readFileSync(path.join(userData, secretFile), 'utf8').includes('FAKE-TEST-KEY')
  );

  // Ingest all files; collect updates
  const names = [
    'a.jpg',
    'a_copy.jpg',
    'a_small.jpg',
    'red.png',
    'green.webp',
    'broken.jpg',
    'notes.txt',
  ];
  const paths = names.map(n => path.join(photos, n));
  const ingest = await win.evaluate(async ps => {
    window.__updates = [];
    window.picsenseAPI.onAnalysisUpdate(u => window.__updates.push(u));
    return await window.picsenseAPI.ingestFiles(ps);
  }, paths);
  check('5 valid images accepted', ingest.accepted.length === 5, String(ingest.accepted.length));
  check(
    'broken + unsupported rejected',
    ingest.rejected.length === 2,
    ingest.rejected.map(r => r.fileName).join(',')
  );

  await win
    .waitForFunction(
      n => window.__updates.filter(u => u.status === 'done' || u.status === 'error').length >= n,
      ingest.accepted.length + 0,
      { timeout: 60000 }
    )
    .catch(() => {});
  const updates = await win.evaluate(() => window.__updates);
  const done = new Set(updates.filter(u => u.status === 'done').map(u => u.id));
  check(
    'all 5 analyzed (incl. retry after 429)',
    done.size === 5,
    `${done.size}/5, fake calls=${fake.calls()}`
  );
  const sample = updates.find(u => u.status === 'done');
  check(
    'result has decision/reason/quality/category',
    sample &&
      sample.decision === 'keep' &&
      sample.reason &&
      sample.quality === 'high' &&
      sample.category === 'nature'
  );

  const dup = await win.evaluate(() => window.picsenseAPI.scanDuplicates({ scope: 'workspace' }));
  check(
    'duplicate scan groups exact + similar copies',
    dup.ok && dup.groupCount >= 1 && dup.duplicateCount >= 3,
    `groups=${dup.groupCount} dup=${dup.duplicateCount}`
  );
  check(
    'exact copy flagged as exact group',
    dup.groups.some(g => g.dupType === 'exact' || g.itemIds.length >= 3)
  );

  const history = await win.evaluate(() => window.picsenseAPI.getHistory());
  check('history stored 5 analyses', history.length === 5, String(history.length));

  // UI check: screenshot of workspace
  await win.screenshot({ path: path.join(tmp, 'workspace.png') });

  // Delete one copy -> Recycle Bin; file must disappear, others stay
  const victim = ingest.accepted.find(a => a.fileName === 'a_copy.jpg');
  const del = await win.evaluate(
    v => window.picsenseAPI.deleteFiles({ items: [{ id: v.id, filePath: v.filePath }] }),
    victim
  );
  check(
    'delete sends file to Recycle Bin',
    del.ok &&
      !fs.existsSync(path.join(photos, 'a_copy.jpg')) &&
      fs.existsSync(path.join(photos, 'a.jpg'))
  );
  const hist2 = await win.evaluate(() => window.picsenseAPI.getHistory());
  check('deleted item removed from history', hist2.length === 4);

  // Safety: delete must refuse non-image paths
  const bad = await win.evaluate(
    p => window.picsenseAPI.deleteFiles({ items: [{ id: 'x', filePath: p }] }),
    path.join(photos, 'notes.txt')
  );
  check(
    'delete refuses non-image file',
    bad.failed.length === 1 && fs.existsSync(path.join(photos, 'notes.txt'))
  );

  // ---- Real UI flow: file picker (stubbed dialog) -> cards -> details -> About/updater
  const ui1 = path.join(photos, 'ui_1.jpg');
  const ui2 = path.join(photos, 'ui_2.png');
  await sharp({
    create: { width: 160, height: 120, channels: 3, background: { r: 10, g: 80, b: 200 } },
  })
    .jpeg()
    .toFile(ui1);
  await sharp({
    create: { width: 160, height: 120, channels: 3, background: { r: 230, g: 190, b: 20 } },
  })
    .png()
    .toFile(ui2);
  await app.evaluate(
    ({ dialog }, ps) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: ps });
    },
    [ui1, ui2]
  );
  await win.click('#addPhotosBtn');
  await win.waitForSelector('.card', { timeout: 15000 });
  await win
    .waitForFunction(() => document.querySelectorAll('.card .badge.keep').length >= 2, null, {
      timeout: 40000,
    })
    .catch(() => {});
  const keepBadges = await win.evaluate(
    () => document.querySelectorAll('.card .badge.keep').length
  );
  check(
    'UI: picker adds cards and analysis badges appear',
    keepBadges >= 2,
    `keep badges=${keepBadges}`
  );
  const total = await win.evaluate(() =>
    Number(document.getElementById('summaryTotal').textContent.replace(/\D/g, ''))
  );
  check('UI: summary counter reflects analyzed photos', total >= 2, String(total));
  await win.screenshot({ path: path.join(tmp, 'gallery.png') });
  await win.click('.card .details');
  await win.waitForTimeout(400);
  check(
    'UI: details modal opens',
    !(await win.evaluate(() => document.getElementById('detailModal').classList.contains('hidden')))
  );
  await win.click('#closeDetailBtn');
  await win.click('#openSettingsBtn');
  await win.click('#settingsTabBtnAbout');
  await win.click('#updateCheckBtn');
  await win
    .waitForFunction(
      () =>
        document.getElementById('updateStatus').textContent.length > 0 &&
        !document.getElementById('updateCheckBtn').disabled,
      null,
      { timeout: 20000 }
    )
    .catch(() => {});
  const upd = await win.evaluate(() => document.getElementById('updateStatus').textContent);
  check('UI: update check returns a status', upd.length > 5, upd);
  await win.screenshot({ path: path.join(tmp, 'about.png') });
  await win.click('#closeSettingsBtn');
  // Theme + language toggles
  await win.click('#langToggleBtn');
  await win.waitForTimeout(300);
  check(
    'language toggles to LTR English',
    (await win.evaluate(() => document.documentElement.dir)) === 'ltr'
  );
  await win.click('#themeToggleBtn');
  await win.waitForTimeout(300);
  check(
    'dark theme applied',
    (await win.evaluate(() => document.documentElement.getAttribute('data-theme'))) === 'dark'
  );
  await win.screenshot({ path: path.join(tmp, 'dark-en.png') });

  check(
    'no renderer console errors',
    consoleErrors.length === 0,
    consoleErrors.slice(0, 3).join(' | ')
  );

  await app.close();
  fake.server.close();
  const failed = results.filter(r => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed. Screenshots: ${tmp}`);
  process.exit(failed.length ? 1 : 0);
})().catch(e => {
  console.error('SMOKE CRASH', e);
  process.exit(2);
});
