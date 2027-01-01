// Checks the latest GitHub release of PicSense. Pure helpers are exported for unit tests.
const REPO = 'tareknahas85-star/PicSense';
const API_URL = `https://api.github.com/repos/${REPO}/releases/latest`;
const RELEASE_URL_PREFIX = `https://github.com/${REPO}/`;

function parseVersion(v) {
  const m = String(v || '')
    .trim()
    .replace(/^v/i, '')
    .match(/^(\d+)(?:\.(\d+))?(?:\.(\d+))?/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2] || 0), Number(m[3] || 0)];
}

function isNewer(latest, current) {
  const a = parseVersion(latest);
  const b = parseVersion(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i += 1) {
    if (a[i] > b[i]) return true;
    if (a[i] < b[i]) return false;
  }
  return false;
}

function isAllowedReleaseUrl(url) {
  return typeof url === 'string' && url.startsWith(RELEASE_URL_PREFIX);
}

async function checkLatest(
  currentVersion,
  { fetchFn = fetch, apiUrl = API_URL, timeoutMs = 12000 } = {}
) {
  let res;
  try {
    res = await fetchFn(apiUrl, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'PicSense-updater' },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    return { ok: false, code: 'NETWORK', current: currentVersion };
  }
  if (res.status === 404)
    return {
      ok: true,
      current: currentVersion,
      latest: currentVersion,
      isNewer: false,
      noRelease: true,
    };
  if (!res.ok) return { ok: false, code: `HTTP_${res.status}`, current: currentVersion };
  let data;
  try {
    data = await res.json();
  } catch {
    return { ok: false, code: 'BAD_RESPONSE', current: currentVersion };
  }
  const latest = String(data.tag_name || '').replace(/^v/i, '');
  const htmlUrl = isAllowedReleaseUrl(data.html_url)
    ? data.html_url
    : `${RELEASE_URL_PREFIX}releases/latest`;
  return {
    ok: true,
    current: currentVersion,
    latest,
    isNewer: isNewer(latest, currentVersion),
    url: htmlUrl,
    notes: String(data.body || '').slice(0, 600),
  };
}

module.exports = {
  REPO,
  parseVersion,
  isNewer,
  isAllowedReleaseUrl,
  checkLatest,
  RELEASE_URL_PREFIX,
};
