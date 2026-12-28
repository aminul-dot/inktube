import React, { useEffect, useState } from 'react';
import { Download, FolderOpen, Loader2, PenTool, X } from 'lucide-react';
import { PdfExportOptions, VideoProject } from '../types';

interface Props {
  project: VideoProject;
  onClose: () => void;
  onExported: (filePath: string) => void;
}

const DEFAULT_OPTIONS: PdfExportOptions = {
  font: 'Caveat',
  paper: 'ruled',
  ink: 'blue',
  imageStyle: 'sketch',
  includeToc: true,
  includeKeywords: true,
  includeDiagrams: true,
  includeTranscript: true,
  includePersonalNotes: true,
};

export const HandwrittenModal: React.FC<Props> = ({
  project,
  onClose,
  onExported,
}) => {
  const [options, setOptions] = useState<PdfExportOptions>(DEFAULT_OPTIONS);
  const [previewHtml, setPreviewHtml] = useState<string>('');
  const [exporting, setExporting] = useState(false);
  const [savedPath, setSavedPath] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    window.inktube.previewHandwrittenHtml(project, options).then((html) => {
      if (active) setPreviewHtml(html);
    });
    return () => {
      active = false;
    };
  }, [project, options]);

  const handleExport = async () => {
    setExporting(true);
    setExportError(null);
    try {
      const res = await window.inktube.exportHandwrittenPdf(project, options);
      if (!res.canceled && res.filePath) {
        setSavedPath(res.filePath);
        onExported(res.filePath);
      }
    } catch (err: any) {
      setExportError(err?.message || 'Failed to export PDF');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-window" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <PenTool size={18} color="#f59e0b" />
            <strong style={{ fontSize: 15 }}>
              Handwritten Study Notebook Preview & Export
            </strong>
            <span className="brand-badge">0% AI · Local PDF</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {savedPath && (
              <button
                className="btn btn-secondary"
                onClick={() => window.inktube.revealInFinder(savedPath)}
              >
                <FolderOpen size={14} /> Show in Finder
              </button>
            )}
            <button
              className="btn btn-amber"
              onClick={handleExport}
              disabled={exporting}
            >
              {exporting ? (
                <>
                  <Loader2 size={14} className="spin" /> Exporting PDF...
                </>
              ) : (
                <>
                  <Download size={14} /> Download Handwritten PDF
                </>
              )}
            </button>
            <button className="btn btn-ghost" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="modal-body">
          <div className="modal-controls">
            <div className="ctrl-group">
              <label className="ctrl-label">Handwriting Font</label>
              <select
                className="select-sm"
                value={options.font}
                onChange={(e) =>
                  setOptions({
                    ...options,
                    font: e.target.value as PdfExportOptions['font'],
                  })
                }
              >
                <option value="Caveat">Caveat (Natural Pen)</option>
                <option value="Kalam">Kalam (Neat Notebook)</option>
                <option value="Patrick Hand">Patrick Hand (Clean Print)</option>
                <option value="Indie Flower">Indie Flower (Casual)</option>
              </select>
            </div>

            <div className="ctrl-group">
              <label className="ctrl-label">Paper Style</label>
              <select
                className="select-sm"
                value={options.paper}
                onChange={(e) =>
                  setOptions({
                    ...options,
                    paper: e.target.value as PdfExportOptions['paper'],
                  })
                }
              >
                <option value="ruled">Ruled Notebook (Blue + Margin)</option>
                <option value="dot-grid">Dot Grid Journal</option>
                <option value="graph">Graph / Engineering Paper</option>
                <option value="cream">Warm Cream Paper</option>
              </select>
            </div>

            <div className="ctrl-group">
              <label className="ctrl-label">Ink Color</label>
              <select
                className="select-sm"
                value={options.ink}
                onChange={(e) =>
                  setOptions({
                    ...options,
                    ink: e.target.value as PdfExportOptions['ink'],
                  })
                }
              >
                <option value="blue">Fountain Blue Ink</option>
                <option value="black">Charcoal Black Ink</option>
                <option value="indigo">Deep Indigo Ink</option>
              </select>
            </div>

            <div className="ctrl-group">
              <label className="ctrl-label">Diagram / Slide Style</label>
              <select
                className="select-sm"
                value={options.imageStyle}
                onChange={(e) =>
                  setOptions({
                    ...options,
                    imageStyle: e.target.value as PdfExportOptions['imageStyle'],
                  })
                }
              >
                <option value="sketch">Ink Sketch Filter (Blends with paper)</option>
                <option value="polaroid">Polaroid Taped Look</option>
                <option value="original">Original Color Slide</option>
              </select>
            </div>

            <div className="ctrl-group">
              <label className="ctrl-label">Include in Notebook</label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={options.includeToc}
                  onChange={(e) =>
                    setOptions({ ...options, includeToc: e.target.checked })
                  }
                />
                Table of Contents
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={options.includeKeywords}
                  onChange={(e) =>
                    setOptions({ ...options, includeKeywords: e.target.checked })
                  }
                />
                Chapter Topic Keywords
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={options.includePersonalNotes}
                  onChange={(e) =>
                    setOptions({
                      ...options,
                      includePersonalNotes: e.target.checked,
                    })
                  }
                />
                My Chapter Notes & Highlights
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={options.includeDiagrams}
                  onChange={(e) =>
                    setOptions({ ...options, includeDiagrams: e.target.checked })
                  }
                />
                Captured Slides / Diagrams ({project.frames.length})
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={options.includeTranscript}
                  onChange={(e) =>
                    setOptions({
                      ...options,
                      includeTranscript: e.target.checked,
                    })
                  }
                />
                Full Cleaned Transcript
              </label>
            </div>

            {exportError && (
              <div
                style={{
                  fontSize: 12,
                  color: '#fca5a5',
                  background: 'rgba(239, 68, 68, 0.14)',
                  padding: 10,
                  borderRadius: 8,
                  lineHeight: 1.45,
                }}
              >
                Export error: {exportError}
              </div>
            )}

            {project.frames.length === 0 && (
              <div
                style={{
                  fontSize: 12,
                  color: '#fbbf24',
                  background: 'rgba(245, 158, 11, 0.1)',
                  padding: 10,
                  borderRadius: 8,
                  lineHeight: 1.45,
                }}
              >
                Tip: Close this preview and click{' '}
                <strong>"Capture Diagrams"</strong> first if you want video
                slides/whiteboards embedded inside your handwritten PDF!
              </div>
            )}
          </div>

          <div className="modal-preview">
            <iframe
              className="preview-iframe"
              title="Handwritten Notebook Preview"
              srcDoc={previewHtml}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
