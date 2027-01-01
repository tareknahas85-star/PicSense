const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const sharp = require('sharp');
const { msg } = require('./messages');

// Disable libvips file cache so Windows never keeps file handles open when moving photos to Recycle Bin
sharp.cache(false);

const ALLOWED_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.avif',
  '.gif',
  '.tiff',
  '.tif',
  '.bmp',
]);

const MAX_DIMENSION = 1024;
const CARD_THUMB_SIZE = 480;
const HISTORY_THUMB_SIZE = 320;
const DETAIL_PREVIEW_SIZE = 1440;

const SENSITIVITY_PRESETS = {
  strict: { maxHamming: 3, maxArDiff: 0.15, maxColorDiff: 18 },
  balanced: { maxHamming: 8, maxArDiff: 0.25, maxColorDiff: 28 },
  loose: { maxHamming: 12, maxArDiff: 0.35, maxColorDiff: 40 },
};

function isSupportedImagePath(filePath) {
  if (!filePath || typeof filePath !== 'string') return false;
  const ext = path.extname(filePath).toLowerCase();
  return ALLOWED_EXTENSIONS.has(ext);
}

function collectImagePaths(inputPaths, { maxFiles = 2000, maxDepth = 8 } = {}) {
  const result = [];
  const seen = new Set();

  function addFile(filePath) {
    if (result.length >= maxFiles) return;
    if (!isSupportedImagePath(filePath)) return;
    const resolved = path.resolve(filePath);
    const key = resolved.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(resolved);
  }

  function walk(target, depth) {
    if (result.length >= maxFiles || depth > maxDepth) return;
    let stat;
    try {
      stat = fs.statSync(target);
    } catch {
      return;
    }
    if (stat.isFile()) {
      addFile(target);
      return;
    }
    if (stat.isDirectory()) {
      let entries;
      try {
        entries = fs.readdirSync(target, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (result.length >= maxFiles) break;
        if (entry.name.startsWith('.')) continue;
        const full = path.join(target, entry.name);
        if (entry.isDirectory()) {
          walk(full, depth + 1);
        } else if (entry.isFile()) {
          addFile(full);
        }
      }
    }
  }

  if (Array.isArray(inputPaths)) {
    for (const p of inputPaths) {
      if (typeof p === 'string' && p.trim()) {
        // Keep non-supported files in the top-level list if passed directly so caller can report rejection
        let isDir = false;
        try {
          isDir = fs.statSync(p).isDirectory();
        } catch {
          isDir = false;
        }
        if (isDir) {
          // isDir is used in this condition
          void isDir;
          walk(p, 0);
        } else {
          const resolved = path.resolve(p);
          const key = resolved.toLowerCase();
          if (!seen.has(key)) {
            seen.add(key);
            result.push(resolved);
          }
        }
      }
    }
  }

  return result;
}

async function computeImageFingerprints(filePath, existingBuffer = null) {
  const fileBuffer = existingBuffer || (await fs.promises.readFile(filePath));
  const fileHash = crypto.createHash('sha256').update(fileBuffer).digest('hex');

  const raw = await sharp(fileBuffer)
    .rotate()
    .resize(9, 8, { fit: 'fill' })
    .removeAlpha()
    .raw()
    .toBuffer();

  // Compute 64-bit dHash + average RGB from single 9x8 RGB buffer
  let bits = '';
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  const totalPixels = 9 * 8;

  for (let i = 0; i < totalPixels; i += 1) {
    const off = i * 3;
    sumR += raw[off];
    sumG += raw[off + 1];
    sumB += raw[off + 2];
  }

  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      const idxLeft = (y * 9 + x) * 3;
      const idxRight = (y * 9 + x + 1) * 3;
      const lumLeft = 0.299 * raw[idxLeft] + 0.587 * raw[idxLeft + 1] + 0.114 * raw[idxLeft + 2];
      const lumRight =
        0.299 * raw[idxRight] + 0.587 * raw[idxRight + 1] + 0.114 * raw[idxRight + 2];
      bits += lumLeft > lumRight ? '1' : '0';
    }
  }

  let dHash = '';
  for (let i = 0; i < 64; i += 4) {
    dHash += parseInt(bits.slice(i, i + 4), 2).toString(16);
  }

  const avgRgb = [
    Math.round(sumR / totalPixels),
    Math.round(sumG / totalPixels),
    Math.round(sumB / totalPixels),
  ];

  return { fileHash, dHash, avgRgb };
}

function hammingHex(hexA, hexB) {
  if (!hexA || !hexB || hexA.length !== hexB.length) return 64;
  let dist = 0;
  for (let i = 0; i < hexA.length; i += 1) {
    const xor = parseInt(hexA[i], 16) ^ parseInt(hexB[i], 16);
    dist += (xor & 1) + ((xor >> 1) & 1) + ((xor >> 2) & 1) + ((xor >> 3) & 1);
  }
  return dist;
}

function rgbDistance(rgbA, rgbB) {
  if (!Array.isArray(rgbA) || !Array.isArray(rgbB) || rgbA.length < 3 || rgbB.length < 3) {
    return 0;
  }
  return (
    (Math.abs(rgbA[0] - rgbB[0]) + Math.abs(rgbA[1] - rgbB[1]) + Math.abs(rgbA[2] - rgbB[2])) / 3
  );
}

function areSimilarPair(a, b, preset) {
  if (!a.dHash || !b.dHash) return false;
  const dist = hammingHex(a.dHash, b.dHash);
  if (dist > preset.maxHamming) return false;
  const arA = a.originalWidth && a.originalHeight ? a.originalWidth / a.originalHeight : null;
  const arB = b.originalWidth && b.originalHeight ? b.originalWidth / b.originalHeight : null;
  const arDiff = arA && arB ? Math.abs(arA - arB) : 0;
  if (arDiff > preset.maxArDiff) return false;
  const colorDiff = rgbDistance(a.avgRgb, b.avgRgb);
  return colorDiff <= preset.maxColorDiff;
}

async function findDuplicateGroups(items, { sensitivity = 'balanced' } = {}) {
  if (!Array.isArray(items) || items.length === 0) {
    return { groups: [], metaById: new Map(), duplicateCount: 0, newlyComputed: [] };
  }

  const preset = SENSITIVITY_PRESETS[sensitivity] || SENSITIVITY_PRESETS.balanced;
  const enriched = [];
  const newlyComputed = [];

  for (const item of items) {
    if (!item || !item.id) continue;
    let { fileHash, dHash, avgRgb } = item;
    if ((!fileHash || !dHash) && item.filePath && fs.existsSync(item.filePath)) {
      try {
        const fp = await computeImageFingerprints(item.filePath);
        fileHash = fp.fileHash;
        dHash = fp.dHash;
        avgRgb = fp.avgRgb;
        newlyComputed.push({ id: item.id, fileHash, dHash, avgRgb });
      } catch {
        // Ignore unreadable files
      }
    }
    enriched.push({
      ...item,
      fileHash: fileHash || null,
      dHash: dHash || null,
      avgRgb: avgRgb || null,
    });
  }

  const n = enriched.length;
  // First group byte-identical files using SHA-256 hash buckets (O(n))
  const exactBuckets = new Map();
  for (let i = 0; i < n; i += 1) {
    const h = enriched[i].fileHash;
    if (!h) continue;
    if (!exactBuckets.has(h)) exactBuckets.set(h, []);
    exactBuckets.get(h).push(i);
  }

  const parent = Array.from({ length: n }, (_, idx) => idx);
  const find = x => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const exactDupFlags = new Array(n).fill(false);
  for (const idxs of exactBuckets.values()) {
    if (idxs.length > 1) {
      for (let k = 0; k < idxs.length; k += 1) {
        exactDupFlags[idxs[k]] = true;
        if (k > 0) union(idxs[0], idxs[k]);
      }
    }
  }

  // Perceptual similarity clustering using representative guards to avoid runaway single-link chaining
  const clusterReps = new Map();
  for (let i = 0; i < n; i += 1) {
    const root = find(i);
    if (!clusterReps.has(root)) clusterReps.set(root, i);
  }

  const uniqueIndices = [];
  const seenExact = new Set();
  for (let i = 0; i < n; i += 1) {
    const h = enriched[i].fileHash;
    if (h) {
      if (seenExact.has(h)) continue;
      seenExact.add(h);
    }
    uniqueIndices.push(i);
  }

  for (let aIdx = 0; aIdx < uniqueIndices.length; aIdx += 1) {
    const i = uniqueIndices[aIdx];
    const a = enriched[i];
    if (!a.dHash) continue;
    for (let bIdx = aIdx + 1; bIdx < uniqueIndices.length; bIdx += 1) {
      const j = uniqueIndices[bIdx];
      const b = enriched[j];
      if (!b.dHash) continue;
      const ri = find(i);
      const rj = find(j);
      if (ri === rj) continue;
      const repA = enriched[clusterReps.get(ri)];
      const repB = enriched[clusterReps.get(rj)];
      if (areSimilarPair(a, b, preset) && areSimilarPair(repA, repB, preset)) {
        union(ri, rj);
      }
    }
  }

  const clusters = new Map();
  for (let i = 0; i < n; i += 1) {
    const root = find(i);
    if (!clusters.has(root)) clusters.set(root, []);
    clusters.get(root).push({ item: enriched[i], isExact: exactDupFlags[i] });
  }

  const qualityRank = { high: 3, medium: 2, low: 1 };
  const metaById = new Map();
  const groups = [];
  let groupNumber = 0;
  let duplicateCount = 0;

  for (const item of enriched) {
    metaById.set(item.id, {
      fileHash: item.fileHash,
      dHash: item.dHash,
      avgRgb: item.avgRgb,
      isDuplicate: false,
      dupGroupId: null,
      dupType: null,
      dupIsExactCopy: false,
      dupRecommendedKeep: false,
      dupDistance: null,
    });
  }

  for (const cluster of clusters.values()) {
    if (cluster.length < 2) continue;
    groupNumber += 1;

    const firstHash = cluster[0].item.fileHash;
    const isExactGroup = Boolean(firstHash) && cluster.every(c => c.item.fileHash === firstHash);
    const hasMixedExact = !isExactGroup && cluster.some(c => c.isExact);
    const dupType = isExactGroup ? 'exact' : hasMixedExact ? 'mixed' : 'similar';

    const sorted = cluster.slice().sort((a, b) => {
      const qa = qualityRank[a.item.quality] || 0;
      const qb = qualityRank[b.item.quality] || 0;
      if (qb !== qa) return qb - qa;
      const areaA = (a.item.originalWidth || 0) * (a.item.originalHeight || 0);
      const areaB = (b.item.originalWidth || 0) * (b.item.originalHeight || 0);
      if (areaB !== areaA) return areaB - areaA;
      const sizeA = a.item.fileSize || 0;
      const sizeB = b.item.fileSize || 0;
      if (sizeB !== sizeA) return sizeB - sizeA;
      return new Date(a.item.addedAt || 0).getTime() - new Date(b.item.addedAt || 0).getTime();
    });

    const keepItem = sorted[0].item;
    const keepId = keepItem.id;
    duplicateCount += cluster.length;

    groups.push({
      groupId: groupNumber,
      dupType,
      keepId,
      itemIds: sorted.map(c => c.item.id),
    });

    for (const entry of cluster) {
      const c = entry.item;
      const dist =
        c.id === keepId
          ? 0
          : c.fileHash && keepItem.fileHash && c.fileHash === keepItem.fileHash
            ? 0
            : hammingHex(c.dHash, keepItem.dHash);
      metaById.set(c.id, {
        fileHash: c.fileHash,
        dHash: c.dHash,
        avgRgb: c.avgRgb,
        isDuplicate: true,
        dupGroupId: groupNumber,
        dupType,
        dupIsExactCopy: entry.isExact,
        dupRecommendedKeep: c.id === keepId,
        dupDistance: dist,
      });
    }
  }

  return { groups, metaById, duplicateCount, newlyComputed };
}

async function createThumbDataUrl(input, maxSize = CARD_THUMB_SIZE, quality = 78) {
  const source = Buffer.isBuffer(input) ? input : await fs.promises.readFile(input);
  const buf = await sharp(source)
    .rotate()
    .resize(maxSize, maxSize, {
      fit: 'inside',
      withoutEnlargement: true,
    })
    .flatten({ background: { r: 237, g: 242, b: 247 } })
    .jpeg({ quality, mozjpeg: false })
    .toBuffer();
  return `data:image/jpeg;base64,${buf.toString('base64')}`;
}

async function inspectAndThumb(filePath, { lang = 'ar' } = {}) {
  if (!isSupportedImagePath(filePath)) {
    throw new Error(msg(lang, 'unsupportedFormat'));
  }

  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    throw new Error(msg(lang, 'fileNotFound'));
  }

  if (!stat.isFile()) {
    throw new Error(msg(lang, 'notAFile'));
  }

  let originalWidth = null;
  let originalHeight = null;
  let thumbnailDataUrl = '';
  let historyThumbDataUrl = '';
  let fileHash = null;
  let dHash = null;
  let avgRgb = null;

  // Silence unused variable warnings (values are returned in the object)
  void originalWidth;
  void originalHeight;
  void thumbnailDataUrl;
  void historyThumbDataUrl;
  void fileHash;
  void dHash;
  void avgRgb;

  try {
    const fileBuffer = await fs.promises.readFile(filePath);
    const meta = await sharp(fileBuffer).metadata();
    originalWidth = meta.width || null;
    originalHeight = meta.height || null;
    thumbnailDataUrl = await createThumbDataUrl(fileBuffer, CARD_THUMB_SIZE, 78);
    historyThumbDataUrl = await createThumbDataUrl(fileBuffer, HISTORY_THUMB_SIZE, 66);
    const fp = await computeImageFingerprints(filePath, fileBuffer);
    fileHash = fp.fileHash;
    dHash = fp.dHash;
    avgRgb = fp.avgRgb;
  } catch {
    throw new Error(msg(lang, 'unreadableImage'));
  }

  return {
    filePath: path.resolve(filePath),
    fileName: path.basename(filePath),
    fileSize: stat.size,
    originalWidth,
    originalHeight,
    thumbnailDataUrl,
    historyThumbDataUrl,
    fileHash,
    dHash,
    avgRgb,
  };
}

async function prepareImageForGemini(filePath, { lang = 'ar' } = {}) {
  if (!isSupportedImagePath(filePath)) {
    throw new Error(msg(lang, 'unsupportedFormat'));
  }

  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    throw new Error(msg(lang, 'fileNotFound'));
  }

  if (!stat.isFile()) {
    throw new Error(msg(lang, 'notAFile'));
  }

  const fileBuffer = await fs.promises.readFile(filePath);
  const meta = await sharp(fileBuffer).metadata();
  const resizedBuffer = await sharp(fileBuffer)
    .rotate()
    .resize(MAX_DIMENSION, MAX_DIMENSION, {
      fit: 'inside',
      withoutEnlargement: true,
    })
    .flatten({ background: { r: 244, g: 247, b: 251 } })
    .jpeg({ quality: 84, mozjpeg: false })
    .toBuffer();

  const resizedMeta = await sharp(resizedBuffer).metadata();

  return {
    filePath: path.resolve(filePath),
    fileName: path.basename(filePath),
    fileSize: stat.size,
    originalWidth: meta.width || null,
    originalHeight: meta.height || null,
    sentWidth: resizedMeta.width || null,
    sentHeight: resizedMeta.height || null,
    mimeType: 'image/jpeg',
    base64Data: resizedBuffer.toString('base64'),
  };
}

async function getDetailPreview(filePath) {
  if (!isSupportedImagePath(filePath) || !fs.existsSync(filePath)) {
    return null;
  }
  try {
    return await createThumbDataUrl(filePath, DETAIL_PREVIEW_SIZE, 86);
  } catch {
    return null;
  }
}

module.exports = {
  ALLOWED_EXTENSIONS,
  MAX_DIMENSION,
  SENSITIVITY_PRESETS,
  isSupportedImagePath,
  collectImagePaths,
  computeImageFingerprints,
  hammingHex,
  findDuplicateGroups,
  inspectAndThumb,
  prepareImageForGemini,
  getDetailPreview,
};
