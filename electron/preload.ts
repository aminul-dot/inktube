import { contextBridge, ipcRenderer } from 'electron';
import { PdfExportOptions, VideoProject } from './types';

contextBridge.exposeInMainWorld('inktube', {
  loadLibrary: (): Promise<VideoProject[]> => ipcRenderer.invoke('library:load'),
  saveProject: (project: VideoProject): Promise<VideoProject[]> =>
    ipcRenderer.invoke('library:save', project),
  deleteProject: (id: string): Promise<VideoProject[]> =>
    ipcRenderer.invoke('library:delete', id),

  analyzeVideo: (url: string): Promise<VideoProject> =>
    ipcRenderer.invoke('youtube:analyze', url),
  rechapter: (
    project: VideoProject,
    mode: VideoProject['chapterMode']
  ): Promise<VideoProject> => ipcRenderer.invoke('youtube:rechapter', project, mode),

  captureAllFrames: (
    project: VideoProject,
    framesPerChapter: number
  ): Promise<VideoProject> =>
    ipcRenderer.invoke('youtube:captureFrames', project, framesPerChapter),
  captureSingleFrame: (
    project: VideoProject,
    timestamp: number,
    chapterId: string,
    caption: string
  ): Promise<VideoProject> =>
    ipcRenderer.invoke(
      'youtube:captureSingleFrame',
      project,
      timestamp,
      chapterId,
      caption
    ),

  previewHandwrittenHtml: (
    project: VideoProject,
    options: PdfExportOptions
  ): Promise<string> => ipcRenderer.invoke('pdf:previewHtml', project, options),
  exportHandwrittenPdf: (
    project: VideoProject,
    options: PdfExportOptions
  ): Promise<{ canceled: boolean; filePath?: string }> =>
    ipcRenderer.invoke('pdf:export', project, options),

  revealInFinder: (filePath: string): Promise<void> =>
    ipcRenderer.invoke('shell:reveal', filePath),
});
