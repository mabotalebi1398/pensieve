# Pensiv (ذهن دوم)

A local-first desktop "second brain" for Windows and Linux: daily habits, journal, notes, mind maps,
planner, tasks, focus timer (Pomodoro), books & goals, finance tracking, a small CRM, a rich-text
documents manager, a music player — and an optional AI assistant powered by Google Gemini.

Built with React + TypeScript + Vite, wrapped in Electron. The interface is Persian (RTL).

## Privacy model

* Your data (habits, journals, notes, finance, settings) is stored **on your computer** only.
* The app talks to the internet only for features you use:
  * **AI assistant** — requests go to Google Gemini with **your own API key**
    (get one at <https://aistudio.google.com/app/apikey>).
  * **Google Drive backup** — optional, opt-in, uses your own OAuth client ID.
  * **Live rates** — only when you press the refresh button.
  * Remote media URLs (the demo playlist uses SoundHelix audio and Unsplash covers).
* The Gemini key is kept in the operating system's credential store (Windows Credential Manager /
  macOS Keychain / Linux Secret Service) — **not** in localStorage, backups or Drive files.

## Install

Download the installer for your system from the **Releases** page:

| System | File |
|---|---|
| Windows | `Pensiv Setup <version>.exe` |
| Debian / Ubuntu | `pensiv_<version>_amd64.deb` → `sudo apt install ./pensiv_<version>_amd64.deb` |
| Other Linux | `Pensiv-<version>.AppImage` → `chmod +x` and run |

The Windows installer is not code-signed, so SmartScreen may show "Unknown publisher"
(*More info → Run anyway*).

## Build the installers yourself

Requirements: **Node.js 22.12 or newer**.

```bash
# Linux (run as a normal user, not with sudo)
./build-linux-installer.sh        # -> dist-installer/*.deb and *.AppImage

# Windows
build-windows-installer.bat       # -> dist-installer\Pensiv Setup <version>.exe
```

Or use GitHub Actions: push a tag like `v1.0.0` and the workflow in `.github/workflows/build.yml`
builds the Windows and Linux installers and attaches them to a GitHub Release.

## Develop

```bash
npm install
npm run dev        # browser dev mode on http://localhost:3000 (no secure key storage)
npm run electron   # build + run the real desktop app (needed to test the AI key flow)
npm run lint       # type-check
```

## Architecture & security

```
Electron main (electron.cjs)  ── random per-launch token ──┐
   │  safeStorage (Gemini key)                              ▼
   │  native folder dialog                      Express server (server.ts, 127.0.0.1:3000)
   ▼                                                        ▲
Sandboxed window ── preload.cjs bridge ── fetch + token ────┘
```

* The local API listens on `127.0.0.1` only and requires a random token on every `/api/*` call;
  `Host`/`Origin` are validated (anti DNS-rebinding); the main process verifies with an HMAC that
  the program answering on port 3000 really is its own server before opening the window.
* Renderer: `contextIsolation`, `sandbox`, no Node integration, DevTools off, navigation/popups/
  `<webview>`/permissions locked down, IPC sender checked, strict Content-Security-Policy.
* Backup folders must be inside the user's home folder, or be approved through the native folder
  dialog (symlinks are resolved). The AI endpoints validate/clip input and are rate-limited.
* Stored document HTML is sanitized (DOMPurify) before it is rendered or printed.
* Server bundle and source maps are never served or packaged.

Found a vulnerability? Please open a private security advisory on GitHub instead of a public issue.

---

## راهنمای فارسی

**Pensiv (ذهن دوم)** یک برنامه‌ی دسکتاپ (ویندوز و لینوکس) برای مدیریت عادت‌ها، ژورنال، یادداشت، پلنر، تایمر تمرکز،
امور مالی و دستیار هوشمند (Gemini) است. داده‌های شما فقط روی کامپیوتر خودتان می‌ماند.

* **کلید Gemini** را در بخش تنظیمات وارد کنید؛ کلید در محل امن سیستم‌عامل ذخیره می‌شود و وارد بکاپ‌ها نمی‌شود.
* **نصب:** فایل مناسب را از بخش Releases دانلود کنید (`.exe` ویندوز، `.deb` دبیان/اوبونتو، `.AppImage` سایر توزیع‌ها).
* **ساخت نصب‌کننده:** Node.js نسخه‌ی ۲۲.۱۲ یا بالاتر لازم است. روی ویندوز `build-windows-installer.bat` و روی لینوکس
  `./build-linux-installer.sh` (بدون `sudo`) را اجرا کنید؛ خروجی در پوشه‌ی `dist-installer` ساخته می‌شود.
* **بک‌آپ در پوشه‌ی دلخواه:** برای پوشه‌هایی خارج از پوشه‌ی کاربری (مثلاً `D:\` یا پارتیشن مشترک) از دکمه‌ی
  «انتخاب دایرکتوری» استفاده کنید تا پوشه تأیید شود.
