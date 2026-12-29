<!-- TANA-LAB-BRAND-V2-START -->
<p align="center">
  <img src="https://raw.githubusercontent.com/tareknahas85-star/tareknahas85-star/main/assets/banners/picsense.png" alt="PicSense — TaNa Lab" width="100%">
</p>

<p align="center">
  <a href="https://github.com/tareknahas85-star"><img src="https://img.shields.io/badge/TaNa_Lab-Open_Source-0B192C?style=for-the-badge&logo=github&logoColor=00B4D8" alt="TaNa Lab"></a>
  <a href="https://www.youtube.com/playlist?list=PLJ5bt89YPtHk"><img src="https://img.shields.io/badge/YouTube-Playlist-F15A24?style=for-the-badge&logo=youtube&logoColor=white" alt="YouTube Playlist"></a>
  <a href="https://github.com/tareknahas85-star/PicSense/releases/latest"><img src="https://img.shields.io/badge/Download-Latest_Release-00B4D8?style=for-the-badge&logo=github&logoColor=white" alt="Latest Release"></a>
</p>
<!-- TANA-LAB-BRAND-V2-END -->

<div align="center">

# PicSense

**فرز ذكي لصورك على كمبيوترك، والقرار دايماً إلك.**

*Smart photo triage for Windows — you always make the final call.*

[![CI](https://github.com/tareknahas85-star/PicSense/actions/workflows/ci.yml/badge.svg)](https://github.com/tareknahas85-star/PicSense/actions)
[![License: MIT](https://img.shields.io/badge/license-MIT-D84A32.svg)](LICENSE)
[![Release](https://img.shields.io/github/v/release/tareknahas85-star/PicSense?color=D84A32)](https://github.com/tareknahas85-star/PicSense/releases/latest)

![PicSense](docs/screenshot-gallery-ar.png)

</div>

---

## ⚡ التحميل · Download

| الملف · File | لمين · Best for |
|---|---|
| [⬇️ `PicSense-2.0.1-x64.exe`](https://github.com/tareknahas85-star/PicSense/releases/download/v2.0.1/PicSense-2.0.1-x64.exe) | تثبيت عادي · Normal install |
| [⬇️ `PicSense-2.0.1-portable.exe`](https://github.com/tareknahas85-star/PicSense/releases/download/v2.0.1/PicSense-2.0.1-portable.exe) | بيشتغل بلا تثبيت · Runs without installing |

ويندوز بس، وبدو مفتاح Gemini مجاني. كل النسخ وملف `SHA256SUMS.txt` بـ[صفحة الإصدارات](https://github.com/tareknahas85-star/PicSense/releases/latest).

*Windows only, and it needs a free Gemini key. All versions and `SHA256SUMS.txt` are on the [releases page](https://github.com/tareknahas85-star/PicSense/releases/latest).*

---

## 🇸🇾 بالعربي

**PicSense** برنامج ويندوز بيساعدك ترتب مكتبة صورك: بيحلل كل صورة عن طريق Gemini، بيقلك شو الأحسن تحتفظ فيه وشو يستاهل المراجعة، وبيصنفها (طبيعة، أشخاص، حيوانات، سكرين شوت، مستندات...). وبيكشف الصور المكررة والمتشابهة على جهازك بدون ما يبعتها لأي مكان.

### شو بيعمل؟

- **تحليل وتصنيف**: كل صورة بتاخد قرار «للاحتفاظ» أو «للمراجعة» مع سبب وتقييم جودة.
- **كشف المكرر محلياً**: نسخ مطابقة وصور متشابهة بصرياً، وبيقترح أحسن نسخة. بيشتغل كلو على جهازك.
- **حذف آمن**: الحذف بينقل الملف لسلة المحذوفات بعد تأكيدك، وفيك ترجعو. ما في حذف تلقائي أبداً.
- **عربي وإنجليزي** مع وضع نهاري وليلي.
- **سجل محلي** للتحليلات السابقة، وفحص تحديثات من داخل البرنامج.

### التنزيل والتثبيت

1. نزّل آخر نسخة من [صفحة الإصدارات](https://github.com/tareknahas85-star/PicSense/releases/latest):
   - `PicSense-<النسخة>-x64.exe` للتثبيت العادي.
   - `PicSense-<النسخة>-portable.exe` نسخة بتشتغل بدون تثبيت.
2. شغّله. ويندوز ممكن يعرض تحذير SmartScreen لأنو البرنامج مو موقّع رقمياً، اضغط «More info» ثم «Run anyway».
3. تأكد من الملف (اختياري): قارن `SHA256SUMS.txt` مع الناتج من `Get-FileHash <الملف>` بـPowerShell.

### إعداد مفتاح Gemini

البرنامج بيحتاج مفتاح Gemini API مجاني:

1. افتح [Google AI Studio](https://aistudio.google.com/apikey) واعمل مفتاح.
2. بالبرنامج: **الإعدادات ← مفتاح Gemini API**، الصق المفتاح واضغط «حفظ المفتاح» ثم «اختبار المفتاح».

المفتاح بينحفظ مشفّر على جهازك عن طريق Windows DPAPI، وما بينكتب بأي ملف. الباقة المجانية إلها حد على عدد الطلبات، فإذا ظهر خطأ 429 البرنامج بيعيد المحاولة تلقائياً، وفيك تضغط «إعادة المتعذّر» لتكمل.

### الخصوصية

- الصور بتتصغّر (أطول ضلع 1024px) وبتنبعت لـGemini **للتحليل بس**. كشف المكرر ما بيبعت شي.
- ما في خادم خاص فينا ولا جمع بيانات. مفتاحك وسجلك بيضلوا على جهازك.
- واجهة البرنامج ما إلها وصول للإنترنت أبداً. كل الطلبات بتمرق من العملية الرئيسية.

---

## 🇬🇧 In English

**PicSense** is a Windows desktop app that helps you tame a messy photo library. It analyzes each photo with Gemini, tells you what is worth keeping and what needs a second look, categorizes it, and finds exact and visually similar duplicates **locally** on your machine.

### Features

- **AI triage**: every photo gets a keep/review decision, a reason, a quality estimate and a category.
- **Local duplicate detection**: SHA-256 for exact copies plus a perceptual hash for near-duplicates; suggests the best copy. Nothing leaves your PC.
- **Safe deletion**: files only move to the Recycle Bin, after you confirm. Nothing is ever deleted automatically.
- **Arabic and English** UI, light and dark themes, local history, in-app update check.

### Install

Download the installer (`-x64.exe`) or the no-install build (`-portable.exe`) from [Releases](https://github.com/tareknahas85-star/PicSense/releases/latest). The binaries are not code-signed, so Windows SmartScreen may warn you. Verify downloads against `SHA256SUMS.txt` with `Get-FileHash`.

### Gemini API key

Create a free key in [Google AI Studio](https://aistudio.google.com/apikey), then paste it under **Settings → Gemini API Key** and press Save, then Test. The key is encrypted with Electron `safeStorage` (Windows DPAPI). The free tier is rate limited; PicSense retries `429` and `5xx` responses with backoff, and **Retry Failed** re-queues anything that still failed.

### Privacy

Photos are downscaled in memory (longest side 1024 px) and sent to Gemini for analysis only. Duplicate detection is fully local. The renderer runs with a `connect-src 'none'` CSP, so all network access lives in the main process. There is no telemetry.

---

## Development · للمطورين

```bash
npm install
npm start           # run
npm test            # unit tests (node:test)
npm run test:smoke  # E2E with Playwright + a fake Gemini server (no real key needed)
npm run build:win   # NSIS installer + portable via electron-builder
```

Stack: Electron, sharp, Gemini API. See [CONTRIBUTING.md](CONTRIBUTING.md) for the ground rules, and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## License · الرخصة

MIT © 2026 Tarek Nahas
