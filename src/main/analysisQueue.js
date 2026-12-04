const { prepareImageForGemini } = require('./imageProcessor');
const { analyzeImageWithGemini, PicSenseError } = require('./geminiService');
const { getApiKey } = require('./keyStore');
const { upsertHistoryItems } = require('./historyStore');

const MAX_CONCURRENCY = 2;

class AnalysisQueue {
  constructor(onUpdate, getLang = () => 'ar') {
    this.onUpdate = onUpdate;
    this.getLang = typeof getLang === 'function' ? getLang : () => 'ar';
    this.queue = [];
    this.activeCount = 0;
    this.pendingOrActiveIds = new Set();
  }

  enqueue(items) {
    if (!Array.isArray(items) || items.length === 0) return 0;

    const apiKey = getApiKey();
    if (!apiKey) {
      for (const item of items) {
        if (!item || !item.id) continue;
        this.emit({
          id: item.id,
          status: 'error',
          errorCode: 'MISSING_KEY',
          errorMessage: 'لم يتم إعداد مفتاح Gemini API بعد. افتح الإعدادات لإضافة المفتاح المجاني ثم أعد المحاولة.'
        });
      }
      return 0;
    }

    let addedCount = 0;
    for (const item of items) {
      if (!item || !item.id || !item.filePath) continue;
      if (this.pendingOrActiveIds.has(item.id)) continue;
      this.pendingOrActiveIds.add(item.id);
      this.queue.push(item);
      addedCount += 1;
      this.emit({
        id: item.id,
        status: 'queued',
        errorCode: null,
        errorMessage: null
      });
    }

    this.pump();
    return addedCount;
  }

  retry(item) {
    if (!item || !item.id || !item.filePath) return 0;
    return this.enqueue([item]);
  }

  retryMany(items) {
    if (!Array.isArray(items) || items.length === 0) return 0;
    return this.enqueue(items);
  }

  removeById(itemId) {
    if (!itemId) return;
    this.pendingOrActiveIds.delete(itemId);
    this.queue = this.queue.filter((item) => item.id !== itemId);
  }

  pump() {
    while (this.activeCount < MAX_CONCURRENCY && this.queue.length > 0) {
      const next = this.queue.shift();
      this.activeCount += 1;
      this.processOne(next)
        .catch(() => {
          // Handled inside processOne
        })
        .finally(() => {
          if (next && next.id) {
            this.pendingOrActiveIds.delete(next.id);
          }
          this.activeCount -= 1;
          this.pump();
        });
    }
  }

  async processOne(item) {
    this.emit({
      id: item.id,
      status: 'analyzing',
      errorCode: null,
      errorMessage: null
    });

    try {
      const apiKey = getApiKey();
      if (!apiKey) {
        throw new PicSenseError(
          'MISSING_KEY',
          'لم يتم إعداد مفتاح Gemini API بعد. افتح الإعدادات لإضافة المفتاح المجاني.'
        );
      }

      const prepared = await prepareImageForGemini(item.filePath);
      const result = await analyzeImageWithGemini({
        apiKey,
        base64Data: prepared.base64Data,
        mimeType: prepared.mimeType,
        lang: this.getLang() === 'en' ? 'en' : 'ar'
      });

      const analyzedAt = new Date().toISOString();
      const completed = {
        id: item.id,
        filePath: item.filePath,
        fileName: prepared.fileName,
        fileSize: prepared.fileSize,
        originalWidth: prepared.originalWidth,
        originalHeight: prepared.originalHeight,
        sentWidth: prepared.sentWidth,
        sentHeight: prepared.sentHeight,
        decision: result.decision,
        reason: result.reason,
        quality: result.quality,
        category: result.category || 'other',
        model: result.model,
        fileHash: item.fileHash || null,
        dHash: item.dHash || null,
        avgRgb: item.avgRgb || null,
        analyzedAt,
        status: 'done',
        errorCode: null,
        errorMessage: null
      };

      upsertHistoryItems([
        {
          ...completed,
          thumbnailDataUrl: item.historyThumbDataUrl || item.thumbnailDataUrl || ''
        }
      ]);

      this.emit(completed);
    } catch (err) {
      const code = err instanceof PicSenseError ? err.code : 'UNKNOWN_ERROR';
      const message =
        err && err.message
          ? err.message
          : 'حدث خطأ غير متوقع أثناء تحليل الصورة. يمكنك إعادة المحاولة.';

      this.emit({
        id: item.id,
        status: 'error',
        errorCode: code,
        errorMessage: message
      });
    }
  }

  emit(payload) {
    if (typeof this.onUpdate === 'function') {
      try {
        this.onUpdate(payload);
      } catch {
        // Ignore if window was closed
      }
    }
  }
}

module.exports = {
  AnalysisQueue,
  MAX_CONCURRENCY
};
