import { BrowserWindow } from 'electron';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { formatTranscriptParagraphs } from './chapterizer';
import { PdfExportOptions, VideoProject } from './types';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export function buildHandwrittenHtml(
  project: VideoProject,
  options: PdfExportOptions
): string {
  const inkColors = {
    blue: { primary: '#1b3a6b', accent: '#0f52ba', muted: '#4f6d9a' },
    black: { primary: '#1f2328', accent: '#333b45', muted: '#59636e' },
    indigo: { primary: '#2b1e5a', accent: '#4c35a0', muted: '#6b5b95' },
  }[options.ink];

  const paperCss = {
    ruled: `
      background-color: #fdfbf7;
      background-image:
        linear-gradient(90deg, transparent 58px, rgba(229, 98, 98, 0.45) 58px, rgba(229, 98, 98, 0.45) 60px, transparent 60px),
        repeating-linear-gradient(180deg, transparent 0px, transparent 31px, rgba(114, 159, 207, 0.28) 31px, rgba(114, 159, 207, 0.28) 32px);
      background-size: 100% 100%, 100% 32px;
      padding-left: 78px;
    `,
    'dot-grid': `
      background-color: #fcfaf5;
      background-image: radial-gradient(rgba(120, 130, 145, 0.35) 1.2px, transparent 1.2px);
      background-size: 22px 22px;
      padding-left: 48px;
    `,
    graph: `
      background-color: #faf9f5;
      background-image:
        linear-gradient(to right, rgba(130, 170, 210, 0.2) 1px, transparent 1px),
        linear-gradient(to bottom, rgba(130, 170, 210, 0.2) 1px, transparent 1px);
      background-size: 22px 22px;
      padding-left: 48px;
    `,
    cream: `
      background-color: #f9f4e8;
      padding-left: 48px;
    `,
  }[options.paper];

  const fontSize =
    options.font === 'Caveat'
      ? '23px'
      : options.font === 'Indie Flower'
      ? '19px'
      : '20px';

  const imgFilterCss =
    options.imageStyle === 'sketch'
      ? 'filter: grayscale(100%) contrast(150%) brightness(106%); mix-blend-mode: multiply;'
      : '';

  const tocHtml = options.includeToc
    ? `
      <section class="toc-box">
        <div class="section-label">Table of Contents</div>
        <ol class="toc-list">
          ${project.chapters
            .map(
              (ch, i) => `
              <li>
                <span class="toc-num">${i + 1}.</span>
                <span class="toc-title">${escapeHtml(ch.title)}</span>
                <span class="toc-dots"></span>
                <span class="toc-time">${fmtTime(ch.start)} – ${fmtTime(ch.end)}</span>
              </li>`
            )
            .join('')}
        </ol>
      </section>
    `
    : '';

  const chaptersHtml = project.chapters
    .map((ch, idx) => {
      const chSegs = project.transcript.filter(
        (s) => s.start >= ch.start && s.start < ch.end
      );
      const highlighted = chSegs.filter((s) => s.highlighted);
      const paragraphs = formatTranscriptParagraphs(chSegs);
      const chFrames = project.frames.filter((f) => f.chapterId === ch.id);

      const keywordsHtml =
        options.includeKeywords && ch.keywords.length > 0
          ? `<div class="keywords">${ch.keywords
              .map((k) => `<span class="kw-pill">#${escapeHtml(k)}</span>`)
              .join('')}</div>`
          : '';

      const personalNoteHtml =
        options.includePersonalNotes && ch.notes.trim()
          ? `
            <div class="sticky-note">
              <div class="sticky-title">My Study Note:</div>
              <p>${escapeHtml(ch.notes).replace(/\n/g, '<br/>')}</p>
            </div>
          `
          : '';

      const highlightsHtml =
        highlighted.length > 0
          ? `
            <div class="highlights-box">
              <div class="sub-heading">★ Key Highlighted Moments</div>
              ${highlighted
                .map(
                  (h) =>
                    `<p class="hl-line"><span class="ts-tag">[${fmtTime(h.start)}]</span> <mark>${escapeHtml(
                      h.text
                    )}</mark></p>`
                )
                .join('')}
            </div>
          `
          : '';

      const framesHtml =
        options.includeDiagrams && chFrames.length > 0
          ? `
            <div class="frames-grid">
              ${chFrames
                .map(
                  (f) => `
                  <figure class="diagram-card ${
                    options.imageStyle === 'polaroid' ? 'polaroid' : ''
                  }">
                    <div class="tape"></div>
                    <img src="${f.dataUrl}" style="${imgFilterCss}" />
                    <figcaption>Diagram / Slide @ ${fmtTime(f.timestamp)}${
                      f.caption ? ` — ${escapeHtml(f.caption)}` : ''
                    }</figcaption>
                  </figure>`
                )
                .join('')}
            </div>
          `
          : '';

      const transcriptHtml =
        options.includeTranscript && paragraphs.length > 0
          ? `
            <div class="transcript-body">
              ${paragraphs
                .map(
                  (p) =>
                    `<p class="para"><span class="ts-tag">[${fmtTime(
                      p.start
                    )}]</span> ${escapeHtml(p.text)}</p>`
                )
                .join('')}
            </div>
          `
          : '';

      return `
        <article class="chapter">
          <div class="chapter-header">
            <span class="chapter-badge">Chapter ${idx + 1}</span>
            <span class="chapter-time">${fmtTime(ch.start)} – ${fmtTime(ch.end)}</span>
          </div>
          <h2 class="chapter-title">${escapeHtml(ch.title)}</h2>
          ${keywordsHtml}
          ${personalNoteHtml}
          ${highlightsHtml}
          ${framesHtml}
          ${transcriptHtml}
        </article>
      `;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(project.title)} — Handwritten Study Notes</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Caveat:wght@400;600;700&family=Indie+Flower&family=Kalam:wght@300;400;700&family=Patrick+Hand&display=swap" rel="stylesheet" />
  <style>
    @page {
      size: A4;
      margin: 12mm;
    }
    * {
      box-sizing: border-box;
    }
    html, body {
      margin: 0;
      padding: 0;
      font-family: '${options.font}', cursive, sans-serif;
      font-size: ${fontSize};
      line-height: 1.5;
      color: ${inkColors.primary};
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .notebook-page {
      min-height: 100vh;
      padding-top: 28px;
      padding-right: 40px;
      padding-bottom: 48px;
      ${paperCss}
    }
    .cover-header {
      border-bottom: 2.5px solid ${inkColors.accent};
      padding-bottom: 16px;
      margin-bottom: 24px;
    }
    .notebook-label {
      font-size: 0.72em;
      letter-spacing: 1.5px;
      text-transform: uppercase;
      color: ${inkColors.muted};
      margin-bottom: 4px;
    }
    h1.doc-title {
      margin: 0 0 8px 0;
      font-size: 1.85em;
      line-height: 1.15;
      color: ${inkColors.primary};
    }
    .meta-row {
      display: flex;
      flex-wrap: wrap;
      gap: 14px;
      font-size: 0.8em;
      color: ${inkColors.muted};
    }
    .toc-box {
      border: 2px dashed ${inkColors.muted};
      border-radius: 10px;
      padding: 14px 18px;
      margin-bottom: 28px;
      background: rgba(255, 255, 255, 0.45);
      page-break-inside: avoid;
    }
    .section-label {
      font-weight: 700;
      font-size: 1.1em;
      margin-bottom: 8px;
      color: ${inkColors.accent};
      text-decoration: underline wavy rgba(15, 82, 186, 0.35);
    }
    .toc-list {
      list-style: none;
      padding: 0;
      margin: 0;
    }
    .toc-list li {
      display: flex;
      align-items: baseline;
      gap: 6px;
      margin-bottom: 4px;
      font-size: 0.92em;
    }
    .toc-num {
      font-weight: 700;
      color: ${inkColors.accent};
    }
    .toc-dots {
      flex: 1;
      border-bottom: 1.5px dotted rgba(80, 90, 110, 0.35);
      margin: 0 6px;
    }
    .toc-time {
      font-size: 0.85em;
      color: ${inkColors.muted};
      white-space: nowrap;
    }
    .chapter {
      margin-bottom: 34px;
      padding-bottom: 18px;
      border-bottom: 1.5px dashed rgba(100, 115, 135, 0.35);
    }
    .chapter-header {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 2px;
      page-break-after: avoid;
    }
    .chapter-badge {
      background: rgba(255, 230, 109, 0.65);
      padding: 1px 10px;
      border-radius: 6px;
      font-weight: 700;
      font-size: 0.78em;
      color: #2c2400;
    }
    .chapter-time {
      font-size: 0.78em;
      color: ${inkColors.muted};
    }
    h2.chapter-title {
      margin: 4px 0 10px 0;
      font-size: 1.4em;
      line-height: 1.2;
      color: ${inkColors.accent};
      border-bottom: 2px solid rgba(15, 82, 186, 0.25);
      display: inline-block;
      padding-bottom: 2px;
      page-break-after: avoid;
    }
    .keywords {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 12px;
      page-break-after: avoid;
    }
    .kw-pill {
      font-size: 0.76em;
      padding: 1px 9px;
      border-radius: 999px;
      border: 1.5px solid rgba(79, 109, 154, 0.4);
      background: rgba(255, 255, 255, 0.55);
      color: ${inkColors.muted};
    }
    .sticky-note {
      background: rgba(255, 245, 157, 0.55);
      border-left: 4px solid #e0a800;
      padding: 10px 14px;
      border-radius: 4px 10px 10px 4px;
      margin: 12px 0;
      page-break-inside: avoid;
    }
    .sticky-title {
      font-weight: 700;
      font-size: 0.85em;
      color: #7c5800;
      margin-bottom: 2px;
    }
    .sticky-note p {
      margin: 0;
    }
    .highlights-box {
      margin: 12px 0;
      padding: 10px 14px;
      border-left: 3px solid #f59e0b;
      background: rgba(254, 243, 199, 0.35);
      border-radius: 6px;
      page-break-inside: avoid;
    }
    .sub-heading {
      font-weight: 700;
      font-size: 0.88em;
      color: #92400e;
      margin-bottom: 4px;
    }
    .hl-line {
      margin: 4px 0;
    }
    mark {
      background: rgba(254, 240, 138, 0.85);
      color: inherit;
      padding: 0 4px;
      border-radius: 3px;
    }
    .frames-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 16px;
      margin: 16px 0;
    }
    .diagram-card {
      position: relative;
      margin: 0;
      padding: 10px;
      border: 1.5px solid rgba(80, 95, 120, 0.35);
      border-radius: 6px;
      background: rgba(255, 255, 255, 0.82);
      page-break-inside: avoid;
    }
    .diagram-card.polaroid {
      padding: 10px 10px 18px 10px;
      box-shadow: 2px 4px 10px rgba(0, 0, 0, 0.12);
      transform: rotate(-0.6deg);
    }
    .tape {
      position: absolute;
      top: -8px;
      left: 50%;
      transform: translateX(-50%) rotate(-1.5deg);
      width: 64px;
      height: 16px;
      background: rgba(245, 232, 185, 0.72);
      border: 1px solid rgba(180, 165, 120, 0.35);
    }
    .diagram-card img {
      width: 100%;
      height: auto;
      display: block;
      border-radius: 4px;
    }
    .diagram-card figcaption {
      margin-top: 6px;
      font-size: 0.74em;
      color: ${inkColors.muted};
      text-align: center;
    }
    .transcript-body {
      margin-top: 10px;
    }
    .para {
      margin: 0 0 12px 0;
      text-align: left;
    }
    .ts-tag {
      font-size: 0.74em;
      color: ${inkColors.muted};
      font-weight: 600;
      margin-right: 4px;
    }
  </style>
</head>
<body>
  <div class="notebook-page">
    <header class="cover-header">
      <div class="notebook-label">InkTube Study Notebook · 100% Local</div>
      <h1 class="doc-title">${escapeHtml(project.title)}</h1>
      <div class="meta-row">
        <span><strong>Channel:</strong> ${escapeHtml(project.channel)}</span>
        <span><strong>Duration:</strong> ${fmtTime(project.duration)}</span>
        <span><strong>Chapters:</strong> ${project.chapters.length}</span>
        <span><strong>Source:</strong> ${escapeHtml(project.url)}</span>
      </div>
    </header>
    ${tocHtml}
    ${chaptersHtml}
  </div>
</body>
</html>`;
}

export async function exportHandwrittenPdf(
  project: VideoProject,
  options: PdfExportOptions,
  outputPath: string
): Promise<string> {
  const html = buildHandwrittenHtml(project, options);
  const tmpHtmlPath = path.join(
    os.tmpdir(),
    `inktube-export-${Date.now()}.html`
  );
  fs.writeFileSync(tmpHtmlPath, html, 'utf-8');

  const win = new BrowserWindow({
    show: false,
    width: 900,
    height: 1200,
    webPreferences: {
      offscreen: false,
    },
  });

  try {
    await win.loadFile(tmpHtmlPath);
    // Wait for Google Fonts & images to finish loading (with a safe fallback timeout)
    await win.webContents.executeJavaScript(`
      Promise.race([
        document.fonts.ready,
        new Promise(r => setTimeout(r, 3500))
      ]);
    `);

    const pdfData = await win.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
    });

    fs.writeFileSync(outputPath, pdfData);
    return outputPath;
  } finally {
    win.destroy();
    try {
      fs.unlinkSync(tmpHtmlPath);
    } catch {
      // ignore cleanup error
    }
  }
}
