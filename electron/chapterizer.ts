import { Chapter, TranscriptSegment } from './types';

const STOPWORDS = new Set([
  'a', 'about', 'above', 'after', 'again', 'against', 'all', 'am', 'an', 'and', 'any', 'are',
  'as', 'at', 'be', 'because', 'been', 'before', 'being', 'below', 'between', 'both', 'but',
  'by', 'can', 'cannot', 'could', 'did', 'do', 'does', 'doing', 'down', 'during', 'each',
  'few', 'for', 'from', 'further', 'had', 'has', 'have', 'having', 'he', 'her', 'here',
  'hers', 'herself', 'him', 'himself', 'his', 'how', 'i', 'if', 'in', 'into', 'is', 'it',
  'its', 'itself', 'just', 'like', 'me', 'more', 'most', 'my', 'myself', 'no', 'nor', 'not',
  'now', 'of', 'off', 'on', 'once', 'only', 'or', 'other', 'our', 'ours', 'ourselves', 'out',
  'over', 'own', 'same', 'she', 'should', 'so', 'some', 'such', 'than', 'that', 'the',
  'their', 'theirs', 'them', 'themselves', 'then', 'there', 'these', 'they', 'this', 'those',
  'through', 'to', 'too', 'under', 'until', 'up', 'very', 'was', 'we', 'were', 'what',
  'when', 'where', 'which', 'while', 'who', 'whom', 'why', 'will', 'with', 'would', 'you',
  'your', 'yours', 'yourself', 'yourselves', 'yeah', 'yes', 'okay', 'ok', 'um', 'uh',
  'actually', 'basically', 'really', 'right', 'going', 'gonna', 'wanna', 'know', 'think',
  'see', 'look', 'make', 'get', 'got', 'one', 'two', 'thing', 'things', 'way', 'also',
  'well', 'let', 'us', 'say', 'said', 'kind', 'sort', 'lot', 'much', 'many', 'even',
  'still', 'back', 'take', 'come', 'want', 'need', 'use', 'using', 'used', 'good', 'great',
  'time', 'first', 'next', 'now', 'then', 'here', 'there', 'something', 'anything', 'every',
  'everything', 'someone', 'people', 'video', 'today', 'guys', 'welcome', 'channel', 'talk',
  'talking', 'show', 'mean', 'means', 'call', 'called', 'put', 'give', 'work', 'works',
  'part', 'point', 'example', 'actually', 'simply', 'probably', 'maybe', 'little', 'bit',
  'pretty', 'quite', 'almost', 'already', 'always', 'never', 'often', 'sometimes', 'usually',
  'dont', 'doesnt', 'didnt', 'cant', 'wont', 'isnt', 'arent', 'wasnt', 'werent', 'thats',
  'theres', 'heres', 'whats', 'whos', 'youre', 'theyre', 'were', 'ive', 'youve', 'weve',
  'theyve', 'ill', 'youll', 'well', 'theyll', 'id', 'youd', 'wed', 'theyd', 'lets'
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w) && !/^\d+$/.test(w));
}

function titleCase(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/**
 * Extract top TF-IDF keywords for a list of chapter text buckets.
 */
export function extractKeywordsPerChapter(chapterTexts: string[], topN = 4): string[][] {
  const docTokens = chapterTexts.map((t) => tokenize(t));
  const numDocs = Math.max(docTokens.length, 1);

  // Document frequency
  const df = new Map<string, number>();
  for (const tokens of docTokens) {
    const unique = new Set(tokens);
    for (const w of unique) {
      df.set(w, (df.get(w) || 0) + 1);
    }
  }

  return docTokens.map((tokens) => {
    const tf = new Map<string, number>();
    for (const w of tokens) {
      tf.set(w, (tf.get(w) || 0) + 1);
    }

    const scored: [string, number][] = [];
    for (const [word, count] of tf.entries()) {
      // Favor words that appear multiple times in this chapter but not in every chapter
      const docFreq = df.get(word) || 1;
      const idf = Math.log((numDocs + 1) / (docFreq + 0.5)) + 0.5;
      const score = count * idf;
      scored.push([word, score]);
    }

    scored.sort((a, b) => b[1] - a[1]);
    return scored.slice(0, topN).map(([w]) => titleCase(w));
  });
}

function cosineSimilarity(vecA: Map<string, number>, vecB: Map<string, number>): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const v of vecA.values()) normA += v * v;
  for (const v of vecB.values()) normB += v * v;
  if (normA === 0 || normB === 0) return 0;

  for (const [k, vA] of vecA.entries()) {
    const vB = vecB.get(k);
    if (vB) dot += vA * vB;
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Pure 0%-AI TextTiling (TF-IDF Cosine Similarity) topic-shift chapterizer.
 */
export function generateTopicShiftChapters(
  transcript: TranscriptSegment[],
  duration: number
): Chapter[] {
  if (transcript.length === 0) {
    return generateIntervalChapters(transcript, duration, 10);
  }

  // Aim for ~1 chapter every 4-8 minutes, clamped between 3 and 24 chapters
  const totalDuration = Math.max(
    duration,
    transcript[transcript.length - 1]?.end || 60
  );

  if (totalDuration < 240) {
    // Under 4 minutes: single or 2 chapters
    const texts = [transcript.map((s) => s.text).join(' ')];
    const [kws] = extractKeywordsPerChapter(texts, 4);
    return [
      {
        id: 'ch-1',
        title: kws.length ? `Overview: ${kws.slice(0, 3).join(', ')}` : 'Full Video',
        start: 0,
        end: totalDuration,
        source: 'topic-shift',
        keywords: kws,
        notes: '',
      },
    ];
  }

  // 1. Group transcript into ~45-second blocks
  const blockSeconds = totalDuration > 3600 ? 60 : 45;
  const numBlocks = Math.max(2, Math.ceil(totalDuration / blockSeconds));
  const blocks: { start: number; end: number; tokens: string[] }[] = [];

  for (let i = 0; i < numBlocks; i++) {
    const bStart = i * blockSeconds;
    const bEnd = Math.min((i + 1) * blockSeconds, totalDuration);
    const segs = transcript.filter((s) => s.start >= bStart && s.start < bEnd);
    const tokens = tokenize(segs.map((s) => s.text).join(' '));
    blocks.push({ start: bStart, end: bEnd, tokens });
  }

  // 2. Compute IDF across blocks
  const df = new Map<string, number>();
  for (const b of blocks) {
    for (const w of new Set(b.tokens)) {
      df.set(w, (df.get(w) || 0) + 1);
    }
  }

  const buildWindowVector = (from: number, to: number): Map<string, number> => {
    const vec = new Map<string, number>();
    for (let i = Math.max(0, from); i < Math.min(blocks.length, to); i++) {
      for (const w of blocks[i].tokens) {
        const idf = Math.log((blocks.length + 1) / ((df.get(w) || 1) + 0.5)) + 1;
        vec.set(w, (vec.get(w) || 0) + idf);
      }
    }
    return vec;
  };

  // 3. Sliding window similarity at each boundary i (between block i-1 and block i)
  const windowSize = 3;
  const similarities: number[] = [];
  for (let i = 1; i < blocks.length; i++) {
    const left = buildWindowVector(i - windowSize, i);
    const right = buildWindowVector(i, i + windowSize);
    similarities.push(cosineSimilarity(left, right));
  }

  // 4. Compute TextTiling depth scores at each valley
  const depths: { blockIndex: number; depth: number }[] = [];
  for (let i = 0; i < similarities.length; i++) {
    let leftPeak = similarities[i];
    for (let l = i - 1; l >= 0; l--) {
      if (similarities[l] >= leftPeak) leftPeak = similarities[l];
      else break;
    }
    let rightPeak = similarities[i];
    for (let r = i + 1; r < similarities.length; r++) {
      if (similarities[r] >= rightPeak) rightPeak = similarities[r];
      else break;
    }
    const depth = (leftPeak - similarities[i]) + (rightPeak - similarities[i]);
    depths.push({ blockIndex: i + 1, depth });
  }

  // 5. Pick top topic boundaries spaced at least minGapBlocks apart
  const targetChapters = Math.min(20, Math.max(3, Math.round(totalDuration / 360)));
  const minGapBlocks = Math.max(2, Math.floor(blocks.length / (targetChapters * 1.8)));

  const sortedDepths = [...depths].sort((a, b) => b.depth - a.depth);
  const chosenBoundaries: number[] = [];

  for (const candidate of sortedDepths) {
    if (chosenBoundaries.length >= targetChapters - 1) break;
    if (candidate.blockIndex < minGapBlocks || candidate.blockIndex > blocks.length - minGapBlocks) {
      continue;
    }
    const tooClose = chosenBoundaries.some(
      (b) => Math.abs(b - candidate.blockIndex) < minGapBlocks
    );
    if (!tooClose) {
      chosenBoundaries.push(candidate.blockIndex);
    }
  }

  chosenBoundaries.sort((a, b) => a - b);

  // Build chapter ranges
  const boundaries = [0, ...chosenBoundaries.map((idx) => blocks[idx].start), totalDuration];
  const rawChapters = [];
  const chapterTexts: string[] = [];

  for (let i = 0; i < boundaries.length - 1; i++) {
    const start = boundaries[i];
    const end = boundaries[i + 1];
    const text = transcript
      .filter((s) => s.start >= start && s.start < end)
      .map((s) => s.text)
      .join(' ');
    chapterTexts.push(text);
    rawChapters.push({ start, end });
  }

  const allKeywords = extractKeywordsPerChapter(chapterTexts, 5);

  return rawChapters.map((ch, idx) => {
    const kws = allKeywords[idx] || [];
    const title =
      kws.length > 0
        ? kws.slice(0, 3).join(' · ')
        : `Section ${idx + 1}`;
    return {
      id: `ch-${idx + 1}-${Math.round(ch.start)}`,
      title,
      start: ch.start,
      end: ch.end,
      source: 'topic-shift',
      keywords: kws,
      notes: '',
    };
  });
}

/**
 * Fixed-interval chapterizer (every N minutes) with TF-IDF keyword titles.
 */
export function generateIntervalChapters(
  transcript: TranscriptSegment[],
  duration: number,
  minutes: number
): Chapter[] {
  const intervalSec = minutes * 60;
  const totalDuration = Math.max(
    duration,
    transcript[transcript.length - 1]?.end || intervalSec
  );
  const count = Math.max(1, Math.ceil(totalDuration / intervalSec));
  const ranges: { start: number; end: number }[] = [];
  const texts: string[] = [];

  for (let i = 0; i < count; i++) {
    const start = i * intervalSec;
    const end = Math.min((i + 1) * intervalSec, totalDuration);
    ranges.push({ start, end });
    texts.push(
      transcript
        .filter((s) => s.start >= start && s.start < end)
        .map((s) => s.text)
        .join(' ')
    );
  }

  const allKeywords = extractKeywordsPerChapter(texts, 5);

  return ranges.map((r, idx) => {
    const kws = allKeywords[idx] || [];
    return {
      id: `ch-int-${idx + 1}-${Math.round(r.start)}`,
      title: kws.length ? `Part ${idx + 1}: ${kws.slice(0, 3).join(', ')}` : `Part ${idx + 1}`,
      start: r.start,
      end: r.end,
      source: 'interval',
      keywords: kws,
      notes: '',
    };
  });
}

/**
 * Hydrate creator YouTube chapters with extracted TF-IDF keywords.
 */
export function buildCreatorChapters(
  creatorChapters: { title: string; start: number; end: number }[],
  transcript: TranscriptSegment[]
): Chapter[] {
  const texts = creatorChapters.map((ch) =>
    transcript
      .filter((s) => s.start >= ch.start && s.start < ch.end)
      .map((s) => s.text)
      .join(' ')
  );
  const allKeywords = extractKeywordsPerChapter(texts, 5);

  return creatorChapters.map((ch, idx) => ({
    id: `ch-yt-${idx + 1}-${Math.round(ch.start)}`,
    title: ch.title,
    start: ch.start,
    end: ch.end,
    source: 'creator',
    keywords: allKeywords[idx] || [],
    notes: '',
  }));
}

/**
 * Group transcript segments into clean readable paragraphs (~45-60 words each)
 * for handwritten notebook rendering.
 */
export function formatTranscriptParagraphs(
  segments: TranscriptSegment[]
): { start: number; text: string }[] {
  if (segments.length === 0) return [];

  const paragraphs: { start: number; text: string }[] = [];
  let currentStart = segments[0].start;
  let currentWords: string[] = [];

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const clean = seg.text.replace(/\s+/g, ' ').trim();
    if (!clean) continue;

    if (currentWords.length === 0) {
      currentStart = seg.start;
    }

    currentWords.push(clean);
    const wordCount = currentWords.join(' ').split(/\s+/).length;
    const endsSentence = /[.!?]$/.test(clean);
    const longPause =
      i + 1 < segments.length && segments[i + 1].start - seg.end > 2.5;

    if ((wordCount >= 45 && endsSentence) || wordCount >= 75 || longPause) {
      let para = currentWords.join(' ').replace(/\s+/g, ' ').trim();
      if (para) {
        para = para.charAt(0).toUpperCase() + para.slice(1);
        if (!/[.!?]$/.test(para)) para += '.';
        paragraphs.push({ start: currentStart, text: para });
      }
      currentWords = [];
    }
  }

  if (currentWords.length > 0) {
    let para = currentWords.join(' ').replace(/\s+/g, ' ').trim();
    if (para) {
      para = para.charAt(0).toUpperCase() + para.slice(1);
      if (!/[.!?]$/.test(para)) para += '.';
      paragraphs.push({ start: currentStart, text: para });
    }
  }

  return paragraphs;
}
