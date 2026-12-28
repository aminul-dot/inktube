export interface TranscriptSegment {
  id: string;
  start: number;
  end: number;
  text: string;
  highlighted?: boolean;
}

export interface CapturedFrame {
  id: string;
  timestamp: number;
  chapterId: string;
  dataUrl: string;
  caption?: string;
}

export interface Chapter {
  id: string;
  title: string;
  start: number;
  end: number;
  source: 'creator' | 'topic-shift' | 'interval' | 'manual';
  keywords: string[];
  notes: string;
}

export interface VideoProject {
  id: string;
  url: string;
  title: string;
  channel: string;
  duration: number;
  thumbnail: string;
  addedAt: string;
  hasCreatorChapters: boolean;
  creatorChapters: { title: string; start: number; end: number }[];
  chapterMode: 'auto' | 'topic-shift' | 'interval-5' | 'interval-10' | 'interval-15';
  chapters: Chapter[];
  transcript: TranscriptSegment[];
  frames: CapturedFrame[];
}

export interface PdfExportOptions {
  font: 'Caveat' | 'Kalam' | 'Patrick Hand' | 'Indie Flower';
  paper: 'ruled' | 'dot-grid' | 'graph' | 'cream';
  ink: 'blue' | 'black' | 'indigo';
  imageStyle: 'sketch' | 'original' | 'polaroid';
  includeToc: boolean;
  includeKeywords: boolean;
  includeDiagrams: boolean;
  includeTranscript: boolean;
  includePersonalNotes: boolean;
}

export interface InkTubeAPI {
  loadLibrary: () => Promise<VideoProject[]>;
  saveProject: (project: VideoProject) => Promise<VideoProject[]>;
  deleteProject: (id: string) => Promise<VideoProject[]>;
  analyzeVideo: (url: string) => Promise<VideoProject>;
  rechapter: (
    project: VideoProject,
    mode: VideoProject['chapterMode']
  ) => Promise<VideoProject>;
  captureAllFrames: (
    project: VideoProject,
    framesPerChapter: number
  ) => Promise<VideoProject>;
  captureSingleFrame: (
    project: VideoProject,
    timestamp: number,
    chapterId: string,
    caption: string
  ) => Promise<VideoProject>;
  previewHandwrittenHtml: (
    project: VideoProject,
    options: PdfExportOptions
  ) => Promise<string>;
  exportHandwrittenPdf: (
    project: VideoProject,
    options: PdfExportOptions
  ) => Promise<{ canceled: boolean; filePath?: string }>;
  revealInFinder: (filePath: string) => Promise<void>;
}

declare global {
  interface Window {
    inktube: InkTubeAPI;
  }
}

export function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${m}:${String(rem).padStart(2, '0')}`;
}
