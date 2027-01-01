// Bilingual (Levantine Arabic / English) messages for the main process.

const MESSAGES = {
  ar: {
    appTitle: 'PicSense — فرز ذكي للصور',
    pickFilesTitle: 'اختر صوراً للتحليل في PicSense',
    pickFilesBtn: 'إضافة للتحليل',
    pickFilesFilter: 'الصور المدعومة',
    pickFolderTitle: 'اختر مجلد صور للفحص في PicSense',
    pickFolderBtn: 'فحص المجلد',
    pickOrganizeTitle: 'اختر المجلد الوجهة لنقل/نسخ الصور',
    pickOrganizeBtn: 'اختيار المجلد',
    exportTitle: 'تصدير نتائج PicSense',
    exportJsonFilter: 'ملف JSON',
    exportCsvFilter: 'جدول CSV',
    unsupportedFormat: 'صيغة غير مدعومة (المدعوم: JPG وPNG وWEBP وAVIF وGIF وTIFF وBMP).',
    fileNotFound: 'تعذر العثور على ملف الصورة على الجهاز.',
    notAFile: 'المسار المحدد ليس ملف صورة صالح.',
    unreadableImage: 'تعذر قراءة ملف الصورة. قد يكون الملف تالفاً أو غير صالح.',
    invalidKeyInput: 'يرجى إدخال مفتاح Gemini API صالح قبل الحفظ.',
    keySaveFailed: 'تعذر حفظ المفتاح.',
    keyTestFailed: 'تعذر التحقق من مفتاح Gemini API.',
    keyEnterFirst: 'أدخل مفتاح Gemini API أولاً للاختبار.',
    keyTestOk: 'تم التحقق من المفتاح بنجاح — الاتصال بـ Gemini ({model}) جاهز.',
    missingKey:
      'لم يتم إعداد مفتاح Gemini API بعد. افتح الإعدادات لإضافة المفتاح المجاني ثم أعد المحاولة.',
    missingKeyShort: 'لم يتم إعداد مفتاح Gemini API بعد. افتح الإعدادات لإضافة المفتاح المجاني.',
    invalidKey: 'مفتاح Gemini API غير صالح أو مرفوض. تأكد من المفتاح في الإعدادات.',
    modelNotFound:
      'النموذج المطلوب غير متاح لهذا المفتاح (404){detail}. جرّب اختيار نموذج آخر من الإعدادات.',
    rateLimit: 'تم تجاوز الحد المجاني لطلبات Gemini (429). انتظر قليلاً ثم أعد المحاولة.',
    serverError: 'خادم Gemini يواجه ضغطاً مؤقتاً حالياً. حاول مجدداً بعد لحظات.',
    apiError: 'تعذر إتمام التحليل من Gemini (رمز {status}){detail}',
    networkError: 'تعذر الاتصال بخدمة Gemini. تحقق من اتصال الإنترنت أو الـVPN وحاول مجدداً.',
    unexpectedGemini: 'خطأ غير متوقع أثناء الاتصال بـ Gemini.',
    contentBlocked: 'تعذر تحليل هذه الصورة بسبب قيود المحتوى ({reason}).',
    emptyResponse: 'لم يُرجع Gemini أي نص لتحليله.',
    invalidJson: 'رد Gemini لم يكن بصيغة JSON صالحة. أعد المحاولة.',
    incompleteDecision: 'قرار التحليل من Gemini غير مكتمل (keep/review).',
    incompleteQuality: 'تقدير الجودة من Gemini غير مكتمل (high/medium/low).',
    incompleteReason: 'لم يتضمن رد Gemini سبب القرار.',
    noCandidate: 'لم يرد أي مرشح تحليل من Gemini.',
    cancelled: 'تم إلغاء تحليل هذه الصورة.',
    unknownAnalysisError: 'حدث خطأ غير متوقع أثناء تحليل الصورة. يمكنك إعادة المحاولة.',
    invalidItemId: 'معرّف الصورة غير صالح.',
    itemNotFound: 'تعذر العثور على الصورة لإعادة المحاولة.',
    noFailedItems: 'لا توجد صور متعذّرة لإعادة تحليلها.',
    invalidDeletePath: 'مسار الملف غير صالح أو غير مسموح به.',
    trashFailed: 'تعذر نقل الصورة إلى سلة المحذوفات.',
    fileMissingOnDisk: 'الملف لم يعد موجوداً في هذا المسار.',
    defaultPhotoName: 'صورة',
    queuePausedInvalidKey:
      'تم إيقاف التحليل مؤقتاً بسبب رفض مفتاح Gemini API. صحّح المفتاح من الإعدادات ثم اضغط «استئناف».',
    queuePausedRateLimit:
      'تم إيقاف التحليل مؤقتاً بسبب تكرر حد الطلبات (429). انتظر قليلاً ثم اضغط «استئناف».',
    organizeFailed: 'تعذر نقل/نسخ الملف.',
    alreadyAdded: 'هذه الصورة مضافة مسبقاً في مساحة الصور.',
  },
  en: {
    appTitle: 'PicSense — Smart Photo Triage',
    pickFilesTitle: 'Select photos to analyze in PicSense',
    pickFilesBtn: 'Add to PicSense',
    pickFilesFilter: 'Supported Images',
    pickFolderTitle: 'Select a photo folder to scan in PicSense',
    pickFolderBtn: 'Scan Folder',
    pickOrganizeTitle: 'Choose destination folder for photos',
    pickOrganizeBtn: 'Choose Folder',
    exportTitle: 'Export PicSense Results',
    exportJsonFilter: 'JSON File',
    exportCsvFilter: 'CSV Spreadsheet',
    unsupportedFormat: 'Unsupported format (supported: JPG, PNG, WEBP, AVIF, GIF, TIFF, BMP).',
    fileNotFound: 'Could not find the image file on disk.',
    notAFile: 'The selected path is not a valid image file.',
    unreadableImage: 'Could not read image file. It may be corrupted or invalid.',
    invalidKeyInput: 'Please enter a valid Gemini API key before saving.',
    keySaveFailed: 'Could not save the API key.',
    keyTestFailed: 'Could not verify the Gemini API key.',
    keyEnterFirst: 'Enter a Gemini API key first to test.',
    keyTestOk: 'API key verified — Gemini ({model}) is ready.',
    missingKey:
      'Gemini API key is not configured yet. Open Settings to add your free key, then retry.',
    missingKeyShort: 'Gemini API key is not configured yet. Open Settings to add your free key.',
    invalidKey: 'Gemini API key is invalid or rejected. Check your key in Settings.',
    modelNotFound:
      'Requested model is unavailable for this key (404){detail}. Try another model in Settings.',
    rateLimit: 'Gemini free-tier rate limit reached (429). Wait a moment and retry.',
    serverError: 'Gemini server is temporarily busy. Please try again shortly.',
    apiError: 'Gemini request failed (status {status}){detail}',
    networkError: 'Could not reach Gemini. Check your internet connection or VPN and retry.',
    unexpectedGemini: 'Unexpected error while contacting Gemini.',
    contentBlocked: 'Could not analyze this photo due to content restrictions ({reason}).',
    emptyResponse: 'Gemini returned an empty response.',
    invalidJson: 'Gemini response was not valid JSON. Please retry.',
    incompleteDecision: 'Gemini decision field is missing or invalid (keep/review).',
    incompleteQuality: 'Gemini quality field is missing or invalid (high/medium/low).',
    incompleteReason: 'Gemini response did not include a reason.',
    noCandidate: 'Gemini returned no analysis candidate.',
    cancelled: 'Analysis was cancelled for this photo.',
    unknownAnalysisError: 'Unexpected error while analyzing this photo. You can retry.',
    invalidItemId: 'Invalid photo ID.',
    itemNotFound: 'Could not find that photo to retry.',
    noFailedItems: 'There are no failed photos to retry.',
    invalidDeletePath: 'File path is invalid or not allowed.',
    trashFailed: 'Could not move file to the Recycle Bin.',
    fileMissingOnDisk: 'This file no longer exists at its path.',
    defaultPhotoName: 'Photo',
    queuePausedInvalidKey:
      'Analysis paused because your Gemini API key was rejected. Fix it in Settings, then click Resume.',
    queuePausedRateLimit:
      'Analysis paused after repeated rate limits (429). Wait a bit, then click Resume.',
    organizeFailed: 'Could not copy/move file.',
    alreadyAdded: 'This photo is already in the workspace.',
  },
};

function normalizeLang(lang) {
  return lang === 'en' ? 'en' : 'ar';
}

function msg(lang, key, vars = null) {
  const dict = MESSAGES[normalizeLang(lang)] || MESSAGES.ar;
  let text = dict[key] ?? MESSAGES.ar[key] ?? key;
  if (vars && typeof vars === 'object') {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
    }
  }
  return text;
}

module.exports = { MESSAGES, msg, normalizeLang };
