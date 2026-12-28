import { app } from 'electron';
import fs from 'fs';
import path from 'path';
import { VideoProject } from './types';

function getLibraryPath(): string {
  const dir = path.join(app.getPath('userData'), 'InkTubeData');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return path.join(dir, 'library.json');
}

export function loadLibrary(): VideoProject[] {
  const filePath = getLibraryPath();
  if (!fs.existsSync(filePath)) return [];
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLibrary(projects: VideoProject[]): void {
  const filePath = getLibraryPath();
  fs.writeFileSync(filePath, JSON.stringify(projects, null, 2), 'utf-8');
}

export function upsertProject(project: VideoProject): VideoProject[] {
  const list = loadLibrary();
  const idx = list.findIndex((p) => p.id === project.id);
  if (idx >= 0) {
    list[idx] = project;
  } else {
    list.unshift(project);
  }
  saveLibrary(list);
  return list;
}

export function deleteProject(id: string): VideoProject[] {
  const list = loadLibrary().filter((p) => p.id !== id);
  saveLibrary(list);
  return list;
}
