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

## 📦 Download & Install (macOS & Windows)

Download the prebuilt binaries from the [**GitHub Releases**](https://github.com/aminul-dot/inktube/releases/latest) page:

| Platform | File | Notes |
| :--- | :--- | :--- |
| **macOS (Apple Silicon M1–M4)** | `InkTube-1.0.0-mac-arm64.dmg` | Standalone `.dmg` installer (includes bundled `yt-dlp`) |
| **Windows (64-bit)** | `InkTube-1.0.0-win-x64.exe` | Portable `.exe` — just double-click to run (includes bundled `yt-dlp.exe`) |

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

## 🧰 Tech Stack
* **Electron + React + TypeScript + Vite**
* **0%-AI NLP Chapterizer:** Custom TF-IDF Cosine Similarity & TextTiling implementation ([`electron/chapterizer.ts`](electron/chapterizer.ts))
* **Transcript & Slide Extraction:** `yt-dlp` + `ffmpeg` ([`electron/youtube.ts`](electron/youtube.ts))
* **Handwritten PDF Engine:** Print-perfected HTML/CSS notebook templates + Electron `printToPDF` ([`electron/pdfGenerator.ts`](electron/pdfGenerator.ts))

---

## 📄 License
MIT License — see [LICENSE](LICENSE) for details.
