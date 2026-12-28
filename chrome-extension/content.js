// InkTube Chrome Extension — YouTube Content Script (0% AI, 100% Local)

function parseTimestampToSeconds(ts) {
  const parts = ts.trim().split(':').map(Number);
  if (parts.some(Number.isNaN)) return null;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return null;
}

function parseChaptersFromDescription(description, duration) {
  if (!description) return [];
  const lines = description.split(/\r?\n/);
  const found = [];
  const regex = /(?:^|\s)((?:\d{1,2}:)?\d{1,2}:\d{2})\s+[-–—:]?\s*(.+)$/;

  for (const line of lines) {
    const m = line.trim().match(regex);
    if (!m) continue;
    const start = parseTimestampToSeconds(m[1]);
    const title = m[2].replace(/^[-–—:\s]+/, '').trim();
    if (start !== null && title && start < (duration || 999999)) {
      found.push({ start, title });
    }
  }

  if (found.length < 2) return [];
  // Sort ascending and deduplicate
  found.sort((a, b) => a.start - b.start);
  const unique = [];
  for (const ch of found) {
    if (unique.length === 0 || ch.start > unique[unique.length - 1].start) {
      unique.push(ch);
    }
  }
  if (unique.length < 2) return [];

  // Ensure starts at 0
  if (unique[0].start > 5) {
    unique.unshift({ start: 0, title: 'Intro' });
  }

  return unique.map((ch, idx) => ({
    title: ch.title,
    start: ch.start,
    end: idx + 1 < unique.length ? unique[idx + 1].start : duration || ch.start + 60,
  }));
}

function decodeHtmlEntities(str) {
  const txt = document.createElement('textarea');
  txt.innerHTML = str;
  return txt.value;
}

function parseJson3Transcript(json) {
  const events = json?.events || [];
  const segs = [];
  for (const ev of events) {
    if (!ev.segs || typeof ev.tStartMs !== 'number') continue;
    const text = ev.segs
      .map((s) => s.utf8 || '')
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) continue;
    const start = Math.floor((ev.tStartMs / 1000) * 10) / 10;
    const end = Math.floor(((ev.tStartMs + (ev.dDurationMs || 2500)) / 1000) * 10) / 10;

    const last = segs[segs.length - 1];
    if (
      last &&
      start - last.end < 1.2 &&
      last.text.length + text.length < 130 &&
      !/[.!?]$/.test(last.text)
    ) {
      last.text = `${last.text} ${text}`.replace(/\s+/g, ' ').trim();
      last.end = Math.max(last.end, end);
    } else {
      segs.push({
        id: `seg-${segs.length + 1}`,
        start,
        end,
        text,
      });
    }
  }
  return segs;
}

function parseXmlTranscript(xmlText) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'text/xml');
  const nodes = Array.from(doc.querySelectorAll('text'));
  const segs = [];
  for (const node of nodes) {
    const start = parseFloat(node.getAttribute('start') || '0');
    const dur = parseFloat(node.getAttribute('dur') || '2.5');
    const text = decodeHtmlEntities(node.textContent || '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) continue;
    const end = start + dur;
    const last = segs[segs.length - 1];
    if (
      last &&
      start - last.end < 1.2 &&
      last.text.length + text.length < 130 &&
      !/[.!?]$/.test(last.text)
    ) {
      last.text = `${last.text} ${text}`.replace(/\s+/g, ' ').trim();
      last.end = Math.max(last.end, end);
    } else {
      segs.push({
        id: `seg-${segs.length + 1}`,
        start: Math.floor(start * 10) / 10,
        end: Math.floor(end * 10) / 10,
        text,
      });
    }
  }
  return segs;
}

async function fetchPlayerResponse(videoId) {
  const resp = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
    credentials: 'include',
  });
  const html = await resp.text();
  const marker = 'ytInitialPlayerResponse = ';
  const idx = html.indexOf(marker);
  if (idx === -1) throw new Error('Could not read YouTube player data');

  // Brace-match the JSON object cleanly
  let start = html.indexOf('{', idx + marker.length);
  let depth = 0;
  let inStr = false;
  let escape = false;
  let end = -1;
  for (let i = start; i < html.length; i++) {
    const ch = html[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (ch === '\\' && inStr) {
      escape = true;
      continue;
    }
    if (ch === '"') {
      inStr = !inStr;
      continue;
    }
    if (!inStr) {
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          end = i + 1;
          break;
        }
      }
    }
  }
  if (end === -1) throw new Error('Could not parse YouTube player JSON');
  return JSON.parse(html.slice(start, end));
}

async function extractCurrentVideoData() {
  const url = new URL(window.location.href);
  const videoId = url.searchParams.get('v');
  if (!videoId) {
    throw new Error('Open any YouTube video page (youtube.com/watch?v=...) first!');
  }

  const playerResp = await fetchPlayerResponse(videoId);
  const details = playerResp?.videoDetails || {};
  const title = details.title || document.title.replace(/ - YouTube$/, '');
  const channel = details.author || 'YouTube Channel';
  const duration = Number(details.lengthSeconds || 0);
  const description = details.shortDescription || '';
  const thumbnail = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  const creatorChapters = parseChaptersFromDescription(description, duration);

  // Extract caption tracks
  let transcript = [];
  const tracks =
    playerResp?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];

  if (tracks.length > 0) {
    // Prefer manual English, then auto English, then first available
    const pick =
      tracks.find((t) => t.languageCode === 'en' && t.kind !== 'asr') ||
      tracks.find((t) => /^en/i.test(t.languageCode) && t.kind !== 'asr') ||
      tracks.find((t) => t.languageCode === 'en') ||
      tracks.find((t) => /^en/i.test(t.languageCode)) ||
      tracks[0];

    if (pick?.baseUrl) {
      try {
        const jsonUrl = `${pick.baseUrl}&fmt=json3`;
        const r = await fetch(jsonUrl);
        if (r.ok) {
          const text = await r.text();
          if (text.trim().startsWith('{')) {
            transcript = parseJson3Transcript(JSON.parse(text));
          } else {
            transcript = parseXmlTranscript(text);
          }
        }
      } catch {
        // fallback to XML
        try {
          const r2 = await fetch(pick.baseUrl);
          if (r2.ok) transcript = parseXmlTranscript(await r2.text());
        } catch {}
      }
    }
  }

  const videoEl = document.querySelector('video');
  const currentTime = videoEl ? Math.floor(videoEl.currentTime || 0) : 0;

  return {
    id: videoId,
    url: `https://www.youtube.com/watch?v=${videoId}`,
    title,
    channel,
    duration,
    thumbnail,
    creatorChapters,
    transcript,
    currentTime,
  };
}

function captureCurrentVideoFrame() {
  const video = document.querySelector('video');
  if (!video || !video.videoWidth) {
    throw new Error('Video player not ready — play the video briefly and try again.');
  }
  const canvas = document.createElement('canvas');
  const maxW = 960;
  const scale = Math.min(1, maxW / video.videoWidth);
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
  return {
    timestamp: Math.floor(video.currentTime || 0),
    dataUrl,
  };
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === 'GET_VIDEO_DATA') {
    extractCurrentVideoData()
      .then((data) => sendResponse({ ok: true, data }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (msg.type === 'SEEK_TO') {
    const video = document.querySelector('video');
    if (video) {
      video.currentTime = Math.max(0, Number(msg.seconds || 0));
      video.play().catch(() => {});
      sendResponse({ ok: true });
    } else {
      sendResponse({ ok: false, error: 'No video element found' });
    }
    return false;
  }

  if (msg.type === 'CAPTURE_FRAME') {
    try {
      const frame = captureCurrentVideoFrame();
      sendResponse({ ok: true, frame });
    } catch (err) {
      sendResponse({ ok: false, error: err.message });
    }
    return false;
  }
});
