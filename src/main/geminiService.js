const crypto = require('crypto');

const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const GEMINI_CANDIDATE_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-4-hydrogen',
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash'
];
const GEMINI_BASE_URL = process.env.PICSENSE_GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta/models';
const VALID_CATEGORIES = ['nature', 'people', 'animals', 'screenshot', 'documents', 'other'];

const resolvedModelByKeyHash = new Map();

class PicSenseError extends Error {
  constructor(code, message, status = null, rawMessage = '') {
    super(message);
    this.name = 'PicSenseError';
    this.code = code;
    this.status = status;
    this.rawMessage = rawMessage;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function hashApiKey(apiKey) {
  return crypto.createHash('sha256').update(String(apiKey || '')).digest('hex');
}

function normalizeCategory(rawCategory) {
  if (typeof rawCategory !== 'string') return 'other';
  const c = rawCategory.trim().toLowerCase();
  if (VALID_CATEGORIES.includes(c)) return c;
  if (c === 'screenshots' || c === 'screen' || c === 'ui') return 'screenshot';
  if (c === 'person' || c === 'portrait' || c === 'faces' || c === 'human') return 'people';
  if (c === 'animal' || c === 'pet' || c === 'pets' || c === 'wildlife') return 'animals';
  if (c === 'landscape' || c === 'scenery' || c === 'outdoor') return 'nature';
  if (c === 'document' || c === 'doc' || c === 'receipt' || c === 'text') return 'documents';
  return 'other';
}

function parseGeminiJsonText(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    throw new PicSenseError('INVALID_JSON', 'لم يُرجع Gemini أي نص لتحليله.');
  }

  let cleaned = rawText.trim();
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }

  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new PicSenseError('INVALID_JSON', 'رد Gemini لم يكن بصيغة JSON صالحة. أعد المحاولة.');
  }

  const decision = parsed?.decision;
  const quality = parsed?.quality;
  const reason = typeof parsed?.reason === 'string' ? parsed.reason.trim() : '';
  const category = normalizeCategory(parsed?.category);

  if (!['keep', 'review'].includes(decision)) {
    throw new PicSenseError('INVALID_JSON', 'قرار التحليل من Gemini غير مكتمل (keep/review).');
  }
  if (!['high', 'medium', 'low'].includes(quality)) {
    throw new PicSenseError('INVALID_JSON', 'تقدير الجودة من Gemini غير مكتمل (high/medium/low).');
  }
  if (!reason) {
    throw new PicSenseError('INVALID_JSON', 'لم يتضمن رد Gemini سبب القرار بالعربية.');
  }

  return { decision, reason, quality, category };
}

function mapHttpError(status, bodyText) {
  let apiMessage = '';
  try {
    const parsed = JSON.parse(bodyText);
    apiMessage = String(parsed?.error?.message || '').trim();
  } catch {
    apiMessage = String(bodyText || '').trim();
  }

  const shortApiMessage = apiMessage.length > 180 ? `${apiMessage.slice(0, 177)}...` : apiMessage;
  const lower = (apiMessage + ' ' + (bodyText || '')).toLowerCase();

  if (
    status === 401 ||
    status === 403 ||
    (status === 400 && (lower.includes('api key') || lower.includes('api_key_invalid') || lower.includes('invalid key')))
  ) {
    return new PicSenseError(
      'INVALID_KEY',
      'مفتاح Gemini API غير صالح أو مرفوض. تأكد من المفتاح في الإعدادات.',
      status,
      shortApiMessage
    );
  }

  if (status === 404) {
    const detail = shortApiMessage ? ` (${shortApiMessage})` : '';
    return new PicSenseError(
      'MODEL_NOT_FOUND',
      `النموذج المطلوب غير متاح لهذا المفتاح (404)${detail}. جرّب تحديث المفتاح أو التحقق من Google AI Studio.`,
      status,
      shortApiMessage
    );
  }

  if (status === 429) {
    return new PicSenseError(
      'RATE_LIMIT',
      'تم تجاوز الحد المجاني لطلبات Gemini (429). انتظر قليلاً ثم أعد المحاولة.',
      status,
      shortApiMessage
    );
  }

  if (status >= 500) {
    return new PicSenseError(
      'SERVER_ERROR',
      'خادم Gemini يواجه ضغطاً مؤقتاً حالياً. حاول مجدداً بعد لحظات.',
      status,
      shortApiMessage
    );
  }

  const detail = shortApiMessage ? `: ${shortApiMessage}` : '.';
  return new PicSenseError(
    'API_ERROR',
    `تعذر إتمام التحليل من Gemini (رمز ${status})${detail}`,
    status,
    shortApiMessage
  );
}

function isNetworkFailure(err) {
  if (!err) return false;
  if (err.name === 'AbortError' || err.name === 'TimeoutError') return true;
  const msg = String(err.message || '').toLowerCase();
  const code = String(err.cause?.code || err.code || '').toUpperCase();
  return (
    msg.includes('fetch failed') ||
    msg.includes('network') ||
    msg.includes('enotfound') ||
    msg.includes('econnrefused') ||
    msg.includes('etimedout') ||
    ['ENOTFOUND', 'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'UND_ERR_CONNECT_TIMEOUT'].includes(code)
  );
}

function isThinkingConfigError(err) {
  if (!err || err.status !== 400) return false;
  const text = `${err.rawMessage || ''} ${err.message || ''}`.toLowerCase();
  return (
    text.includes('thinking') ||
    text.includes('thinkingconfig') ||
    text.includes('thinkinglevel') ||
    text.includes('thinkingbudget')
  );
}

function buildGenerationConfig(model, { forJson = true, includeThinking = true } = {}) {
  const isLegacy25 = /^gemini-2\.5/i.test(model);
  const isFlashLite = /flash-lite/i.test(model);

  const config = forJson
    ? {
        temperature: 0.2,
        maxOutputTokens: isLegacy25 || isFlashLite ? 512 : 1024,
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            decision: {
              type: 'STRING',
              enum: ['keep', 'review']
            },
            reason: {
              type: 'STRING'
            },
            quality: {
              type: 'STRING',
              enum: ['high', 'medium', 'low']
            },
            category: {
              type: 'STRING',
              enum: VALID_CATEGORIES
            }
          },
          required: ['decision', 'reason', 'quality', 'category']
        }
      }
    : {
        temperature: 0,
        maxOutputTokens: isLegacy25 || isFlashLite ? 64 : 128
      };

  if (includeThinking) {
    if (isLegacy25) {
      config.thinkingConfig = { thinkingBudget: 0 };
    } else if (/^gemini-3\.\d+-flash-lite/i.test(model)) {
      config.thinkingConfig = { thinkingLevel: 'minimal' };
    } else if (/^gemini-(3|4)/i.test(model)) {
      config.thinkingConfig = { thinkingLevel: 'low' };
    }
  }

  return config;
}

async function callGeminiWithRetry(
  url,
  apiKey,
  payload,
  { maxRetries = 3, timeoutMs = 45000, fetchFn = fetch } = {}
) {
  let attempt = 0;

  while (true) {
    attempt += 1;
    let res;
    try {
      res = await fetchFn(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(timeoutMs)
      });
    } catch (err) {
      if (isNetworkFailure(err)) {
        if (attempt <= 2) {
          await sleep(1200 * attempt);
          continue;
        }
        throw new PicSenseError(
          'NETWORK_ERROR',
          'تعذر الاتصال بخدمة Gemini. تحقق من اتصال الإنترنت أو الـVPN وحاول مجدداً.'
        );
      }
      throw new PicSenseError('API_ERROR', err.message || 'خطأ غير متوقع أثناء الاتصال بـ Gemini.');
    }

    if (res.ok) {
      return await res.json();
    }

    const bodyText = await res.text().catch(() => '');

    if (res.status === 429 && attempt <= maxRetries) {
      const retryAfterSec = Number(res.headers.get('retry-after'));
      const baseDelay = Number.isFinite(retryAfterSec) && retryAfterSec > 0
        ? Math.min(retryAfterSec * 1000, 20000)
        : Math.min(2500 * Math.pow(2, attempt - 1), 16000);
      const jitter = Math.floor(Math.random() * 600);
      await sleep(baseDelay + jitter);
      continue;
    }

    if (res.status >= 500 && attempt <= 2) {
      await sleep(1500 * attempt);
      continue;
    }

    throw mapHttpError(res.status, bodyText);
  }
}

async function listAvailableGenerateModels(apiKey, { fetchFn = fetch, baseUrl = GEMINI_BASE_URL, timeoutMs = 15000 } = {}) {
  try {
    const res = await fetchFn(baseUrl, {
      method: 'GET',
      headers: {
        'x-goog-api-key': apiKey
      },
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (!res.ok) return [];
    const data = await res.json();
    const models = Array.isArray(data?.models) ? data.models : [];
    const usable = models
      .filter((m) => Array.isArray(m?.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => String(m?.name || '').replace(/^models\//, ''))
      .filter((name) => /^gemini-/i.test(name) && !/tts|live|image|embedding|aqa|robotics|computer-use|omni|genie/i.test(name));

    const score = (name) => {
      if (/flash-lite/i.test(name)) return 0;
      if (/flash/i.test(name)) return 1;
      if (/hydrogen/i.test(name)) return 2;
      return 3;
    };
    usable.sort((a, b) => score(a) - score(b));
    return usable;
  } catch {
    return [];
  }
}

async function callModelWithThinkingFallback({
  model,
  apiKey,
  buildPayload,
  retryOpts,
  fetchFn,
  baseUrl
}) {
  const endpoint = `${baseUrl}/${model}:generateContent`;
  try {
    const payload = buildPayload(model, true);
    return await callGeminiWithRetry(endpoint, apiKey, payload, { ...retryOpts, fetchFn });
  } catch (err) {
    if (isThinkingConfigError(err)) {
      const fallbackPayload = buildPayload(model, false);
      return await callGeminiWithRetry(endpoint, apiKey, fallbackPayload, { ...retryOpts, fetchFn });
    }
    throw err;
  }
}

async function executeWithModelFallback({
  apiKey,
  buildPayload,
  retryOpts,
  fetchFn = fetch,
  baseUrl = GEMINI_BASE_URL,
  useCache = true
}) {
  const keyHash = hashApiKey(apiKey);
  const cachedModel = useCache ? resolvedModelByKeyHash.get(keyHash) : null;
  const initialCandidates = Array.from(
    new Set([cachedModel, ...GEMINI_CANDIDATE_MODELS].filter(Boolean))
  );
  const tried = new Set();
  let lastNotFoundError = null;

  for (const model of initialCandidates) {
    tried.add(model);
    try {
      const data = await callModelWithThinkingFallback({
        model,
        apiKey,
        buildPayload,
        retryOpts,
        fetchFn,
        baseUrl
      });
      if (useCache) {
        resolvedModelByKeyHash.set(keyHash, model);
      }
      return { data, model };
    } catch (err) {
      if (err instanceof PicSenseError && (err.code === 'MODEL_NOT_FOUND' || err.status === 404)) {
        if (useCache && resolvedModelByKeyHash.get(keyHash) === model) {
          resolvedModelByKeyHash.delete(keyHash);
        }
        lastNotFoundError = err;
        continue;
      }
      throw err;
    }
  }

  // All known candidates returned 404 — discover active generateContent models on this key
  const discovered = await listAvailableGenerateModels(apiKey, { fetchFn, baseUrl });
  for (const model of discovered) {
    if (tried.has(model)) continue;
    tried.add(model);
    try {
      const data = await callModelWithThinkingFallback({
        model,
        apiKey,
        buildPayload,
        retryOpts,
        fetchFn,
        baseUrl
      });
      if (useCache) {
        resolvedModelByKeyHash.set(keyHash, model);
      }
      return { data, model };
    } catch (err) {
      if (err instanceof PicSenseError && (err.code === 'MODEL_NOT_FOUND' || err.status === 404)) {
        lastNotFoundError = err;
        continue;
      }
      throw err;
    }
  }

  throw lastNotFoundError || new PicSenseError(
    'MODEL_NOT_FOUND',
    'لم يتم العثور على نموذج Gemini متاح لهذا المفتاح (404).'
  );
}

function extractTextFromCandidate(candidate) {
  const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
  const answerParts = parts
    .filter((p) => typeof p?.text === 'string' && !p.thought)
    .map((p) => p.text);

  if (answerParts.length > 0) {
    return answerParts.join('\n').trim();
  }

  return parts.find((p) => typeof p?.text === 'string')?.text || '';
}

async function analyzeImageWithGemini({ apiKey, base64Data, mimeType, lang = 'ar', _fetch, _baseUrl, _useCache }) {
  if (!apiKey || !apiKey.trim()) {
    throw new PicSenseError(
      'MISSING_KEY',
      'لم يتم إعداد مفتاح Gemini API بعد. افتح الإعدادات لإضافة المفتاح المجاني.'
    );
  }

  const prompt = lang === 'en'
    ? [
        'You are a smart photo triage assistant inside the "PicSense" app.',
        'Analyze this photo and suggest:',
        '1) decision: "keep" if the photo is sharp, meaningful, well-lit, or useful documentation; or "review" if it is blurry, shaky, too dark, clearly redundant, or a disposable snap worth reviewing.',
        '2) reason: a short, clear English sentence (5 to 14 words) describing the photo and why you recommend keeping or reviewing it.',
        '3) quality: "high", "medium", or "low" based on sharpness, lighting, and framing.',
        '4) category: exactly one of "nature", "people", "animals", "screenshot", "documents", or "other".',
        'Reply with a strict JSON object only, no extra text.'
      ].join('\n')
    : [
        'أنت مساعد ذكي لفرز الصور في تطبيق «PicSense».',
        'حلّل هذه الصورة واقترح للمستخدم:',
        '1) decision: "keep" إذا كانت الصورة واضحة أو جميلة أو ذات معنى/توثيق مفيد، أو "review" إذا كانت مهزوزة، ضبابية، مظلمة جداً، مكررة بشكل واضح، أو لقطة عابرة تستحق مراجعة المستخدم.',
        '2) reason: جملة عربية قصيرة ومباشرة (5 إلى 14 كلمة) تصف محتوى الصورة وسبب التوصية.',
        '3) quality: "high" أو "medium" أو "low" بناءً على الحدة والإضاءة والتكوين.',
        '4) category: صنّف الصورة إلى قيمة واحدة فقط: "nature" (طبيعة/مناظر/بحر/سماء/نباتات)، "people" (أشخاص/سيلفي/عائلة/وجوه)، "animals" (حيوانات/طيور)، "screenshot" (لقطة شاشة هاتف أو حاسوب/محادثات/تطبيقات)، "documents" (مستندات/فواتير/أوراق/نصوص)، أو "other" (طعام/أغراض/مبانٍ/غير ذلك).',
        'أجب بكائن JSON صارم فقط بدون أي نص إضافي.'
      ].join('\n');

  const { data, model } = await executeWithModelFallback({
    apiKey: apiKey.trim(),
    buildPayload: (modelName, includeThinking) => ({
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inline_data: {
                mime_type: mimeType || 'image/jpeg',
                data: base64Data
              }
            }
          ]
        }
      ],
      generationConfig: buildGenerationConfig(modelName, { forJson: true, includeThinking })
    }),
    retryOpts: { maxRetries: 3, timeoutMs: 45000 },
    fetchFn: _fetch || fetch,
    baseUrl: _baseUrl || GEMINI_BASE_URL,
    useCache: _useCache !== false
  });

  const candidate = data?.candidates?.[0];
  if (!candidate) {
    const blockReason = data?.promptFeedback?.blockReason;
    if (blockReason) {
      throw new PicSenseError('API_ERROR', `تعذر تحليل هذه الصورة بسبب قيود المحتوى (${blockReason}).`);
    }
    throw new PicSenseError('INVALID_JSON', 'لم يرد أي مرشح تحليل من Gemini.');
  }

  const textPart = extractTextFromCandidate(candidate);
  const parsed = parseGeminiJsonText(textPart);

  return {
    ...parsed,
    model
  };
}

async function testApiKeyWithGemini(rawKey, { _fetch, _baseUrl, _useCache } = {}) {
  const apiKey = typeof rawKey === 'string' ? rawKey.trim() : '';
  if (!apiKey) {
    throw new PicSenseError('MISSING_KEY', 'أدخل مفتاح Gemini API أولاً للاختبار.');
  }

  const { model } = await executeWithModelFallback({
    apiKey,
    buildPayload: (modelName, includeThinking) => ({
      contents: [{ parts: [{ text: 'أجب بكلمة جاهز فقط.' }] }],
      generationConfig: buildGenerationConfig(modelName, { forJson: false, includeThinking })
    }),
    retryOpts: { maxRetries: 1, timeoutMs: 20000 },
    fetchFn: _fetch || fetch,
    baseUrl: _baseUrl || GEMINI_BASE_URL,
    useCache: _useCache !== false
  });

  return {
    ok: true,
    model,
    message: `تم التحقق من المفتاح بنجاح — الاتصال بـ Gemini (${model}) جاهز.`
  };
}

module.exports = {
  GEMINI_MODEL,
  GEMINI_CANDIDATE_MODELS,
  VALID_CATEGORIES,
  normalizeCategory,
  PicSenseError,
  analyzeImageWithGemini,
  testApiKeyWithGemini,
  parseGeminiJsonText,
  mapHttpError,
  buildGenerationConfig,
  extractTextFromCandidate
};
