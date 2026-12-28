export interface TranscriptSegment {
  id: string;
  start: number; // seconds
  end: number; // seconds
  text: string;
  highlighted?: boolean;
}

export interface CapturedFrame {
  id: string;
  timestamp: number;
  chapterId: string;
  dataUrl: string; // base64 JPEG data URL
  caption?: string;
}

export interface Chapter {
  id: string;
  title: string;
  start: number; // seconds
  end: number; // seconds
  source: 'creator' | 'topic-shift' | 'interval' | 'manual';
  keywords: string[];
  notes: string;
}

export interface VideoProject {
  id: string; // YouTube video ID
  url: string;
  title: string;
  channel: string;
  duration: number; // seconds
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
