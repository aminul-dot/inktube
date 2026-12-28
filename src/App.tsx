import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Camera,
  Check,
  Edit3,
  FileDown,
  Image as ImageIcon,
  Loader2,
  Plus,
  Search,
  Star,
  Trash2,
  Youtube,
} from 'lucide-react';
import { HandwrittenModal } from './components/HandwrittenModal';
import { Chapter, fmtTime, VideoProject } from './types';

export function App() {
  const [library, setLibrary] = useState<VideoProject[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeChapterId, setActiveChapterId] = useState<string | null>(null);

  const [urlInput, setUrlInput] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [playerStart, setPlayerStart] = useState<number>(0);
  const [playerKey, setPlayerKey] = useState<number>(0);

  const [searchQuery, setSearchQuery] = useState('');
  const [showAllTranscript, setShowAllTranscript] = useState(false);
  const [editingChapterId, setEditingChapterId] = useState<string | null>(null);
  const [editTitleVal, setEditTitleVal] = useState('');

  const [showPdfModal, setShowPdfModal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 4000);
  };

  useEffect(() => {
    window.inktube.loadLibrary().then((items) => {
      setLibrary(items);
      if (items.length > 0) {
        setActiveId(items[0].id);
        setActiveChapterId(items[0].chapters[0]?.id || null);
      }
    });
  }, []);

  const activeProject = useMemo(
    () => library.find((p) => p.id === activeId) || null,
    [library, activeId]
  );

  const activeChapter: Chapter | null = useMemo(() => {
    if (!activeProject) return null;
    return (
      activeProject.chapters.find((c) => c.id === activeChapterId) ||
      activeProject.chapters[0] ||
      null
    );
  }, [activeProject, activeChapterId]);

  const persistProject = async (updated: VideoProject) => {
    const nextLib = await window.inktube.saveProject(updated);
    setLibrary(nextLib);
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) return;

    setAnalyzing(true);
    try {
      const project = await window.inktube.analyzeVideo(trimmed);
      const nextLib = await window.inktube.loadLibrary();
      setLibrary(nextLib);
      setActiveId(project.id);
      setActiveChapterId(project.chapters[0]?.id || null);
      setPlayerStart(0);
      setPlayerKey((k) => k + 1);
      setUrlInput('');
      showToast(
        project.hasCreatorChapters
          ? `Loaded ${project.chapters.length} YouTube chapters & ${project.transcript.length} transcript lines!`
          : `Auto-divided into ${project.chapters.length} topic-shift chapters (0% AI)!`
      );
    } catch (err: any) {
      showToast(`Error: ${err?.message || 'Could not analyze YouTube link'}`);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleDeleteProject = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const nextLib = await window.inktube.deleteProject(id);
    setLibrary(nextLib);
    if (activeId === id) {
      const next = nextLib[0] || null;
      setActiveId(next?.id || null);
      setActiveChapterId(next?.chapters[0]?.id || null);
    }
  };

  const seekTo = (sec: number) => {
    setPlayerStart(Math.max(0, Math.floor(sec)));
    setPlayerKey((k) => k + 1);
  };

  const handleRechapter = async (mode: VideoProject['chapterMode']) => {
    if (!activeProject) return;
    const updated = await window.inktube.rechapter(activeProject, mode);
    const nextLib = await window.inktube.loadLibrary();
    setLibrary(nextLib);
    setActiveChapterId(updated.chapters[0]?.id || null);
    showToast(`Re-divided into ${updated.chapters.length} chapters!`);
  };

  const handleCaptureDiagrams = async () => {
    if (!activeProject) return;
    setCapturing(true);
    try {
      const updated = await window.inktube.captureAllFrames(activeProject, 1);
      const nextLib = await window.inktube.loadLibrary();
      setLibrary(nextLib);
      showToast(
        `Captured ${updated.frames.length} video diagrams/slides across chapters!`
      );
    } catch (err: any) {
      showToast(`Capture error: ${err?.message || 'Failed to capture frames'}`);
    } finally {
      setCapturing(false);
    }
  };

  const handleCaptureAtTimestamp = async (sec: number) => {
    if (!activeProject || !activeChapter) return;
    setCapturing(true);
    try {
      await window.inktube.captureSingleFrame(
        activeProject,
        sec,
        activeChapter.id,
        activeChapter.title
      );
      const nextLib = await window.inktube.loadLibrary();
      setLibrary(nextLib);
      showToast(`Captured diagram at ${fmtTime(sec)}!`);
    } catch (err: any) {
      showToast(`Capture failed: ${err?.message || 'Error'}`);
    } finally {
      setCapturing(false);
    }
  };

  const handleDeleteFrame = async (frameId: string) => {
    if (!activeProject) return;
    const updated: VideoProject = {
      ...activeProject,
      frames: activeProject.frames.filter((f) => f.id !== frameId),
    };
    await persistProject(updated);
  };

  const toggleHighlight = async (segId: string) => {
    if (!activeProject) return;
    const updated: VideoProject = {
      ...activeProject,
      transcript: activeProject.transcript.map((s) =>
        s.id === segId ? { ...s, highlighted: !s.highlighted } : s
      ),
    };
    await persistProject(updated);
  };

  const saveChapterTitle = async (chapterId: string) => {
    if (!activeProject) return;
    const trimmed = editTitleVal.trim();
    if (trimmed) {
      const updated: VideoProject = {
        ...activeProject,
        chapters: activeProject.chapters.map((c) =>
          c.id === chapterId ? { ...c, title: trimmed } : c
        ),
      };
      await persistProject(updated);
    }
    setEditingChapterId(null);
  };

  const updateChapterNote = async (chapterId: string, notes: string) => {
    if (!activeProject) return;
    const updated: VideoProject = {
      ...activeProject,
      chapters: activeProject.chapters.map((c) =>
        c.id === chapterId ? { ...c, notes } : c
      ),
    };
    setLibrary((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    await window.inktube.saveProject(updated);
  };

  const visibleSegments = useMemo(() => {
    if (!activeProject) return [];
    let segs = activeProject.transcript;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return segs.filter((s) => s.text.toLowerCase().includes(q));
    }
    if (!showAllTranscript && activeChapter) {
      return segs.filter(
        (s) => s.start >= activeChapter.start && s.start < activeChapter.end
      );
    }
    return segs;
  }, [activeProject, activeChapter, searchQuery, showAllTranscript]);

  const activeFrames = useMemo(() => {
    if (!activeProject || !activeChapter) return [];
    return activeProject.frames.filter((f) => f.chapterId === activeChapter.id);
  }, [activeProject, activeChapter]);

  return (
    <div className="app-shell">
      {/* Top Bar */}
      <header className="topbar">
        <div className="brand">
          <BookOpen size={18} color="#818cf8" />
          <span>InkTube</span>
          <span className="brand-badge">0% AI · $0</span>
        </div>

        <form className="url-form" onSubmit={handleAnalyze}>
          <input
            className="url-input"
            type="text"
            placeholder="Paste any YouTube lecture / educational video URL..."
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            disabled={analyzing}
          />
          <button
            className="btn btn-primary"
            type="submit"
            disabled={analyzing || !urlInput.trim()}
          >
            {analyzing ? (
              <>
                <Loader2 size={14} className="spin" /> Analyzing...
              </>
            ) : (
              <>
                <Plus size={14} /> Add Video
              </>
            )}
          </button>
        </form>

        {activeProject && (
          <div className="topbar-actions">
            <button
              className="btn btn-secondary"
              onClick={handleCaptureDiagrams}
              disabled={capturing}
              title="Auto-capture slides, whiteboards & diagrams from every chapter using ffmpeg"
            >
              {capturing ? (
                <>
                  <Loader2 size={14} className="spin" /> Capturing...
                </>
              ) : (
                <>
                  <Camera size={14} /> Capture Diagrams ({activeProject.frames.length})
                </>
              )}
            </button>

            <button
              className="btn btn-amber"
              onClick={() => setShowPdfModal(true)}
            >
              <FileDown size={14} /> Download Handwritten Notes
            </button>
          </div>
        )}
      </header>

      <div className="workspace">
        {/* Left Sidebar: Saved Library */}
        <aside className="sidebar">
          <div className="sidebar-header">
            <span>Study Library</span>
            <span>{library.length}</span>
          </div>
          <div className="library-list">
            {library.length === 0 ? (
              <div
                style={{
                  fontSize: 12,
                  color: 'var(--muted)',
                  padding: '12px 6px',
                  lineHeight: 1.5,
                }}
              >
                Videos you analyze are saved here locally so you can revisit any
                chapter anytime.
              </div>
            ) : (
              library.map((item) => (
                <div
                  key={item.id}
                  className={`lib-card ${item.id === activeId ? 'active' : ''}`}
                  onClick={() => {
                    setActiveId(item.id);
                    setActiveChapterId(item.chapters[0]?.id || null);
                    setPlayerStart(0);
                    setPlayerKey((k) => k + 1);
                  }}
                >
                  <button
                    className="lib-del"
                    title="Remove from library"
                    onClick={(e) => handleDeleteProject(e, item.id)}
                  >
                    <Trash2 size={12} />
                  </button>
                  <div className="lib-thumb-wrap">
                    <img src={item.thumbnail} alt={item.title} />
                    <span className="lib-duration">{fmtTime(item.duration)}</span>
                  </div>
                  <div className="lib-title">{item.title}</div>
                  <div className="lib-meta">
                    <span>{item.chapters.length} chapters</span>
                    <span>{item.frames.length} slides</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>

        {/* Main Workspace */}
        {!activeProject ? (
          <div className="empty-state">
            <div className="empty-icon">
              <Youtube size={32} />
            </div>
            <h2>Turn Long YouTube Lectures into Chapters & Handwritten Notes</h2>
            <p>
              Paste a YouTube link above to automatically divide the video into
              easy-to-revisit chapters, capture slides & diagrams, and export a
              handwritten notebook PDF — 100% locally with zero AI fees.
            </p>
            <div className="feature-pills">
              <span className="feature-pill">Creator + Topic-Shift Chapters</span>
              <span className="feature-pill">1-Click Timestamp Jump</span>
              <span className="feature-pill">Auto Slide & Diagram Capture</span>
              <span className="feature-pill">Handwritten Notebook PDF</span>
            </div>
          </div>
        ) : (
          <div className="main-content">
            {/* Center Column: Video Player + Chapters */}
            <section className="center-pane">
              <div className="player-wrap">
                <iframe
                  key={`${activeProject.id}-${playerKey}`}
                  src={`https://www.youtube.com/embed/${activeProject.id}?start=${playerStart}&autoplay=${
                    playerKey > 0 ? 1 : 0
                  }&rel=0&enablejsapi=1`}
                  title={activeProject.title}
                  referrerPolicy="strict-origin-when-cross-origin"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>

              <div className="chapters-toolbar">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <strong style={{ fontSize: 13 }}>
                    Chapters ({activeProject.chapters.length})
                  </strong>
                  <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                    {activeProject.hasCreatorChapters &&
                    activeProject.chapterMode === 'auto'
                      ? 'Creator Chapters'
                      : '0% AI Auto-Split'}
                  </span>
                </div>

                <select
                  className="select-sm"
                  value={activeProject.chapterMode}
                  onChange={(e) =>
                    handleRechapter(
                      e.target.value as VideoProject['chapterMode']
                    )
                  }
                >
                  <option value="auto">
                    {activeProject.hasCreatorChapters
                      ? 'Auto (Creator Chapters)'
                      : 'Auto (Topic-Shift)'}
                  </option>
                  <option value="topic-shift">Topic-Shift (TF-IDF)</option>
                  <option value="interval-5">Every 5 Minutes</option>
                  <option value="interval-10">Every 10 Minutes</option>
                  <option value="interval-15">Every 15 Minutes</option>
                </select>
              </div>

              <div className="chapters-list">
                {activeProject.chapters.map((ch, idx) => {
                  const isActive = activeChapter?.id === ch.id;
                  const isEditing = editingChapterId === ch.id;
                  const chFrameCount = activeProject.frames.filter(
                    (f) => f.chapterId === ch.id
                  ).length;

                  return (
                    <div
                      key={ch.id}
                      className={`chapter-card ${isActive ? 'active' : ''}`}
                      onClick={() => {
                        setActiveChapterId(ch.id);
                        setShowAllTranscript(false);
                        seekTo(ch.start);
                      }}
                    >
                      <div className="ch-top">
                        <span className="ch-ts">{fmtTime(ch.start)}</span>
                        {isEditing ? (
                          <div
                            style={{
                              flex: 1,
                              display: 'flex',
                              gap: 4,
                            }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              className="ch-edit-input"
                              value={editTitleVal}
                              autoFocus
                              onChange={(e) => setEditTitleVal(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') saveChapterTitle(ch.id);
                                if (e.key === 'Escape')
                                  setEditingChapterId(null);
                              }}
                            />
                            <button
                              className="btn btn-primary"
                              style={{ padding: '4px 8px' }}
                              onClick={() => saveChapterTitle(ch.id)}
                            >
                              <Check size={13} />
                            </button>
                          </div>
                        ) : (
                          <>
                            <span className="ch-title">
                              {idx + 1}. {ch.title}
                            </span>
                            {chFrameCount > 0 && (
                              <span
                                style={{
                                  fontSize: 11,
                                  color: '#34d399',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 3,
                                }}
                              >
                                <ImageIcon size={12} /> {chFrameCount}
                              </span>
                            )}
                            <button
                              className="btn btn-ghost"
                              title="Rename chapter"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingChapterId(ch.id);
                                setEditTitleVal(ch.title);
                              }}
                            >
                              <Edit3 size={12} />
                            </button>
                          </>
                        )}
                      </div>

                      {ch.keywords.length > 0 && (
                        <div className="ch-keywords">
                          {ch.keywords.slice(0, 4).map((kw) => (
                            <span key={kw} className="kw-chip">
                              #{kw}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Right Column: Active Chapter Notes, Diagrams & Transcript */}
            <section className="right-pane">
              <div className="right-header">
                <div className="right-title-row">
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 11,
                        color: 'var(--muted)',
                        marginBottom: 2,
                      }}
                    >
                      {showAllTranscript
                        ? 'Full Video Transcript'
                        : activeChapter
                        ? `Chapter · ${fmtTime(activeChapter.start)} – ${fmtTime(
                            activeChapter.end
                          )}`
                        : 'Transcript'}
                    </div>
                    <strong
                      style={{
                        fontSize: 14,
                        display: 'block',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {showAllTranscript
                        ? activeProject.title
                        : activeChapter?.title || activeProject.title}
                    </strong>
                  </div>

                  <button
                    className="btn btn-secondary"
                    style={{ padding: '5px 10px', fontSize: 11.5 }}
                    onClick={() => setShowAllTranscript((v) => !v)}
                  >
                    {showAllTranscript ? 'Chapter Only' : 'Show Full Transcript'}
                  </button>
                </div>

                <div className="search-box">
                  <Search size={14} color="var(--muted)" />
                  <input
                    type="text"
                    placeholder="Search transcript keywords across the whole video..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  {searchQuery && (
                    <button
                      className="btn btn-ghost"
                      style={{ padding: '2px 6px', fontSize: 11 }}
                      onClick={() => setSearchQuery('')}
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Personal Study Note for active chapter */}
              {activeChapter && !showAllTranscript && !searchQuery && (
                <div className="chapter-note-box">
                  <textarea
                    placeholder="Add your own study notes for this chapter (included as a sticky note in your Handwritten PDF)..."
                    value={activeChapter.notes}
                    onChange={(e) =>
                      updateChapterNote(activeChapter.id, e.target.value)
                    }
                  />
                </div>
              )}

              {/* Captured Slides / Diagrams for active chapter */}
              {activeFrames.length > 0 && !searchQuery && (
                <div className="diagrams-strip">
                  {activeFrames.map((frame) => (
                    <div key={frame.id} className="frame-thumb">
                      <img
                        src={frame.dataUrl}
                        alt={frame.caption || 'Captured slide'}
                        onClick={() => seekTo(frame.timestamp)}
                        title={`Jump to ${fmtTime(frame.timestamp)}`}
                      />
                      <div className="frame-footer">
                        <span>@ {fmtTime(frame.timestamp)}</span>
                        <button
                          className="btn btn-ghost"
                          style={{ padding: 2 }}
                          title="Remove diagram"
                          onClick={() => handleDeleteFrame(frame.id)}
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Transcript Lines */}
              <div className="transcript-scroll">
                {visibleSegments.length === 0 ? (
                  <div
                    style={{
                      color: 'var(--muted)',
                      fontSize: 13,
                      textAlign: 'center',
                      marginTop: 40,
                    }}
                  >
                    {activeProject.transcript.length === 0
                      ? 'No captions were available for this video.'
                      : 'No matching transcript lines found.'}
                  </div>
                ) : (
                  visibleSegments.map((seg) => (
                    <div
                      key={seg.id}
                      className={`seg-row ${seg.highlighted ? 'highlighted' : ''}`}
                    >
                      <span
                        className="seg-ts"
                        onClick={() => seekTo(seg.start)}
                        title="Jump to timestamp"
                      >
                        {fmtTime(seg.start)}
                      </span>
                      <span
                        className="seg-text"
                        onClick={() => seekTo(seg.start)}
                      >
                        {seg.text}
                      </span>
                      <button
                        className="btn btn-ghost"
                        title="Capture video diagram at this moment"
                        onClick={() => handleCaptureAtTimestamp(seg.start)}
                        disabled={capturing}
                      >
                        <Camera size={13} />
                      </button>
                      <button
                        className="btn btn-ghost"
                        title="Highlight in Handwritten PDF"
                        onClick={() => toggleHighlight(seg.id)}
                      >
                        <Star
                          size={13}
                          color={seg.highlighted ? '#f59e0b' : 'currentColor'}
                          fill={seg.highlighted ? '#f59e0b' : 'none'}
                        />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        )}
      </div>

      {showPdfModal && activeProject && (
        <HandwrittenModal
          project={activeProject}
          onClose={() => setShowPdfModal(false)}
          onExported={(fp) =>
            showToast(`Saved Handwritten Notes PDF to ${fp.split('/').pop()}!`)
          }
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
