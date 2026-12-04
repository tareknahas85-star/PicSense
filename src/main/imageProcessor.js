const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const sharp = require('sharp');

// Disable libvips file cache so Windows never keeps file handles open when moving photos to Recycle Bin
sharp.cache(false);

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const MAX_DIMENSION = 1024;
const CARD_THUMB_SIZE = 480;
const HISTORY_THUMB_SIZE = 320;
const DETAIL_PREVIEW_SIZE = 1280;

function isSupportedImagePath(filePath) {
  if (!filePath || typeof filePath !== 'string') return false;
  const ext = path.extname(filePath).toLowerCase();
  return ALLOWED_EXTENSIONS.has(ext);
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
      const lumRight = 0.299 * raw[idxRight] + 0.587 * raw[idxRight + 1] + 0.114 * raw[idxRight + 2];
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
    Math.round(sumB / totalPixels)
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
    Math.abs(rgbA[0] - rgbB[0]) +
    Math.abs(rgbA[1] - rgbB[1]) +
    Math.abs(rgbA[2] - rgbB[2])
  ) / 3;
}

async function findDuplicateGroups(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return { groups: [], metaById: new Map(), duplicateCount: 0 };
  }

  const enriched = [];
  for (const item of items) {
    if (!item || !item.id) continue;
    let { fileHash, dHash, avgRgb } = item;
    if ((!fileHash || !dHash) && item.filePath && fs.existsSync(item.filePath)) {
      try {
        const fp = await computeImageFingerprints(item.filePath);
        fileHash = fp.fileHash;
        dHash = fp.dHash;
        avgRgb = fp.avgRgb;
      } catch {
        // Ignore unreadable files
      }
    }
    enriched.push({
      ...item,
      fileHash: fileHash || null,
      dHash: dHash || null,
      avgRgb: avgRgb || null
    });
  }

  const n = enriched.length;
  const parent = Array.from({ length: n }, (_, idx) => idx);
  const find = (x) => {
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

  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const a = enriched[i];
      const b = enriched[j];

      if (a.fileHash && b.fileHash && a.fileHash === b.fileHash) {
        union(i, j);
        continue;
      }

      if (a.dHash && b.dHash) {
        const dist = hammingHex(a.dHash, b.dHash);
        if (dist <= 6) {
          const arA = a.originalWidth && a.originalHeight ? a.originalWidth / a.originalHeight : null;
          const arB = b.originalWidth && b.originalHeight ? b.originalWidth / b.originalHeight : null;
          const arDiff = arA && arB ? Math.abs(arA - arB) : 0;
          const colorDiff = rgbDistance(a.avgRgb, b.avgRgb);
          if (arDiff <= 0.25 && colorDiff <= 28) {
            union(i, j);
          }
        }
      }
    }
  }

  const clusters = new Map();
  for (let i = 0; i < n; i += 1) {
    const root = find(i);
    if (!clusters.has(root)) clusters.set(root, []);
    clusters.get(root).push(enriched[i]);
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
      dupRecommendedKeep: false
    });
  }

  for (const cluster of clusters.values()) {
    if (cluster.length < 2) continue;
    groupNumber += 1;

    const firstHash = cluster[0].fileHash;
    const isExactGroup = Boolean(firstHash) && cluster.every((c) => c.fileHash === firstHash);
    const dupType = isExactGroup ? 'exact' : 'similar';

    const sorted = cluster.slice().sort((a, b) => {
      const qa = qualityRank[a.quality] || 0;
      const qb = qualityRank[b.quality] || 0;
      if (qb !== qa) return qb - qa;
      const areaA = (a.originalWidth || 0) * (a.originalHeight || 0);
      const areaB = (b.originalWidth || 0) * (b.originalHeight || 0);
      if (areaB !== areaA) return areaB - areaA;
      const sizeA = a.fileSize || 0;
      const sizeB = b.fileSize || 0;
      if (sizeB !== sizeA) return sizeB - sizeA;
      return new Date(a.addedAt || 0).getTime() - new Date(b.addedAt || 0).getTime();
    });

    const keepId = sorted[0].id;
    duplicateCount += cluster.length;

    groups.push({
      groupId: groupNumber,
      dupType,
      keepId,
      itemIds: sorted.map((c) => c.id)
    });

    for (const c of cluster) {
      metaById.set(c.id, {
        fileHash: c.fileHash,
        dHash: c.dHash,
        avgRgb: c.avgRgb,
        isDuplicate: true,
        dupGroupId: groupNumber,
        dupType,
        dupRecommendedKeep: c.id === keepId
      });
    }
  }

  return { groups, metaById, duplicateCount };
}

async function createThumbDataUrl(input, maxSize = CARD_THUMB_SIZE, quality = 78) {
  const source = Buffer.isBuffer(input) ? input : await fs.promises.readFile(input);
  const buf = await sharp(source)
    .rotate()
    .resize(maxSize, maxSize, {
      fit: 'inside',
      withoutEnlargement: true
    })
    .flatten({ background: { r: 237, g: 235, b: 228 } })
    .jpeg({ quality, mozjpeg: false })
    .toBuffer();
  return `data:image/jpeg;base64,${buf.toString('base64')}`;
}

async function inspectAndThumb(filePath) {
  if (!isSupportedImagePath(filePath)) {
    throw new Error('صيغة الملف غير مدعومة. الصيغ المدعومة هي JPG وPNG وWEBP فقط.');
  }

  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    throw new Error('تعذر العثور على ملف الصورة على الجهاز.');
  }

  if (!stat.isFile()) {
    throw new Error('المسار المحدد ليس ملف صورة صالح.');
  }

  let originalWidth = null;
  let originalHeight = null;
  let thumbnailDataUrl = '';
  let historyThumbDataUrl = '';
  let fileHash = null;
  let dHash = null;
  let avgRgb = null;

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
    throw new Error('تعذر قراءة ملف الصورة. قد يكون الملف تالفاً أو غير صالح.');
  }

  return {
    filePath,
    fileName: path.basename(filePath),
    fileSize: stat.size,
    originalWidth,
    originalHeight,
    thumbnailDataUrl,
    historyThumbDataUrl,
    fileHash,
    dHash,
    avgRgb
  };
}

async function prepareImageForGemini(filePath) {
  if (!isSupportedImagePath(filePath)) {
    throw new Error('صيغة الملف غير مدعومة. الصيغ المدعومة هي JPG وPNG وWEBP فقط.');
  }

  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    throw new Error('تعذر العثور على ملف الصورة على الجهاز.');
  }

  if (!stat.isFile()) {
    throw new Error('المسار المحدد ليس ملف صورة صالح.');
  }

  const fileBuffer = await fs.promises.readFile(filePath);
  const meta = await sharp(fileBuffer).metadata();
  const resizedBuffer = await sharp(fileBuffer)
    .rotate()
    .resize(MAX_DIMENSION, MAX_DIMENSION, {
      fit: 'inside',
      withoutEnlargement: true
    })
    .flatten({ background: { r: 248, g: 247, b: 243 } })
    .jpeg({ quality: 84, mozjpeg: false })
    .toBuffer();

  const resizedMeta = await sharp(resizedBuffer).metadata();

  return {
    filePath,
    fileName: path.basename(filePath),
    fileSize: stat.size,
    originalWidth: meta.width || null,
    originalHeight: meta.height || null,
    sentWidth: resizedMeta.width || null,
    sentHeight: resizedMeta.height || null,
    mimeType: 'image/jpeg',
    base64Data: resizedBuffer.toString('base64')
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
  isSupportedImagePath,
  computeImageFingerprints,
  findDuplicateGroups,
  inspectAndThumb,
  prepareImageForGemini,
  getDetailPreview
};
