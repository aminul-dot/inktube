let activeTabId = null;
let currentProject = null;
let activeTab = 'chapters';
let searchQuery = '';

const statusBox = document.getElementById('statusBox');
const mainContent = document.getElementById('mainContent');
const videoTitle = document.getElementById('videoTitle');
const videoSub = document.getElementById('videoSub');
const modeSelect = document.getElementById('modeSelect');
const captureBtn = document.getElementById('captureBtn');
const exportBtn = document.getElementById('exportBtn');
const slideCount = document.getElementById('slideCount');
const chCount = document.getElementById('chCount');
const trCount = document.getElementById('trCount');
const slTabCount = document.getElementById('slTabCount');
const searchWrap = document.getElementById('searchWrap');
const searchInput = document.getElementById('searchInput');
const listContainer = document.getElementById('listContainer');

async function saveState() {
  if (!currentProject) return;
  await chrome.storage.local.set({
    [`video_${currentProject.id}`]: currentProject,
    activeNotebookProject: currentProject,
  });
}

function applyChapterMode(mode) {
  if (!currentProject) return;
  currentProject.chapterMode = mode;
  if (mode === 'auto' && currentProject.creatorChapters.length > 0) {
    currentProject.chapters = buildCreatorChapters(
      currentProject.creatorChapters,
      currentProject.transcript
    );
  } else if (mode === 'auto' || mode === 'topic-shift') {
    currentProject.chapters = generateTopicShiftChapters(
      currentProject.transcript,
      currentProject.duration
    );
  } else if (mode === 'interval-5') {
    currentProject.chapters = generateIntervalChapters(currentProject.transcript, currentProject.duration, 5);
  } else if (mode === 'interval-10') {
    currentProject.chapters = generateIntervalChapters(currentProject.transcript, currentProject.duration, 10);
  } else if (mode === 'interval-15') {
    currentProject.chapters = generateIntervalChapters(currentProject.transcript, currentProject.duration, 15);
  }

  // Remap captured slides to new chapters
  currentProject.frames = (currentProject.frames || []).map((f) => {
    const ch =
      currentProject.chapters.find((c) => f.timestamp >= c.start && f.timestamp < c.end) ||
      currentProject.chapters[0];
    return ch ? { ...f, chapterId: ch.id } : f;
  });
}

function seekVideo(seconds) {
  if (!activeTabId) return;
  chrome.tabs.sendMessage(activeTabId, { type: 'SEEK_TO', seconds });
}

function render() {
  if (!currentProject) return;
  videoTitle.textContent = currentProject.title;
  videoSub.textContent = `${currentProject.channel} · ${fmtTime(currentProject.duration)}`;
  chCount.textContent = currentProject.chapters.length;
  trCount.textContent = currentProject.transcript.length;
  const fLen = (currentProject.frames || []).length;
  slideCount.textContent = fLen;
  slTabCount.textContent = fLen;
  modeSelect.value = currentProject.chapterMode || 'auto';

  searchWrap.classList.toggle('hidden', activeTab !== 'transcript');
  listContainer.innerHTML = '';

  if (activeTab === 'chapters') {
    currentProject.chapters.forEach((ch, idx) => {
      const card = document.createElement('div');
      card.className = 'ch-card';
      card.innerHTML = `
        <div class="ch-top">
          <span class="ts">${fmtTime(ch.start)}</span>
          <span class="ch-name">${idx + 1}. ${ch.title}</span>
        </div>
        ${
          ch.keywords && ch.keywords.length
            ? `<div class="kws">${ch.keywords.map((k) => `<span class="kw">#${k}</span>`).join('')}</div>`
            : ''
        }
      `;
      card.addEventListener('click', () => seekVideo(ch.start));
      listContainer.appendChild(card);
    });
  } else if (activeTab === 'transcript') {
    const q = searchQuery.trim().toLowerCase();
    const segs = q
      ? currentProject.transcript.filter((s) => s.text.toLowerCase().includes(q))
      : currentProject.transcript;

    if (segs.length === 0) {
      listContainer.innerHTML = '<div class="status-box">No transcript lines found.</div>';
      return;
    }

    segs.slice(0, 400).forEach((seg) => {
      const row = document.createElement('div');
      row.className = `seg-row ${seg.highlighted ? 'hl' : ''}`;
      row.innerHTML = `
        <span class="ts">${fmtTime(seg.start)}</span>
        <span class="seg-txt">${seg.text}</span>
        <button class="star-btn" title="Highlight in Handwritten PDF">${seg.highlighted ? '⭐' : '☆'}</button>
      `;
      row.querySelector('.ts').addEventListener('click', () => seekVideo(seg.start));
      row.querySelector('.seg-txt').addEventListener('click', () => seekVideo(seg.start));
      row.querySelector('.star-btn').addEventListener('click', async (e) => {
        e.stopPropagation();
        seg.highlighted = !seg.highlighted;
        await saveState();
        render();
      });
      listContainer.appendChild(row);
    });
  } else if (activeTab === 'slides') {
    const frames = currentProject.frames || [];
    if (frames.length === 0) {
      listContainer.innerHTML =
        '<div class="status-box">No slides captured yet.<br/><br/>Click <strong>📷 Slide</strong> at the top whenever a diagram or whiteboard appears in the video!</div>';
      return;
    }
    frames.forEach((f) => {
      const card = document.createElement('div');
      card.className = 'slide-card';
      card.innerHTML = `
        <img src="${f.dataUrl}" alt="Captured slide" />
        <div class="slide-foot">
          <span>Slide @ ${fmtTime(f.timestamp)}</span>
          <button class="del-btn">Remove</button>
        </div>
      `;
      card.querySelector('img').addEventListener('click', () => seekVideo(f.timestamp));
      card.querySelector('.del-btn').addEventListener('click', async () => {
        currentProject.frames = currentProject.frames.filter((x) => x.id !== f.id);
        await saveState();
        render();
      });
      listContainer.appendChild(card);
    });
  }
}

document.getElementById('tabChapters').addEventListener('click', () => {
  activeTab = 'chapters';
  document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
  document.getElementById('tabChapters').classList.add('active');
  render();
});

document.getElementById('tabTranscript').addEventListener('click', () => {
  activeTab = 'transcript';
  document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
  document.getElementById('tabTranscript').classList.add('active');
  render();
});

document.getElementById('tabSlides').addEventListener('click', () => {
  activeTab = 'slides';
  document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
  document.getElementById('tabSlides').classList.add('active');
  render();
});

searchInput.addEventListener('input', (e) => {
  searchQuery = e.target.value;
  render();
});

modeSelect.addEventListener('change', async (e) => {
  applyChapterMode(e.target.value);
  await saveState();
  render();
});

captureBtn.addEventListener('click', () => {
  if (!activeTabId || !currentProject) return;
  chrome.tabs.sendMessage(activeTabId, { type: 'CAPTURE_FRAME' }, async (res) => {
    if (!res?.ok) {
      alert(res?.error || 'Could not capture video frame.');
      return;
    }
    const ts = res.frame.timestamp;
    const ch =
      currentProject.chapters.find((c) => ts >= c.start && ts < c.end) ||
      currentProject.chapters[0];
    currentProject.frames = currentProject.frames || [];
    currentProject.frames.push({
      id: `frame-${Date.now()}`,
      timestamp: ts,
      chapterId: ch ? ch.id : 'ch-1',
      dataUrl: res.frame.dataUrl,
      caption: ch ? ch.title : '',
    });
    currentProject.frames.sort((a, b) => a.timestamp - b.timestamp);
    await saveState();
    render();
  });
});

exportBtn.addEventListener('click', async () => {
  await saveState();
  chrome.tabs.create({ url: chrome.runtime.getURL('notebook.html') });
});

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.url || !tab.url.includes('youtube.com/watch')) {
    statusBox.innerHTML =
      'Open any <strong>YouTube video</strong> (<code>youtube.com/watch?v=...</code>) and click the InkTube icon to auto-extract chapters & download handwritten notes!';
    return;
  }

  activeTabId = tab.id;
  statusBox.textContent = 'Extracting chapters & transcript from YouTube...';

  chrome.tabs.sendMessage(activeTabId, { type: 'GET_VIDEO_DATA' }, async (res) => {
    if (chrome.runtime.lastError || !res?.ok) {
      statusBox.innerHTML =
        'Please <strong>refresh this YouTube tab</strong> once after installing the extension, then click InkTube again.';
      return;
    }

    const raw = res.data;
    const stored = (await chrome.storage.local.get(`video_${raw.id}`))[`video_${raw.id}`];

    if (stored && stored.id === raw.id) {
      currentProject = stored;
      if (currentProject.transcript.length === 0 && raw.transcript.length > 0) {
        currentProject.transcript = raw.transcript;
      }
    } else {
      currentProject = {
        ...raw,
        chapterMode: 'auto',
        chapters: [],
        frames: [],
      };
      applyChapterMode('auto');
      await saveState();
    }

    statusBox.classList.add('hidden');
    mainContent.classList.remove('hidden');
    captureBtn.disabled = false;
    exportBtn.disabled = false;
    render();
  });
}

init();
