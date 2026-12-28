# InkTube — YouTube Chapters & Handwritten Study Notes (0% AI · $0)

**InkTube** is a free, open-source, cross-platform desktop app (macOS & Windows) for studying long educational YouTube videos. Paste any YouTube link to automatically divide the video into chapters, revisit exact timestamps in one click, capture slides/whiteboards, and export a **handwritten-style notebook PDF** — completely locally with **zero AI fees and zero API keys**.

![InkTube Workspace](docs/screenshots/app-workspace.png)

---

## ✨ Features

* **Automatic Chaptering (0% AI):**
  * Automatically extracts **creator YouTube chapters** when available.
  * For videos without chapters, runs a local **TF-IDF Topic-Shift (TextTiling)** algorithm to split the transcript into logical sections with auto-extracted topic keywords.
  * Switch anytime to fixed **5 / 10 / 15-minute** chunks or rename any chapter inline.
* **Synced Study Player & Local Library:**
  * Saves every analyzed video to a local library so you can revisit long lectures anytime.
  * Click any **chapter** or **transcript line** to jump straight to that timestamp.
  * Instant full-video **transcript search**, ⭐ **highlight/star** key quotes, and add **personal chapter notes**.
* **Auto-Capture Video Slides & Diagrams:**
  * Captures representative whiteboard/slide frames across every chapter (or at any specific transcript timestamp) using fast-seek `ffmpeg` — without downloading the full video.
* **Handwritten Notebook PDF Export:**
  * Live preview with customizable **handwriting fonts** (*Caveat*, *Kalam*, *Patrick Hand*, *Indie Flower*), **paper styles** (*Ruled Notebook*, *Dot Grid*, *Graph*, *Warm Cream*), **ink colors**, and an **Ink Sketch filter** that blends captured slides into the notebook paper.
  * Exports a clean, searchable multi-page A4 PDF with Table of Contents, keywords, sticky notes, yellow-highlighted quotes, diagrams, and the cleaned transcript.

![Handwritten Study Notebook PDF](docs/screenshots/handwritten-notes.png)

---

## 📦 Download & Install (macOS, Windows & Chrome Extension)

Download the prebuilt binaries from the [**GitHub Releases**](https://github.com/aminul-dot/inktube/releases/latest) page:

| Platform | File | Notes |
| :--- | :--- | :--- |
| **Chrome / Brave / Edge Extension** | `InkTube-Chrome-Extension-v1.0.0.zip` | **Zero dependencies** — auto-detects your open YouTube tab, captures live `<video>` slides, and exports handwritten PDFs right inside the browser! |
| **macOS (Apple Silicon M1–M4)** | `InkTube-1.0.0-mac-arm64.dmg` | Standalone `.dmg` installer (includes bundled `yt-dlp`) |
| **Windows (64-bit)** | `InkTube-1.0.0-win-x64.exe` | Portable `.exe` — just double-click to run (includes bundled `yt-dlp.exe`) |

### Chrome Extension Install (Works on Mac, Windows, Linux & Chromebook)
1. Download & unzip **`InkTube-Chrome-Extension-v1.0.0.zip`** (or use the [`chrome-extension/`](chrome-extension/) folder from this repo).
2. Open Chrome and go to `chrome://extensions`.
3. Turn on **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the unzipped `chrome-extension` folder.
5. Open any YouTube lecture (`youtube.com/watch?v=...`), click the **InkTube** icon in your toolbar:
   * Chapters & transcript load **automatically** — no URL copy-pasting!
   * Click any chapter or transcript line to jump the live YouTube video.
   * Click **📷 Slide** whenever a diagram/whiteboard appears on screen.
   * Click **✍️ Handwritten PDF** → customize font/paper/ink → click **Save as Handwritten PDF** (`Ctrl+P` / `⌘+P` → Save as PDF).

### macOS First-Launch Instructions
1. Open `InkTube-1.0.0-mac-arm64.dmg` and drag **InkTube** into **Applications**.
2. Because this open-source build is not notarized with a paid Apple Developer certificate, on first launch **right-click `InkTube` → Open → Open**.
   * *(If macOS Sequoia+ still blocks it, run once in Terminal:)*
     ```bash
     xattr -cr /Applications/InkTube.app
     ```
3. *(Optional for "Capture Diagrams")* Install `ffmpeg`:
   ```bash
   brew install ffmpeg
   ```

### Windows First-Launch Instructions
1. Double-click `InkTube-1.0.0-win-x64.exe` — no installation wizard required.
2. If Windows SmartScreen appears (*"Windows protected your PC"*), click **More info → Run anyway**.
3. *(Optional for "Capture Diagrams")* Install `ffmpeg`:
   ```powershell
   winget install Gyan.FFmpeg
   ```

---

## 🛠️ Build from Source

### Prerequisites
* **Node.js 20+**
* **`yt-dlp`** (or download the standalone binary into `resources/bin/` for macOS / `resources/bin-win/` for Windows)
* **`ffmpeg`** (optional, for slide/diagram capture)

### Run Locally
```bash
git clone https://github.com/aminul-dot/inktube.git
cd inktube
npm install
npm start
```

### Build Cross-Platform Installers
```bash
# macOS Apple Silicon DMG
npm run dist:mac

# Windows 64-bit Portable EXE
npm run dist:win
```

Built installers will be placed in the `release/` folder.

---

## 🏗️ Architecture & How It Works

InkTube is built as a **100% local, zero-AI desktop application** using Electron's two-process architecture (React Renderer + Node.js Main Process) communicating over a secure `contextBridge` IPC layer.

```mermaid
flowchart TB
    subgraph UI["Renderer Process (React + TypeScript + Vite)"]
        A["YouTube URL Input & Study Library"]
        B["Embedded YouTube IFrame Player"]
        C["Chapters, Search & Personal Notes"]
        D["Handwritten Notebook Live Preview Modal"]
    end

    subgraph IPC["Secure Preload Bridge (contextBridge)"]
        P["window.inktube IPC API"]
    end

    subgraph Main["Electron Main Process (Node.js)"]
        E["youtube.ts\n(yt-dlp metadata + single-track VTT parser)"]
        F["chapterizer.ts\n(0% AI TextTiling + TF-IDF Keyword Extractor)"]
        G["youtube.ts\n(ffmpeg fast-seek slide/diagram capture)"]
        H["pdfGenerator.ts\n(Notebook HTML/CSS -> Offscreen Chromium printToPDF)"]
        I["storage.ts\n(Local JSON Library Persistence)"]
        J["Local HTTP Server + Referer Proxy\n(Fixes YouTube Embed Error 153)"]
    end

    A --> P
    C --> P
    D --> P
    P --> E
    E --> F
    F --> I
    P --> G
    G --> I
    P --> H
    J --> B
```

### Core Engineering Decisions

1. **Single-Request Metadata + Transcript Extraction ([`electron/youtube.ts`](electron/youtube.ts))**
   * Calls the bundled standalone `yt-dlp` binary with `--skip-download --dump-single-json` to fetch title, duration, thumbnail, creator chapters, and caption track URLs in one request.
   * Downloads **only the single best `.vtt` caption track** via HTTP `fetch` (avoiding YouTube `HTTP 429` rate limits caused by bulk multi-language subtitle downloads) and deduplicates YouTube's rolling auto-captions into clean timestamped segments.

2. **0%-AI Topic-Shift Chapterizer ([`electron/chapterizer.ts`](electron/chapterizer.ts))**
   * Uses creator chapters automatically when available.
   * When a video has no chapters, runs a pure TypeScript **TextTiling + TF-IDF Cosine Similarity** pipeline:
     1. Groups transcript segments into 45–60s blocks and strips stopwords.
     2. Builds TF-IDF vectors for sliding left/right windows at each boundary.
     3. Computes valley depth scores to detect natural topic shifts.
     4. Extracts the top TF-IDF keywords per chapter to auto-title each section.

3. **Fast-Seek Diagram & Slide Capture ([`electron/youtube.ts`](electron/youtube.ts))**
   * Resolves a direct 720p stream URL via `yt-dlp -g` without downloading the full video file.
   * Runs `ffmpeg -ss <timestamp> -i <stream_url> -frames:v 1` in parallel batches (concurrency = 4) to extract representative whiteboard/slide frames for each chapter in seconds — even for multi-hour lectures.

4. **Handwritten Notebook PDF Engine ([`electron/pdfGenerator.ts`](electron/pdfGenerator.ts))**
   * Groups raw transcript lines into readable paragraphs, attaches yellow-highlighted quotes, sticky notes, and captured diagrams (with an optional CSS **Ink Sketch** grayscale/contrast/multiply filter).
   * Writes the generated notebook to a temporary `.html` file (avoiding Chromium's 2 MB `data:` URL limit for large diagram-heavy lectures), loads it in a hidden `BrowserWindow`, waits for `document.fonts.ready`, and exports a searchable A4 PDF via `webContents.printToPDF()`.

5. **YouTube Embed Error 153 Fix ([`electron/main.ts`](electron/main.ts))**
   * Serves the production Vite bundle over a local `http://127.0.0.1` server and attaches a valid `Referer: https://www.youtube.com/` header via `session.defaultSession.webRequest.onBeforeSendHeaders`, ensuring embedded playback and timestamp jumping work reliably inside Electron.

### Project Structure

```text
yt-study-notes/
├── electron/
│   ├── main.ts            # Electron window, local HTTP server, Referer fix, IPC handlers
│   ├── preload.ts         # Secure contextBridge API exposed to React
│   ├── youtube.ts         # yt-dlp metadata/VTT fetcher & ffmpeg fast-seek frame capture
│   ├── chapterizer.ts     # 0%-AI TextTiling topic-shift chapterizer & TF-IDF keywords
│   ├── pdfGenerator.ts    # Handwritten notebook HTML/CSS template & printToPDF exporter
│   ├── storage.ts         # Local JSON study library persistence
│   └── types.ts           # Shared TypeScript interfaces
├── src/
│   ├── App.tsx            # Library sidebar, synced player, chapters & transcript UI
│   ├── components/
│   │   └── HandwrittenModal.tsx  # Live notebook preview & PDF customization modal
│   ├── styles.css         # Dark macOS/Windows desktop styling
│   └── types.ts           # Renderer types & time formatters
├── build/
│   └── icon.png           # App icon
└── docs/
    └── screenshots/       # README screenshots
```

---

## 🧰 Tech Stack
* **Electron + React + TypeScript + Vite**
* **0%-AI NLP Chapterizer:** Custom TF-IDF Cosine Similarity & TextTiling implementation ([`electron/chapterizer.ts`](electron/chapterizer.ts))
* **Transcript & Slide Extraction:** `yt-dlp` + `ffmpeg` ([`electron/youtube.ts`](electron/youtube.ts))
* **Handwritten PDF Engine:** Print-perfected HTML/CSS notebook templates + Electron `printToPDF` ([`electron/pdfGenerator.ts`](electron/pdfGenerator.ts))

---

## 📄 License
MIT License — see [LICENSE](LICENSE) for details.
