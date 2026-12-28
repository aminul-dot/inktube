import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import {
  buildCreatorChapters,
  generateTopicShiftChapters,
} from './chapterizer';
import { CapturedFrame, Chapter, TranscriptSegment, VideoProject } from './types';

const execFileAsync = promisify(execFile);

function findBinary(name: string): string {
  const isWin = process.platform === 'win32';
  const binName = isWin && !name.endsWith('.exe') ? `${name}.exe` : name;
  const candidates = [
    path.join(process.resourcesPath || '', 'bin', binName),
    path.join(__dirname, '..', 'resources', isWin ? 'bin-win' : 'bin', binName),
    ...(isWin
      ? []
      : [
          `/opt/homebrew/bin/${binName}`,
          `/usr/local/bin/${binName}`,
          `/usr/bin/${binName}`,
        ]),
    binName,
  ];
  for (const p of candidates) {
    if (p === binName) return binName;
    if (p && fs.existsSync(p)) return p;
  }
  return binName;
}

const YT_DLP = findBinary('yt-dlp');
const FFMPEG = findBinary('ffmpeg');

const ENV = {
  ...process.env,
  PATH: `/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:${process.env.PATH || ''}`,
};

function parseVttTime(ts: string): number {
  const clean = ts.trim().replace(',', '.');
  const parts = clean.split(':').map(Number);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return Number(clean) || 0;
}

/**
 * Cleanly parse YouTube VTT captions (handles both manual captions and rolling auto-captions).
 */
export function parseVtt(vttContent: string): TranscriptSegment[] {
  const lines = vttContent.split(/\r?\n/);
  const rawCues: { start: number; end: number; text: string }[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    if (line.includes('-->')) {
      const [startStr, rest] = line.split('-->');
      const endStr = rest.trim().split(/\s+/)[0];
      const start = parseVttTime(startStr);
      const end = parseVttTime(endStr);

      const textLines: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim() !== '') {
        // Strip VTT tags like <00:01:02.345>, <c>, </c>, etc.
        const cleaned = lines[i]
          .replace(/<[^>]+>/g, '')
          .replace(/&nbsp;/g, ' ')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&#39;/g, "'")
          .replace(/&quot;/g, '"')
          .replace(/\s+/g, ' ')
          .trim();
        if (cleaned) textLines.push(cleaned);
        i++;
      }

      const fullText = textLines.join(' ').trim();
      if (fullText) {
        rawCues.push({ start, end, text: fullText });
      }
    } else {
      i++;
    }
  }

  // Deduplicate rolling YouTube auto-caption lines
  const deduped: TranscriptSegment[] = [];
  let prevText = '';

  for (let idx = 0; idx < rawCues.length; idx++) {
    const cue = rawCues[idx];
    // Skip near-zero duration duplicate cues (YouTube auto-sub artifact)
    if (cue.end - cue.start < 0.05 && cue.text === prevText) continue;

    let text = cue.text;
    if (prevText && text.startsWith(prevText)) {
      text = text.slice(prevText.length).trim();
    } else if (prevText) {
      // Check overlapping suffix of prevText with prefix of text
      const prevWords = prevText.split(' ');
      const curWords = text.split(' ');
      let overlap = 0;
      const maxCheck = Math.min(prevWords.length, curWords.length, 12);
      for (let k = maxCheck; k >= 2; k--) {
        const suffix = prevWords.slice(-k).join(' ').toLowerCase();
        const prefix = curWords.slice(0, k).join(' ').toLowerCase();
        if (suffix === prefix) {
          overlap = k;
          break;
        }
      }
      if (overlap > 0) {
        text = curWords.slice(overlap).join(' ').trim();
      }
    }

    prevText = cue.text;
    if (!text) continue;

    // Merge tiny consecutive fragments under 4 seconds if combined length is reasonable
    const last = deduped[deduped.length - 1];
    if (
      last &&
      cue.start - last.end < 1.0 &&
      last.text.length + text.length < 130 &&
      !/[.!?]$/.test(last.text)
    ) {
      last.text = `${last.text} ${text}`.replace(/\s+/g, ' ').trim();
      last.end = Math.max(last.end, cue.end);
    } else {
      deduped.push({
        id: `seg-${deduped.length + 1}`,
        start: Math.floor(cue.start * 10) / 10,
        end: Math.floor(cue.end * 10) / 10,
        text,
      });
    }
  }

  return deduped;
}

export async function analyzeYouTubeVideo(url: string): Promise<VideoProject> {
  // 1. Fetch metadata JSON in 1 fast call (no bulk subtitle downloads -> avoids HTTP 429)
  const { stdout } = await execFileAsync(
    YT_DLP,
    [
      '--skip-download',
      '--dump-single-json',
      '--no-playlist',
      url,
    ],
    { env: ENV, maxBuffer: 50 * 1024 * 1024 }
  );

  const info = JSON.parse(stdout);
  const videoId: string = info.id;
  const title: string = info.title || 'Untitled YouTube Video';
  const channel: string = info.uploader || info.channel || 'Unknown Channel';
  const duration: number = Math.round(info.duration || 0);
  const thumbnail: string =
    info.thumbnail || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  // 2. Fetch ONLY the single best VTT caption track directly from info JSON
  let transcript: TranscriptSegment[] = [];
  const captionSources = [info.subtitles, info.automatic_captions].filter(Boolean);
  for (const src of captionSources) {
    const keys = Object.keys(src);
    const langKey =
      keys.find((k) => /^en$/i.test(k)) ||
      keys.find((k) => /^en-orig$/i.test(k)) ||
      keys.find((k) => /^en[-_]/i.test(k)) ||
      keys[0];
    if (!langKey) continue;

    const entries: any[] = src[langKey] || [];
    const vttEntry = entries.find((f) => f.ext === 'vtt' && f.url);
    if (vttEntry?.url) {
      try {
        const resp = await fetch(vttEntry.url, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          },
        });
        if (resp.ok) {
          const vttText = await resp.text();
          transcript = parseVtt(vttText);
          if (transcript.length > 0) break;
        }
      } catch {
        // try next caption source
      }
    }
  }

  // 3. Extract creator chapters if available
  const creatorChapters: { title: string; start: number; end: number }[] =
    Array.isArray(info.chapters) && info.chapters.length > 0
      ? info.chapters.map((c: any) => ({
          title: String(c.title || 'Chapter'),
          start: Math.round(Number(c.start_time || 0)),
          end: Math.round(Number(c.end_time || duration)),
        }))
      : [];

  const hasCreatorChapters = creatorChapters.length > 0;
  const chapters: Chapter[] = hasCreatorChapters
    ? buildCreatorChapters(creatorChapters, transcript)
    : generateTopicShiftChapters(transcript, duration);

  return {
    id: videoId,
    url: `https://www.youtube.com/watch?v=${videoId}`,
    title,
    channel,
    duration,
    thumbnail,
    addedAt: new Date().toISOString(),
    hasCreatorChapters,
    creatorChapters,
    chapterMode: 'auto',
    chapters,
    transcript,
    frames: [],
  };
}

async function getStreamUrl(videoUrl: string): Promise<string> {
  const { stdout } = await execFileAsync(
    YT_DLP,
    [
      '-f',
      'best[height<=720][ext=mp4]/best[height<=720]/bestvideo[height<=720]/best',
      '-g',
      '--no-playlist',
      videoUrl,
    ],
    { env: ENV, maxBuffer: 5 * 1024 * 1024 }
  );
  const firstLine = stdout.trim().split(/\r?\n/)[0];
  if (!firstLine) throw new Error('Could not resolve video stream URL');
  return firstLine;
}

async function grabSingleFrame(
  streamUrl: string,
  timestamp: number,
  outPath: string
): Promise<string | null> {
  try {
    await execFileAsync(
      FFMPEG,
      [
        '-y',
        '-ss',
        String(Math.max(0, Math.floor(timestamp))),
        '-i',
        streamUrl,
        '-frames:v',
        '1',
        '-vf',
        'scale=960:-2',
        '-q:v',
        '4',
        outPath,
      ],
      { env: ENV, timeout: 25000 }
    );
    if (!fs.existsSync(outPath)) return null;
    const buf = fs.readFileSync(outPath);
    return `data:image/jpeg;base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

/**
 * Fast-seek frame capture: grabs 1-2 representative slide/diagram frames per chapter
 * without downloading the whole video. Works even for 3-hour lectures in ~10-15s!
 */
export async function captureFramesForChapters(
  videoUrl: string,
  chapters: Chapter[],
  framesPerChapter = 1
): Promise<CapturedFrame[]> {
  const streamUrl = await getStreamUrl(videoUrl);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'inktube-frames-'));

  try {
    const jobs: { chapter: Chapter; timestamp: number; index: number }[] = [];
    for (const ch of chapters) {
      const span = Math.max(10, ch.end - ch.start);
      if (framesPerChapter === 1) {
        jobs.push({
          chapter: ch,
          timestamp: Math.round(ch.start + span * 0.45),
          index: 1,
        });
      } else {
        jobs.push({
          chapter: ch,
          timestamp: Math.round(ch.start + span * 0.3),
          index: 1,
        });
        jobs.push({
          chapter: ch,
          timestamp: Math.round(ch.start + span * 0.72),
          index: 2,
        });
      }
    }

    const results: CapturedFrame[] = [];
    const concurrency = 4;

    for (let i = 0; i < jobs.length; i += concurrency) {
      const batch = jobs.slice(i, i + concurrency);
      const batchRes = await Promise.all(
        batch.map(async (job, idx) => {
          const outPath = path.join(tmpDir, `frame_${i + idx}.jpg`);
          const dataUrl = await grabSingleFrame(streamUrl, job.timestamp, outPath);
          if (!dataUrl) return null;
          return {
            id: `frame-${job.chapter.id}-${job.timestamp}`,
            timestamp: job.timestamp,
            chapterId: job.chapter.id,
            dataUrl,
            caption: `${job.chapter.title}`,
          } as CapturedFrame;
        })
      );
      for (const item of batchRes) {
        if (item) results.push(item);
      }
    }

    return results.sort((a, b) => a.timestamp - b.timestamp);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export async function captureSingleTimestampFrame(
  videoUrl: string,
  timestamp: number,
  chapterId: string,
  caption: string
): Promise<CapturedFrame | null> {
  const streamUrl = await getStreamUrl(videoUrl);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'inktube-one-'));
  try {
    const outPath = path.join(tmpDir, 'frame.jpg');
    const dataUrl = await grabSingleFrame(streamUrl, timestamp, outPath);
    if (!dataUrl) return null;
    return {
      id: `frame-manual-${Date.now()}`,
      timestamp: Math.round(timestamp),
      chapterId,
      dataUrl,
      caption,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
