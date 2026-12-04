# Contributing to PicSense · المساهمة بـ PicSense

Thanks for helping. Small, focused changes are the easiest to review.
شكراً لمساهمتك. التغييرات الصغيرة والواضحة هي الأسهل للمراجعة.

## Setup · التجهيز

```bash
git clone https://github.com/tareknahas85-star/PicSense.git
cd PicSense
npm install
npm start          # run the app · شغّل التطبيق
npm test           # unit tests · اختبارات الوحدة
npm run test:smoke # end-to-end test with a fake Gemini server · اختبار شامل بدون مفتاح حقيقي
```

Node 20+ and Windows are recommended. The smoke test never calls the real Gemini API, so you do not need a key to contribute.

## Ground rules · قواعد أساسية

- **Never delete files directly.** Deletion goes through `shell.trashItem` (Recycle Bin) only.
- **The renderer has no network.** The CSP is `connect-src 'none'`; all network calls live in `src/main`.
- **Never log or commit API keys.** Keys are stored with Electron `safeStorage`.
- **Arabic text is Levantine (شامي)**, and every UI string needs an Arabic and an English entry in `src/renderer/i18n.js`.
- Keep PRs about one thing, and run `npm test` and `npm run test:smoke` before opening one.

## Reporting bugs · البلاغات

Open an issue and use the template. Please do not paste keys or personal photos.
