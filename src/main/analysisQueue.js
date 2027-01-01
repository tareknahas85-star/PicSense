const { prepareImageForGemini } = require('./imageProcessor');
const { analyzeImageWithGemini, PicSenseError } = require('./geminiService');
const keyStore = require('./keyStore');
const historyStore = require('./historyStore');
const { msg } = require('./messages');

const DEFAULT_MAX_CONCURRENCY = 2;

class AnalysisQueue {
  constructor(
    onUpdate,
    {
      getLang = () => 'ar',
      getConcurrency = () => DEFAULT_MAX_CONCURRENCY,
      getPreferredModel = () => '',
      getApiKeyFn = keyStore.getApiKey,
      prepareImageFn = prepareImageForGemini,
      analyzeFn = analyzeImageWithGemini,
      upsertHistoryFn = historyStore.upsertHistoryItems,
      onStateChange = null,
    } = {}
  ) {
    // Backwards compatibility if a function is passed directly as 2nd argument
    if (typeof arguments[1] === 'function') {
      this.getLang = arguments[1];
      this.getConcurrency = () => DEFAULT_MAX_CONCURRENCY;
      this.getPreferredModel = () => '';
      this.getApiKeyFn = keyStore.getApiKey;
      this.prepareImageFn = prepareImageForGemini;
      this.analyzeFn = analyzeImageWithGemini;
      this.upsertHistoryFn = historyStore.upsertHistoryItems;
      this.onStateChange = null;
    } else {
      this.getLang = typeof getLang === 'function' ? getLang : () => 'ar';
      this.getConcurrency =
        typeof getConcurrency === 'function' ? getConcurrency : () => DEFAULT_MAX_CONCURRENCY;
      this.getPreferredModel =
        typeof getPreferredModel === 'function' ? getPreferredModel : () => '';
      this.getApiKeyFn = getApiKeyFn;
      this.prepareImageFn = prepareImageFn;
      this.analyzeFn = analyzeFn;
      this.upsertHistoryFn = upsertHistoryFn;
      this.onStateChange = typeof onStateChange === 'function' ? onStateChange : null;
    }

    this.onUpdate = onUpdate;
    this.queue = [];
    this.activeCount = 0;
    this.pendingOrActiveIds = new Set();
    this.activeControllers = new Map();
    this.cancelledIds = new Set();
    this.paused = false;
    this.pauseReason = null;
    this.consecutiveRateLimits = 0;
  }

  getState() {
    return {
      paused: this.paused,
      pauseReason: this.pauseReason,
      queuedCount: this.queue.length,
      activeCount: this.activeCount,
    };
  }

  emitState() {
    if (this.onStateChange) {
      try {
        this.onStateChange(this.getState());
      } catch {
        // ignore closed window
      }
    }
  }

  enqueue(items) {
    if (!Array.isArray(items) || items.length === 0) return 0;
    const lang = this.getLang() === 'en' ? 'en' : 'ar';

    const apiKey = this.getApiKeyFn();
    if (!apiKey) {
      for (const item of items) {
        if (!item || !item.id) continue;
        this.emit({
          id: item.id,
          status: 'error',
          errorCode: 'MISSING_KEY',
          errorMessage: msg(lang, 'missingKey'),
        });
      }
      return 0;
    }

    let addedCount = 0;
    for (const item of items) {
      if (!item || !item.id || !item.filePath) continue;
      if (this.pendingOrActiveIds.has(item.id)) continue;
      this.cancelledIds.delete(item.id);
      this.pendingOrActiveIds.add(item.id);
      this.queue.push(item);
      addedCount += 1;
      this.emit({
        id: item.id,
        status: 'queued',
        errorCode: null,
        errorMessage: null,
      });
    }

    if (addedCount > 0) {
      this.emitState();
      if (!this.paused) this.pump();
    }
    return addedCount;
  }

  retry(item) {
    if (!item || !item.id || !item.filePath) return 0;
    this.cancelledIds.delete(item.id);
    if (this.paused && (this.pauseReason === 'INVALID_KEY' || this.pauseReason === 'RATE_LIMIT')) {
      this.paused = false;
      this.pauseReason = null;
      this.consecutiveRateLimits = 0;
    }
    return this.enqueue([item]);
  }

  retryMany(items) {
    if (!Array.isArray(items) || items.length === 0) return 0;
    for (const item of items) {
      if (item?.id) this.cancelledIds.delete(item.id);
    }
    if (this.paused) {
      this.paused = false;
      this.pauseReason = null;
      this.consecutiveRateLimits = 0;
    }
    return this.enqueue(items);
  }

  pause(reason = 'USER') {
    this.paused = true;
    this.pauseReason = reason;
    this.emitState();
  }

  resume() {
    this.paused = false;
    this.pauseReason = null;
    this.consecutiveRateLimits = 0;
    this.emitState();
    this.pump();
  }

  cancelAll() {
    const lang = this.getLang() === 'en' ? 'en' : 'ar';
    const queuedItems = this.queue.slice();
    this.queue = [];
    for (const item of queuedItems) {
      this.pendingOrActiveIds.delete(item.id);
      this.cancelledIds.add(item.id);
      this.emit({
        id: item.id,
        status: 'local',
        errorCode: null,
        errorMessage: null,
      });
    }
    for (const [id, ctrl] of this.activeControllers.entries()) {
      this.cancelledIds.add(id);
      try {
        ctrl.abort();
      } catch {
        // ignore
      }
      this.emit({
        id,
        status: 'local',
        errorCode: 'CANCELLED',
        errorMessage: msg(lang, 'cancelled'),
      });
    }
    this.paused = false;
    this.pauseReason = null;
    this.consecutiveRateLimits = 0;
    this.emitState();
  }

  removeById(itemId) {
    if (!itemId) return;
    this.cancelledIds.add(itemId);
    this.pendingOrActiveIds.delete(itemId);
    this.queue = this.queue.filter(item => item.id !== itemId);
    const ctrl = this.activeControllers.get(itemId);
    if (ctrl) {
      try {
        ctrl.abort();
      } catch {
        // ignore
      }
    }
    this.emitState();
  }

  pump() {
    if (this.paused) return;
    const maxConc = Math.min(
      4,
      Math.max(1, Number(this.getConcurrency()) || DEFAULT_MAX_CONCURRENCY)
    );
    while (!this.paused && this.activeCount < maxConc && this.queue.length > 0) {
      const next = this.queue.shift();
      this.activeCount += 1;
      this.emitState();
      this.processOne(next)
        .catch(() => {
          // Handled inside processOne
        })
        .finally(() => {
          if (next && next.id) {
            this.activeControllers.delete(next.id);
            this.pendingOrActiveIds.delete(next.id);
          }
          this.activeCount -= 1;
          this.emitState();
          if (!this.paused) this.pump();
        });
    }
  }

  async processOne(item) {
    const lang = this.getLang() === 'en' ? 'en' : 'ar';
    if (this.cancelledIds.has(item.id)) return;

    const controller = new AbortController();
    this.activeControllers.set(item.id, controller);

    this.emit({
      id: item.id,
      status: 'analyzing',
      errorCode: null,
      errorMessage: null,
    });

    try {
      const apiKey = this.getApiKeyFn();
      if (!apiKey) {
        throw new PicSenseError('MISSING_KEY', msg(lang, 'missingKeyShort'));
      }

      const prepared = await this.prepareImageFn(item.filePath, { lang });
      if (this.cancelledIds.has(item.id) || controller.signal.aborted) return;

      const result = await this.analyzeFn({
        apiKey,
        base64Data: prepared.base64Data,
        mimeType: prepared.mimeType,
        lang,
        preferredModel: this.getPreferredModel(),
        signal: controller.signal,
      });

      // Prevent race condition where user deleted/cancelled this item while request was in flight
      if (this.cancelledIds.has(item.id) || controller.signal.aborted) return;

      this.consecutiveRateLimits = 0;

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
        errorMessage: null,
      };

      this.upsertHistoryFn([
        {
          ...completed,
          thumbnailDataUrl: item.historyThumbDataUrl || item.thumbnailDataUrl || '',
        },
      ]);

      this.emit(completed);
    } catch (err) {
      if (
        this.cancelledIds.has(item.id) ||
        controller.signal.aborted ||
        err?.code === 'CANCELLED'
      ) {
        return;
      }

      const code = err instanceof PicSenseError ? err.code : 'UNKNOWN_ERROR';
      const message = err && err.message ? err.message : msg(lang, 'unknownAnalysisError');

      this.emit({
        id: item.id,
        status: 'error',
        errorCode: code,
        errorMessage: message,
      });

      // Smart pause so invalid keys or exhausted quotas don't burn through the whole queue
      if (code === 'INVALID_KEY' || code === 'MISSING_KEY') {
        this.pause('INVALID_KEY');
      } else if (code === 'RATE_LIMIT') {
        this.consecutiveRateLimits += 1;
        if (this.consecutiveRateLimits >= 3) {
          this.pause('RATE_LIMIT');
        }
      }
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
  MAX_CONCURRENCY: DEFAULT_MAX_CONCURRENCY,
};
