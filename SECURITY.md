# Security Policy · سياسة الأمان

## Reporting a Vulnerability · الإبلاغ عن ثغرة

Please do **not** open a public issue with sensitive details, API keys, or personal photos.
Report security concerns directly via email: **tareknahas@live.com**

## Security Architecture

- **No renderer network access**: `connect-src 'none'` CSP; all Gemini API and GitHub update requests run exclusively in `src/main`.
- **Sandboxed renderer**: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
- **Safe deletion only**: Files are moved to the OS Recycle Bin via `shell.trashItem` only after user confirmation.
- **IPC path validation**: File operations (`delete`, `reveal`, `preview`, `organize`) only allow supported image paths previously ingested or recorded in local history.
- **Key storage**: API keys are encrypted via Electron `safeStorage` (Windows DPAPI). On environments where OS secret storage is unavailable, the UI displays an explicit fallback warning.
- **No telemetry**: PicSense has no backend server and collects no usage data.
