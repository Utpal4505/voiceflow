<p align="center">
  <img src="./apps/desktop/src/assets/logo.png" alt="VoiceFlow Logo" width="128" height="128" />
</p>

<h1 align="center">VoiceFlow</h1>

<p align="center">
  <strong>The fastest 100% offline English voice typer for Windows. Zero cloud, zero subscriptions.</strong>
</p>

<p align="center">
  <a href="https://github.com/Utpal4505/voiceflow/releases/latest"><img src="https://img.shields.io/github/v/release/Utpal4505/voiceflow?color=514BFA&label=Release&style=flat-square" alt="Latest Release" /></a>
  <a href="https://apps.microsoft.com/detail/9PGG99RDFKM7"><img src="https://img.shields.io/badge/Microsoft%20Store-9PGG99RDFKM7-0078D6?style=flat-square&logo=windows" alt="Microsoft Store" /></a>
  <a href="https://github.com/Utpal4505/voiceflow/blob/main/LICENSE"><img src="https://img.shields.io/badge/License-MIT-emerald?style=flat-square" alt="MIT License" /></a>
  <a href="https://github.com/moonshine-ai/moonshine"><img src="https://img.shields.io/badge/Engines-Moonshine%20v2%20%2B%20whisper.cpp-orange?style=flat-square" alt="Engines: Moonshine v2 + whisper.cpp" /></a>
  <a href="https://tauri.app"><img src="https://img.shields.io/badge/Desktop-Tauri%20v2-24C8D8?style=flat-square&logo=tauri" alt="Tauri v2" /></a>
  <a href="https://turbo.build"><img src="https://img.shields.io/badge/Monorepo-Turborepo-EF4444?style=flat-square&logo=turborepo" alt="Turborepo" /></a>
  <a href="https://nestjs.com"><img src="https://img.shields.io/badge/Backend-NestJS%20WebSockets-E0234E?style=flat-square&logo=nestjs" alt="NestJS" /></a>
  <a href="https://react.dev"><img src="https://img.shields.io/badge/Frontend-React%2019-61DAFB?style=flat-square&logo=react" alt="React 19" /></a>
</p>

<p align="center">
  <a href="#-quick-download">Quick Download</a> •
  <a href="#-key-features">Key Features</a> •
  <a href="#-speech-engines">Engines</a> •
  <a href="#-system-architecture">Architecture</a> •
  <a href="#-comparison-voiceflow-vs-cloud-saas">Comparison</a> •
  <a href="#-developer-setup--monorepo-guide">Developer Setup</a> •
  <a href="#-privacy--telemetry">Privacy</a>
</p>

---

## 💡 Overview

**VoiceFlow** is a fast, system-wide English speech-to-text dictation app built natively for **Windows 10 and 11**. Press <kbd>Ctrl</kbd> + <kbd>Space</kbd> (or your own custom shortcut, or say *"Hey VoiceFlow"*) anywhere—inside **VS Code**, **Cursor**, **Slack**, **Notion**, **Chrome**, **Word**, or **Windows Terminal**—and watch words appear directly at your cursor.

Unlike cloud dictation SaaS tools that charge \$12–\$30/month and stream your microphone audio to remote servers, VoiceFlow runs **100% offline** on your machine. Powered by **Moonshine v2** real-time streaming and **whisper.cpp** high-accuracy local inference, **zero bytes of audio ever leave your computer**.

```
  [You Speak] 🎙️
       │
       ▼  (Custom Shortcut — default Ctrl + Space — or "Hey VoiceFlow")
 ┌──────────────────────────────────────────────────────────────────┐
 │  VoiceFlow Floating HUD (WS_EX_NOACTIVATE — Keeps Target Focus)  │
 └──────────────────────────────────────────────────────────────────┘
       │
       ▼  (Local WebSockets Audio Stream + RMS Silence Gate)
 ┌──────────────────────────────────────────────────────────────────┐
 │  Moonshine v2 Streaming (Default)  or  Whisper Small (English)   │
 └──────────────────────────────────────────────────────────────────┘
       │
       ├──► Smart Voice Action? ("Open VS Code", "Lock my screen"...) ──► Native OS Action
       │
       ▼  (Adaptive Silence Auto-Submit / Release PTT / Enter)
 ┌──────────────────────────────────────────────────────────────────┐
 │  Direct Keystroke Paste (or Clipboard Copy) into Active Window   │
 └──────────────────────────────────────────────────────────────────┘
```

---

## 🚀 Quick Download

Ready to run VoiceFlow on Windows 10 or 11 (64-bit)? Pick your preferred installation method:

| Package | Format | Platform | Description |
| :--- | :--- | :--- | :--- |
| **[VoiceFlow (Microsoft Store)](https://apps.microsoft.com/detail/9PGG99RDFKM7)** | Store (`9PGG99RDFKM7`) | Windows 10/11 | **Recommended.** Signed MSIX package with Store updates ([open in Store app](ms-windows-store://pdp/?productid=9PGG99RDFKM7)). |
| **[VoiceFlow Installer](https://github.com/Utpal4505/voiceflow/releases/latest/download/VoiceFlow-Setup.exe)** | `.exe` (NSIS) | Windows 10/11 | Direct GitHub installer with cryptographic auto-updater. |
| **[VoiceFlow Portable](https://github.com/Utpal4505/voiceflow/releases/latest/download/VoiceFlow_0.4.0_x64-setup.zip)** | `.zip` | Windows 10/11 | Compressed archive for manual installation. |

> [!NOTE]
> **Windows SmartScreen Note (GitHub `.exe` only)**: Installing from the **Microsoft Store** avoids SmartScreen prompts automatically. If you use the direct GitHub `.exe` installer, Windows Defender SmartScreen may show an _"Unrecognized app"_ prompt because this open-source build does not use a paid EV code-signing certificate—click **"More info"** &rarr; **"Run anyway"**.

---

## ✨ Key Features

### ⚡ Two Focused Offline English Engines

Switch cleanly between two curated local English engines inside **Settings → Speech & Engine**—no 12-row model store or quantization guesswork:
- **Moonshine v2 (Default — Streaming):** Ultra-fast word-by-word real-time dictation via bundled `moonshine-sidecar.exe` with minimal CPU usage (~165 MB, downloaded automatically on first launch).
- **Whisper Small English (High Accuracy):** Optional `small.en-q5_1` (~185 MB) local model via `whisper-cli.exe` for noisy rooms, technical prose, or heavier accents (with automatic fallback to legacy Whisper weights already on disk).

### 🎯 Customizable Global Hotkey & Hardware Push-to-Talk

Engineered with a Win32 low-level keyboard hook (`WH_KEYBOARD_LL`) running at high priority:
- **Custom Shortcut Recorder:** Keep the default <kbd>Ctrl</kbd> + <kbd>Space</kbd> or record your own key combination in **Settings → System & Shortcut** (syncs live across the hook, overlay, Voice Studio, and system tray).
- **Quick Tap (`< 350 ms`):** Toggles continuous hands-free dictation on/off.
- **Hold & Release:** Push-to-talk dictation—speak while holding your shortcut, release to commit immediately.

### 🗣️ 100% Offline Hands-Free Wake Word (`"Hey VoiceFlow"` / `"Hey Flow"`)

Summon VoiceFlow completely hands-free:
- **Zero Heavy Weights:** Native Rust MFCC acoustic extraction + cosine Dynamic Time Warping (DTW) ensemble matching.
- **Adaptive VAD Silence Gating:** Tracks room noise floors to keep idle background CPU near zero.
- **One-Breath Pre-Roll Ring Buffer:** Preserves trailing 300 ms audio right after `"Hey VoiceFlow"` so fast continuous commands are never clipped.
- **3-Step Voice Calibration & Lock-Screen Power Saver:** Tunes matching to your voice and automatically pauses detection while Windows is locked.

### 🚀 Smart Voice Actions (Zero-Latency OS Commands)

VoiceFlow intercepts recognized voice actions *before* pasting text into your active window:
- **Instant App Launcher:** Say *"Open VS Code"*, *"Open Spotify"*, *"Open Notepad"*, *"Open Terminal"*, or *"Open Calculator"* (falls back gracefully to web search if not installed locally).
- **Dynamic Domain Resolver:** Say *"Open github dot com"*, *"Open youtube"*, or *"Open chatgpt"*.
- **Web Search Intents:** Say *"Search YouTube for lo-fi beats"* or *"Search Google for rust tauri shortcuts"*.
- **Lock Screen Command:** Say *"Lock my screen"*, *"Hey, lock the screen"*, or *"Lock PC"* to cleanly dismiss the overlay and immediately lock Windows natively via `LockWorkStation`.

### ⏱️ Adaptive Silence Auto-Submit & Non-Activating HUD (`WS_EX_NOACTIVATE`)

- **Keeps Window Focus:** The translucent floating capsule uses Win32 `WS_EX_NOACTIVATE` so your editor, terminal, or chat input never loses focus.
- **Smart Pause Detection:** Configurable silence auto-submit delay (`1.0s–3.5s` for dictation with countdown indicator; `750 ms` fast-track for voice actions).
- **Auto-Paste or Copy-Only:** Inserts text cleanly into your active cursor via simulated paste, or switches to clipboard copy-only mode in **Settings → Speech & Engine**.

### 🖥️ Clean 3-Tab Desktop Workspace

- **Voice Studio:** Live dictation scratchpad, active microphone selector + real-time VU meter, and quick-jump cards for your engine and global shortcut.
- **History:** Day-grouped dictation timeline (`Today`, `Yesterday`, dates) with keyword search, expand/collapse for long transcripts, one-click copy, and `.txt` export.
- **Settings:** Focused 5-section split-rail workspace (`Speech & Engine`, `Audio & Mic`, `Wake Word`, `System & Shortcut`, `Hardware & Updates`).

### 🔐 Self-Contained Runtime & Signed Auto-Updater

- **Zero External Prerequisites:** Bundles portable `node.exe`, `whisper-cli.exe`, `moonshine-sidecar.exe`, `onnxruntime.dll`, and GGML CPU/CUDA libraries—no Python, CUDA Toolkit, or Node setup required for end users.
- **Minisign Auto-Updater:** Signed in-app updates fetched directly from `Utpal4505/voiceflow` GitHub Releases.

---

## 📊 Speech Engines

VoiceFlow keeps the base installer lightweight (~35 MB) and downloads local speech weights on demand to `%APPDATA%\VoiceFlow\models`:

| Engine | Model ID | Download Size | Inference Mode | Best For |
| :--- | :--- | :--- | :--- | :--- |
| **Moonshine v2 (Default)** | `moonshine-small-streaming` | ~165 MB | Real-time streaming (ONNX) | Everyday speed, live word preview, lowest CPU load |
| **Whisper Small (English)** | `small.en-q5_1` | ~185 MB | Batch CPU / CUDA (`whisper.cpp`) | Heavy accents, noisy rooms, maximum phrasing accuracy |

---

## 🏗️ System Architecture

```
voiceflow/
├── apps/
│   ├── desktop/                       # Native Tauri v2 Desktop App (Rust + React 19 + Vite)
│   │   ├── src/
│   │   │   ├── components/            # AudioStudio, HistoryView, SettingsView, Overlay UI
│   │   │   ├── hooks/                 # useAudio, useWebSocket (Socket.IO client)
│   │   │   ├── windows/               # MainWindow.tsx, OverlayWindow.tsx
│   │   │   └── stores/                # Zustand stores (historyStore, settingsStore)
│   │   └── src-tauri/src/
│   │       ├── keyboard_hook.rs       # Win32 WH_KEYBOARD_LL hook + Push-to-Talk
│   │       ├── shortcut_config.rs     # Cross-platform shortcut validation & persistence
│   │       ├── insertion.rs           # Simulated paste & foreground window restoration
│   │       ├── voice_actions/         # Smart Voice Action parser, intents & OS executor
│   │       ├── wake_word/             # Offline MFCC + DTW + VAD wake-word listener
│   │       ├── autostart.rs           # Windows Registry startup integration
│   │       ├── server_manager.rs      # Embedded NestJS API process lifecycle
│   │       ├── tray.rs                # System Tray menu & live shortcut label
│   │       └── lib.rs                 # Tauri commands & window management
│   │
│   ├── api/                           # Local NestJS WebSocket Inference Daemon
│   │   └── src/
│   │       ├── audio/                 # Socket.IO AudioGateway & two-engine routing
│   │       ├── transcription/         # MoonshineSidecarAdapter, WhisperCliAdapter, HardwareService
│   │       ├── models/                # Multi-file Moonshine & Whisper downloader/manager
│   │       └── session/               # Session lifecycle & chunk management
│   │
│   └── web/                           # Next.js 16 Landing Site & Interactive Demo
│
├── packages/
│   └── contracts/                     # Shared TypeScript & Zod schemas
│
├── bin/                               # Runtime binaries (whisper-cli, moonshine-sidecar, onnxruntime, ggml DLLs)
├── release/                           # Staged installers, latest.json & MSIX packages
└── scripts/                           # release.mjs & build-msix.ps1 automation
```

### End-to-End Dictation & Voice Action Pipeline

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant TargetApp as Foreground App<br/>(VS Code / Chrome)
    participant Rust as Tauri Rust Core<br/>(keyboard_hook / wake_word)
    participant Overlay as React Overlay HUD<br/>(Audio Streamer)
    participant API as NestJS Daemon<br/>(AudioGateway)
    participant Engine as Moonshine v2 / Whisper

    User->>Rust: Custom Hotkey or "Hey VoiceFlow"
    Rust->>Rust: Capture foreground HWND & pre-roll audio
    Rust->>Overlay: Show HUD (WS_EX_NOACTIVATE — keeps target focus)
    Overlay->>API: Socket.IO session_start + 16kHz PCM audio_chunk
    API->>Engine: Stream partials (Moonshine) or chunked audio (Whisper)
    Engine-->>Overlay: Live partial_transcript preview

    User->>Overlay: Adaptive silence / PTT release / Enter
    API-->>Overlay: final_transcript + RTF metrics
    Overlay->>Rust: parse_voice_action(text)
    alt Smart Voice Action (App / URL / Search / Lock Screen)
        Rust->>Rust: execute_voice_action (launch or LockWorkStation)
        Rust->>Overlay: Hide HUD without typing
    else Standard English Dictation
        Overlay->>Rust: invoke("insert_text", text)
        Rust->>TargetApp: Restore HWND & paste into active cursor
        Rust->>Overlay: Hide HUD
    end
```

---

## ⚖️ Comparison: VoiceFlow vs. Cloud SaaS

| Feature                 |                     VoiceFlow                      | Cloud Dictation (Wispr Flow / Otter / Dragon) |
| :---------------------- | :------------------------------------------------: | :-------------------------------------------: |
| **Pricing**             |         **100% Free & Open Source (MIT)**          |       \$12 – \$30 / month subscription        |
| **Audio Privacy**       |        **100% Local (Never leaves device)**        |       Streamed to remote cloud servers        |
| **Works Offline**       |          **Yes (Works in Airplane Mode)**          |           No (Fails without Wi-Fi)            |
| **Global Hotkey**       | **Customizable shortcut anywhere on Windows**      |   Often limited to proprietary wrappers       |
| **Target App Focus**    |         **Preserved (`WS_EX_NOACTIVATE`)**         |       Often steals active window focus        |
| **Voice Actions**       | **Built-in offline app, web & Lock Screen commands** |   Cloud round-trips or unsupported            |
| **Engine Transparency** |    **Auditable Moonshine v2 + whisper.cpp C++**    |       Proprietary black-box cloud APIs        |

---

## ⌨️ Default Shortcuts & Controls

| Shortcut / Trigger                 | Scope                | Description                                                                        |
| :--------------------------------- | :------------------- | :--------------------------------------------------------------------------------- |
| <kbd>Ctrl</kbd> + <kbd>Space</kbd> | **Global (Windows)** | Default hotkey (customizable in Settings). Tap to toggle, or hold for push-to-talk. |
| `"Hey VoiceFlow"` / `"Hey Flow"`   | **Hands-Free**       | Wake VoiceFlow offline from across the room when Wake Word is enabled.             |
| <kbd>Enter</kbd>                   | **Overlay Active**   | Immediately finalize speech and paste or execute action.                           |
| <kbd>Escape</kbd>                  | **Overlay Active**   | Cancel dictation, discard audio buffer, and hide overlay.                          |
| **Close (`X`) on Window**          | **Main App**         | Minimizes cleanly to the Windows System Tray.                                      |

---

## 💻 Developer Setup & Monorepo Guide

### 🛠️ Prerequisites

- **Operating System**: Windows 10/11 x64
- **Node.js**: `v20.0.0` or higher ([nodejs.org](https://nodejs.org))
- **Package Manager**: `pnpm` v9 (`npm install -g pnpm`)
- **Rust Toolchain**: Stable MSVC toolchain (`rustup default stable-x86_64-pc-windows-msvc`)
- **Visual Studio Build Tools**: C++ build tools and Windows 10/11 SDK (including `makeappx.exe` if building MSIX)

### 1. Clone & Install Dependencies

```powershell
git clone https://github.com/Utpal4505/voiceflow.git
cd voiceflow
pnpm install
```

### 2. Run in Development Mode

```powershell
pnpm dev        # Run Desktop + API + Web concurrently
pnpm start      # Build API and launch Tauri desktop app (recommended)
pnpm desktop    # Vite desktop dev server
pnpm api        # NestJS API server in watch mode
pnpm web        # Next.js landing site on http://localhost:3000
```

### 3. Build, Test & Package

```powershell
# Build packages & run backend/Rust tests
pnpm build
pnpm --filter @voiceflow/api test
cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml

# Package signed NSIS installer, portable .zip, and latest.json into release/
pnpm release

# Package Microsoft Store .msix into release/
powershell -ExecutionPolicy Bypass -File scripts/build-msix.ps1
```

---

## 🔒 Privacy & Telemetry Guarantee

- **Audio Processing:** Strictly local in RAM—**never recorded to disk or transmitted over any network**.
- **Dictation History:** Stored locally on your device (`localStorage`) with one-click copy, `.txt` export, and instant clear in **History**.
- **Optional Anonymous Metrics:** PostHog tracks only anonymized latency/RTF, active engine, hardware tier, and errors (never dictated text, audio, or screenshots). Toggle it off anytime in **Settings → System & Shortcut**.

---

## 🗺️ Roadmap

- [x] Customizable global Windows hotkey (`Ctrl + Space` default) with Push-to-Talk + tap-to-toggle
- [x] Non-activating floating HUD (`WS_EX_NOACTIVATE`) & Win32 cursor insertion
- [x] Two focused offline English engines: Moonshine v2 Streaming + Whisper Small (`small.en-q5_1`)
- [x] Offline hands-free Wake Word (`"Hey VoiceFlow"` / `"Hey Flow"`) with 3-step voice calibration
- [x] Smart Voice Actions (app launcher, domain open, web search, and native **Lock Screen**)
- [x] Day-grouped History, `.txt` export, Windows Registry autostart & System Tray integration
- [x] Cryptographic Minisign auto-updater & Microsoft Store MSIX packaging
- [ ] Clipboard preservation on auto-paste & context-aware punctuation

---

## 🤝 Contributing

Contributions, feature requests, and bug reports are welcome!

1. **Fork the Project**
2. **Create your Feature Branch** (`git checkout -b feature/AmazingFeature`)
3. **Commit your Changes** (`git commit -m 'feat: add amazing feature'`)
4. **Push to the Branch** (`git push origin feature/AmazingFeature`)
5. **Open a Pull Request**

Please ensure `cargo test` and workspace builds pass before opening a PR.

---

## 📄 License

Distributed under the **MIT License**. See [`LICENSE`](./LICENSE) for more information.

---

<p align="center">
  Crafted with care by <a href="https://github.com/Utpal4505">Utpal4505</a> and open-source contributors.
</p>
