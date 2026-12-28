// InkTube 0%-AI Chapterizer & Notebook Engine (Shared by Popup & Notebook Viewer)

const STOPWORDS = new Set([
  'a','about','above','after','again','against','all','am','an','and','any','are','as','at',
  'be','because','been','before','being','below','between','both','but','by','can','cannot',
  'could','did','do','does','doing','down','during','each','few','for','from','further','had',
  'has','have','having','he','her','here','hers','herself','him','himself','his','how','i',
  'if','in','into','is','it','its','itself','just','like','me','more','most','my','myself',
  'no','nor','not','now','of','off','on','once','only','or','other','our','ours','out','over',
  'own','same','she','should','so','some','such','than','that','the','their','theirs','them',
  'then','there','these','they','this','those','through','to','too','under','until','up','very',
  'was','we','were','what','when','where','which','while','who','whom','why','will','with',
  'would','you','your','yours','yeah','yes','okay','ok','um','uh','actually','basically',
  'really','right','going','gonna','wanna','know','think','see','look','make','get','got',
  'one','two','thing','things','way','also','well','let','us','say','said','kind','sort',
  'lot','much','many','even','still','back','take','come','want','need','use','using','used',
  'good','great','time','first','next','something','anything','every','people','video','today',
  'guys','welcome','channel','talk','talking','show','mean','means','call','called','part',
  'point','example','simply','probably','maybe','little','bit','pretty','quite','almost',
  'already','always','never','dont','doesnt','didnt','cant','wont','isnt','thats','theres',
  'whats','youre','theyre','ive','youve','weve','ill','lets'
]);

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function tokenize(text) {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w) && !/^\d+$/.test(w));
}

function titleCase(w) {
  return w.charAt(0).toUpperCase() + w.slice(1);
}

function extractKeywordsPerChapter(chapterTexts, topN = 4) {
  const docTokens = chapterTexts.map((t) => tokenize(t));
  const numDocs = Math.max(docTokens.length, 1);
  const df = new Map();
  for (const tokens of docTokens) {
    for (const w of new Set(tokens)) df.set(w, (df.get(w) || 0) + 1);
  }
  return docTokens.map((tokens) => {
    const tf = new Map();
    for (const w of tokens) tf.set(w, (tf.get(w) || 0) + 1);
    const scored = [];
    for (const [word, count] of tf.entries()) {
      const idf = Math.log((numDocs + 1) / ((df.get(word) || 1) + 0.5)) + 0.5;
      scored.push([word, count * idf]);
    }
    scored.sort((a, b) => b[1] - a[1]);
    return scored.slice(0, topN).map(([w]) => titleCase(w));
  });
}

function cosineSim(a, b) {
  let dot = 0, na = 0, nb = 0;
  for (const v of a.values()) na += v * v;
  for (const v of b.values()) nb += v * v;
  if (!na || !nb) return 0;
  for (const [k, va] of a.entries()) {
    const vb = b.get(k);
    if (vb) dot += va * vb;
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

function generateIntervalChapters(transcript, duration, minutes) {
  const intervalSec = minutes * 60;
  const total = Math.max(duration || 0, transcript[transcript.length - 1]?.end || intervalSec);
  const count = Math.max(1, Math.ceil(total / intervalSec));
  const ranges = [];
  const texts = [];
  for (let i = 0; i < count; i++) {
    const start = i * intervalSec;
    const end = Math.min((i + 1) * intervalSec, total);
    ranges.push({ start, end });
    texts.push(transcript.filter((s) => s.start >= start && s.start < end).map((s) => s.text).join(' '));
  }
  const kws = extractKeywordsPerChapter(texts, 4);
  return ranges.map((r, idx) => ({
    id: `ch-int-${idx + 1}`,
    title: kws[idx].length ? `Part ${idx + 1}: ${kws[idx].slice(0, 3).join(', ')}` : `Part ${idx + 1}`,
    start: r.start,
    end: r.end,
    keywords: kws[idx],
    notes: '',
  }));
}

function generateTopicShiftChapters(transcript, duration) {
  const total = Math.max(duration || 0, transcript[transcript.length - 1]?.end || 60);
  if (transcript.length === 0) return generateIntervalChapters(transcript, total, 10);
  if (total < 240) {
    const [kws] = extractKeywordsPerChapter([transcript.map((s) => s.text).join(' ')], 4);
    return [{
      id: 'ch-1',
      title: kws.length ? `Overview: ${kws.slice(0, 3).join(', ')}` : 'Full Video',
      start: 0,
      end: total,
      keywords: kws,
      notes: '',
    }];
  }

  const blockSec = total > 3600 ? 60 : 45;
  const numBlocks = Math.max(2, Math.ceil(total / blockSec));
  const blocks = [];
  for (let i = 0; i < numBlocks; i++) {
    const bStart = i * blockSec;
    const bEnd = Math.min((i + 1) * blockSec, total);
    const txt = transcript.filter((s) => s.start >= bStart && s.start < bEnd).map((s) => s.text).join(' ');
    blocks.push({ start: bStart, end: bEnd, tokens: tokenize(txt) });
  }

  const df = new Map();
  for (const b of blocks) for (const w of new Set(b.tokens)) df.set(w, (df.get(w) || 0) + 1);

  const vec = (from, to) => {
    const m = new Map();
    for (let i = Math.max(0, from); i < Math.min(blocks.length, to); i++) {
      for (const w of blocks[i].tokens) {
        const idf = Math.log((blocks.length + 1) / ((df.get(w) || 1) + 0.5)) + 1;
        m.set(w, (m.get(w) || 0) + idf);
      }
    }
    return m;
  };

  const sims = [];
  for (let i = 1; i < blocks.length; i++) sims.push(cosineSim(vec(i - 3, i), vec(i, i + 3)));

  const depths = sims.map((sim, i) => {
    let lp = sim, rp = sim;
    for (let l = i - 1; l >= 0 && sims[l] >= lp; l--) lp = sims[l];
    for (let r = i + 1; r < sims.length && sims[r] >= rp; r++) rp = sims[r];
    return { blockIndex: i + 1, depth: (lp - sim) + (rp - sim) };
  });

  const target = Math.min(20, Math.max(3, Math.round(total / 360)));
  const minGap = Math.max(2, Math.floor(blocks.length / (target * 1.8)));
  depths.sort((a, b) => b.depth - a.depth);
  const chosen = [];
  for (const c of depths) {
    if (chosen.length >= target - 1) break;
    if (c.blockIndex < minGap || c.blockIndex > blocks.length - minGap) continue;
    if (chosen.every((b) => Math.abs(b - c.blockIndex) >= minGap)) chosen.push(c.blockIndex);
  }
  chosen.sort((a, b) => a - b);

  const bounds = [0, ...chosen.map((idx) => blocks[idx].start), total];
  const texts = [];
  const raw = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    const start = bounds[i], end = bounds[i + 1];
    raw.push({ start, end });
    texts.push(transcript.filter((s) => s.start >= start && s.start < end).map((s) => s.text).join(' '));
  }
  const allKws = extractKeywordsPerChapter(texts, 4);
  return raw.map((ch, idx) => ({
    id: `ch-ts-${idx + 1}`,
    title: allKws[idx].length ? allKws[idx].slice(0, 3).join(' · ') : `Section ${idx + 1}`,
    start: ch.start,
    end: ch.end,
    keywords: allKws[idx],
    notes: '',
  }));
}

function buildCreatorChapters(creatorChapters, transcript) {
  const texts = creatorChapters.map((ch) =>
    transcript.filter((s) => s.start >= ch.start && s.start < ch.end).map((s) => s.text).join(' ')
  );
  const allKws = extractKeywordsPerChapter(texts, 4);
  return creatorChapters.map((ch, idx) => ({
    id: `ch-yt-${idx + 1}`,
    title: ch.title,
    start: ch.start,
    end: ch.end,
    keywords: allKws[idx] || [],
    notes: '',
  }));
}

function formatTranscriptParagraphs(segments) {
  if (!segments || segments.length === 0) return [];
  const paras = [];
  let curStart = segments[0].start;
  let curWords = [];
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const clean = (seg.text || '').replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    if (curWords.length === 0) curStart = seg.start;
    curWords.push(clean);
    const wc = curWords.join(' ').split(/\s+/).length;
    const ends = /[.!?]$/.test(clean);
    const pause = i + 1 < segments.length && segments[i + 1].start - seg.end > 2.5;
    if ((wc >= 45 && ends) || wc >= 75 || pause) {
      let p = curWords.join(' ').replace(/\s+/g, ' ').trim();
      p = p.charAt(0).toUpperCase() + p.slice(1);
      if (!/[.!?]$/.test(p)) p += '.';
      paras.push({ start: curStart, text: p });
      curWords = [];
    }
  }
  if (curWords.length > 0) {
    let p = curWords.join(' ').replace(/\s+/g, ' ').trim();
    p = p.charAt(0).toUpperCase() + p.slice(1);
    if (!/[.!?]$/.test(p)) p += '.';
    paras.push({ start: curStart, text: p });
  }
  return paras;
}
