import { app, BrowserWindow, dialog, ipcMain, session, shell } from 'electron';
import fs from 'fs';
import http from 'http';
import path from 'path';
import {
  buildCreatorChapters,
  generateIntervalChapters,
  generateTopicShiftChapters,
} from './chapterizer';
import { buildHandwrittenHtml, exportHandwrittenPdf } from './pdfGenerator';
import { deleteProject, loadLibrary, upsertProject } from './storage';
import { PdfExportOptions, VideoProject } from './types';
import {
  analyzeYouTubeVideo,
  captureFramesForChapters,
  captureSingleTimestampFrame,
} from './youtube';

let mainWindow: BrowserWindow | null = null;
let staticServer: http.Server | null = null;

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
};

function startLocalRendererServer(): Promise<string> {
  return new Promise((resolve, reject) => {
    const distDir = path.join(__dirname, '../dist');
    staticServer = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const relPath = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const fullPath = path.join(distDir, relPath);
      const target = fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()
        ? fullPath
        : path.join(distDir, 'index.html');
      const ext = path.extname(target).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(target).pipe(res);
    });
    staticServer.on('error', reject);
    staticServer.listen(0, '127.0.0.1', () => {
      const addr = staticServer!.address();
      if (addr && typeof addr === 'object') {
        resolve(`http://127.0.0.1:${addr.port}`);
      } else {
        reject(new Error('Failed to start local server'));
      }
    });
  });
}

async function createWindow() {
  // Fix YouTube Error 153: ensure YouTube embed requests always carry a valid Referer header
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: ['https://*.youtube.com/*', 'https://*.youtube-nocookie.com/*'] },
    (details, callback) => {
      const headers = { ...details.requestHeaders };
      if (!headers['Referer'] || headers['Referer'].startsWith('file://')) {
        headers['Referer'] = 'https://www.youtube.com/';
      }
      callback({ requestHeaders: headers });
    }
  );

  const isMac = process.platform === 'darwin';
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1024,
    minHeight: 680,
    ...(isMac
      ? {
          titleBarStyle: 'hiddenInset',
          trafficLightPosition: { x: 16, y: 16 },
        }
      : {
          autoHideMenuBar: true,
        }),
    backgroundColor: '#0f1117',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    const localUrl = await startLocalRendererServer();
    mainWindow.loadURL(localUrl);
  }
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// ---------------- IPC Handlers ----------------

ipcMain.handle('library:load', () => loadLibrary());

ipcMain.handle('library:save', (_e, project: VideoProject) =>
  upsertProject(project)
);

ipcMain.handle('library:delete', (_e, id: string) => deleteProject(id));

ipcMain.handle('youtube:analyze', async (_e, url: string) => {
  const project = await analyzeYouTubeVideo(url);
  upsertProject(project);
  return project;
});

ipcMain.handle(
  'youtube:rechapter',
  async (_e, project: VideoProject, mode: VideoProject['chapterMode']) => {
    let chapters = project.chapters;
    if (mode === 'auto' && project.hasCreatorChapters) {
      chapters = buildCreatorChapters(project.creatorChapters, project.transcript);
    } else if (mode === 'auto' || mode === 'topic-shift') {
      chapters = generateTopicShiftChapters(project.transcript, project.duration);
    } else if (mode === 'interval-5') {
      chapters = generateIntervalChapters(project.transcript, project.duration, 5);
    } else if (mode === 'interval-10') {
      chapters = generateIntervalChapters(project.transcript, project.duration, 10);
    } else if (mode === 'interval-15') {
      chapters = generateIntervalChapters(project.transcript, project.duration, 15);
    }

    // Re-assign any captured frames to the new chapters by timestamp
    const remappedFrames = project.frames.map((f) => {
      const target =
        chapters.find((c) => f.timestamp >= c.start && f.timestamp < c.end) ||
        chapters[0];
      return target ? { ...f, chapterId: target.id } : f;
    });

    const updated: VideoProject = {
      ...project,
      chapterMode: mode,
      chapters,
      frames: remappedFrames,
    };
    upsertProject(updated);
    return updated;
  }
);

ipcMain.handle(
  'youtube:captureFrames',
  async (_e, project: VideoProject, framesPerChapter: number) => {
    const newFrames = await captureFramesForChapters(
      project.url,
      project.chapters,
      framesPerChapter
    );
    const updated: VideoProject = {
      ...project,
      frames: newFrames,
    };
    upsertProject(updated);
    return updated;
  }
);

ipcMain.handle(
  'youtube:captureSingleFrame',
  async (
    _e,
    project: VideoProject,
    timestamp: number,
    chapterId: string,
    caption: string
  ) => {
    const frame = await captureSingleTimestampFrame(
      project.url,
      timestamp,
      chapterId,
      caption
    );
    if (!frame) return project;
    const updated: VideoProject = {
      ...project,
      frames: [...project.frames, frame].sort((a, b) => a.timestamp - b.timestamp),
    };
    upsertProject(updated);
    return updated;
  }
);

ipcMain.handle(
  'pdf:previewHtml',
  (_e, project: VideoProject, options: PdfExportOptions) => {
    return buildHandwrittenHtml(project, options);
  }
);

ipcMain.handle(
  'pdf:export',
  async (_e, project: VideoProject, options: PdfExportOptions) => {
    const safeName = project.title
      .replace(/[^a-zA-Z0-9\s-_]/g, '')
      .trim()
      .slice(0, 60);

    const { canceled, filePath } = await dialog.showSaveDialog({
      title: 'Save Handwritten Study Notes PDF',
      defaultPath: path.join(
        app.getPath('downloads'),
        `${safeName || 'study-notes'}_handwritten.pdf`
      ),
      filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
    });

    if (canceled || !filePath) {
      return { canceled: true };
    }

    await exportHandwrittenPdf(project, options, filePath);
    shell.showItemInFolder(filePath);
    return { canceled: false, filePath };
  }
);

ipcMain.handle('shell:reveal', (_e, filePath: string) => {
  shell.showItemInFolder(filePath);
});
