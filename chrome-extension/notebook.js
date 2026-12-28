let project = null;

function esc(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderNotebook() {
  if (!project) return;
  const font = document.getElementById('fontSel').value;
  const paper = document.getElementById('paperSel').value;
  const ink = document.getElementById('inkSel').value;
  const imgStyle = document.getElementById('imgSel').value;
  const includeToc = document.getElementById('chkToc').checked;
  const includeTr = document.getElementById('chkTr').checked;

  const inks = {
    blue: { primary: '#1b3a6b', accent: '#0f52ba', muted: '#4f6d9a' },
    black: { primary: '#1f2328', accent: '#333b45', muted: '#59636e' },
    indigo: { primary: '#2b1e5a', accent: '#4c35a0', muted: '#6b5b95' },
  }[ink];

  const papers = {
    ruled: `background-color:#fdfbf7;background-image:linear-gradient(90deg,transparent 58px,rgba(229,98,98,0.45) 58px,rgba(229,98,98,0.45) 60px,transparent 60px),repeating-linear-gradient(180deg,transparent 0px,transparent 31px,rgba(114,159,207,0.28) 31px,rgba(114,159,207,0.28) 32px);background-size:100% 100%,100% 32px;padding-left:78px;`,
    'dot-grid': `background-color:#fcfaf5;background-image:radial-gradient(rgba(120,130,145,0.35) 1.2px,transparent 1.2px);background-size:22px 22px;padding-left:48px;`,
    graph: `background-color:#faf9f5;background-image:linear-gradient(to right,rgba(130,170,210,0.2) 1px,transparent 1px),linear-gradient(to bottom,rgba(130,170,210,0.2) 1px,transparent 1px);background-size:22px 22px;padding-left:48px;`,
    cream: `background-color:#f9f4e8;padding-left:48px;`,
  }[paper];

  const fontSize = font === 'Caveat' ? '23px' : font === 'Indie Flower' ? '19px' : '20px';
  const imgFilter =
    imgStyle === 'sketch'
      ? 'filter:grayscale(100%) contrast(150%) brightness(106%);mix-blend-mode:multiply;'
      : '';

  const tocHtml = includeToc
    ? `<section style="border:2px dashed ${inks.muted};border-radius:10px;padding:14px 18px;margin-bottom:28px;background:rgba(255,255,255,0.45);page-break-inside:avoid;">
        <div style="font-weight:700;font-size:1.1em;margin-bottom:8px;color:${inks.accent};text-decoration:underline wavy rgba(15,82,186,0.35);">Table of Contents</div>
        <ol style="list-style:none;padding:0;margin:0;">
          ${project.chapters
            .map(
              (ch, i) => `<li style="display:flex;align-items:baseline;gap:6px;margin-bottom:4px;font-size:0.92em;">
                <span style="font-weight:700;color:${inks.accent};">${i + 1}.</span>
                <span>${esc(ch.title)}</span>
                <span style="flex:1;border-bottom:1.5px dotted rgba(80,90,110,0.35);margin:0 6px;"></span>
                <span style="font-size:0.85em;color:${inks.muted};white-space:nowrap;">${fmtTime(ch.start)} – ${fmtTime(ch.end)}</span>
              </li>`
            )
            .join('')}
        </ol>
      </section>`
    : '';

  const chaptersHtml = project.chapters
    .map((ch, idx) => {
      const chSegs = (project.transcript || []).filter((s) => s.start >= ch.start && s.start < ch.end);
      const highlighted = chSegs.filter((s) => s.highlighted);
      const paragraphs = formatTranscriptParagraphs(chSegs);
      const chFrames = (project.frames || []).filter((f) => f.chapterId === ch.id);

      return `<article style="margin-bottom:32px;padding-bottom:16px;border-bottom:1.5px dashed rgba(100,115,135,0.35);">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:2px;page-break-after:avoid;">
          <span style="background:rgba(255,230,109,0.65);padding:1px 10px;border-radius:6px;font-weight:700;font-size:0.78em;color:#2c2400;">Chapter ${idx + 1}</span>
          <span style="font-size:0.78em;color:${inks.muted};">${fmtTime(ch.start)} – ${fmtTime(ch.end)}</span>
        </div>
        <h2 style="margin:4px 0 10px 0;font-size:1.4em;line-height:1.2;color:${inks.accent};border-bottom:2px solid rgba(15,82,186,0.25);display:inline-block;padding-bottom:2px;page-break-after:avoid;">${esc(ch.title)}</h2>
        ${
          ch.keywords?.length
            ? `<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;">${ch.keywords
                .map((k) => `<span style="font-size:0.76em;padding:1px 9px;border-radius:999px;border:1.5px solid rgba(79,109,154,0.4);background:rgba(255,255,255,0.55);color:${inks.muted};">#${esc(k)}</span>`)
                .join('')}</div>`
            : ''
        }
        ${
          highlighted.length
            ? `<div style="margin:12px 0;padding:10px 14px;border-left:3px solid #f59e0b;background:rgba(254,243,199,0.35);border-radius:6px;page-break-inside:avoid;">
                <div style="font-weight:700;font-size:0.88em;color:#92400e;margin-bottom:4px;">★ Key Highlighted Moments</div>
                ${highlighted
                  .map(
                    (h) => `<p style="margin:4px 0;"><span style="font-size:0.74em;color:${inks.muted};font-weight:600;margin-right:4px;">[${fmtTime(h.start)}]</span><mark style="background:rgba(254,240,138,0.85);padding:0 4px;border-radius:3px;">${esc(h.text)}</mark></p>`
                  )
                  .join('')}
              </div>`
            : ''
        }
        ${
          chFrames.length
            ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;margin:16px 0;">
                ${chFrames
                  .map(
                    (f) => `<figure style="margin:0;padding:10px;border:1.5px solid rgba(80,95,120,0.35);border-radius:6px;background:rgba(255,255,255,0.85);page-break-inside:avoid;${
                      imgStyle === 'polaroid' ? 'padding-bottom:18px;box-shadow:2px 4px 10px rgba(0,0,0,0.12);' : ''
                    }">
                      <img src="${f.dataUrl}" style="width:100%;height:auto;display:block;border-radius:4px;${imgFilter}" />
                      <figcaption style="margin-top:6px;font-size:0.74em;color:${inks.muted};text-align:center;">Slide @ ${fmtTime(f.timestamp)}</figcaption>
                    </figure>`
                  )
                  .join('')}
              </div>`
            : ''
        }
        ${
          includeTr && paragraphs.length
            ? `<div>${paragraphs
                .map(
                  (p) => `<p style="margin:0 0 12px 0;"><span style="font-size:0.74em;color:${inks.muted};font-weight:600;margin-right:4px;">[${fmtTime(p.start)}]</span>${esc(p.text)}</p>`
                )
                .join('')}</div>`
            : ''
        }
      </article>`;
    })
    .join('');

  document.title = `${project.title} — Handwritten Notes`;
  document.getElementById('notebookRoot').innerHTML = `
    <div style="font-family:'${font}',cursive,sans-serif;font-size:${fontSize};line-height:1.5;color:${inks.primary};padding:28px 40px 48px;min-height:100vh;-webkit-print-color-adjust:exact;print-color-adjust:exact;${papers}">
      <header style="border-bottom:2.5px solid ${inks.accent};padding-bottom:16px;margin-bottom:24px;">
        <div style="font-size:0.72em;letter-spacing:1.5px;text-transform:uppercase;color:${inks.muted};margin-bottom:4px;">InkTube Study Notebook · Chrome Extension · 0% AI</div>
        <h1 style="margin:0 0 8px 0;font-size:1.85em;line-height:1.15;color:${inks.primary};">${esc(project.title)}</h1>
        <div style="display:flex;flex-wrap:wrap;gap:14px;font-size:0.8em;color:${inks.muted};">
          <span><strong>Channel:</strong> ${esc(project.channel)}</span>
          <span><strong>Duration:</strong> ${fmtTime(project.duration)}</span>
          <span><strong>Chapters:</strong> ${project.chapters.length}</span>
          <span><strong>Source:</strong> ${esc(project.url)}</span>
        </div>
      </header>
      ${tocHtml}
      ${chaptersHtml}
    </div>
  `;
}

['fontSel', 'paperSel', 'inkSel', 'imgSel', 'chkToc', 'chkTr'].forEach((id) => {
  document.getElementById(id).addEventListener('change', renderNotebook);
});

document.getElementById('printBtn').addEventListener('click', () => {
  window.print();
});

chrome.storage.local.get('activeNotebookProject').then(({ activeNotebookProject }) => {
  if (!activeNotebookProject) {
    document.getElementById('notebookRoot').innerHTML =
      '<div style="padding:40px;background:#fff;color:#111;">No video loaded yet. Open a YouTube video and click the InkTube extension icon first.</div>';
    return;
  }
  project = activeNotebookProject;
  renderNotebook();
});
