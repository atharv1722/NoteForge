import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import type { TreeNodeMeta } from '../../../shared/types';
import {
  importFileToNoteForge,
  type ImportProgress,
  type ImportSummary,
} from '../../importers/notionZipImporter';

export const ImportModal: React.FC<{
  open: boolean;
  treeNodes: TreeNodeMeta[];
  onImportComplete: (summary: ImportSummary) => Promise<void>;
  onOpenPage?: (pageId: string) => void;
  onClose: () => void;
}> = ({ open, treeNodes, onImportComplete, onOpenPage, onClose }) => {
  const [dragging, setDragging] = useState(false);
  const [parentId, setParentId] = useState<string>('');
  const [csvMode, setCsvMode] = useState<'database' | 'table'>('database');
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSummary(null);
    setProgress(null);
    setDragging(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (!busy || summary) {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, summary, onClose]);

  if (!open) return null;

  const activePages = treeNodes.filter((n) => !n.isTrashed);

  const handleFile = async (file: File) => {
    setBusy(true);
    setError(null);
    setSummary(null);
    setProgress({ stage: 'reading', message: `Starting ${file.name}...`, current: 0, total: 1 });

    try {
      const result = await importFileToNoteForge(
        file,
        parentId || null,
        (p) => setProgress(p),
        { csvMode }
      );
      setSummary(result);
      await onImportComplete(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
      setProgress(null);
    } finally {
      setBusy(false);
    }
  };

  const progressPct = progress
    ? Math.min(100, Math.round((progress.current / Math.max(1, progress.total)) * 100))
    : 0;

  return (
    <div
      onClick={() => !busy && onClose()}
      className="no-print fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-xl notion-popover overflow-hidden text-textPrimary"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-borderSubtle bg-sidebar">
          <div>
            <h2 className="text-sm font-semibold">Import from Notion / Files</h2>
            <p className="text-[11px] text-textSecondary">
              Supports Notion Export `.zip`, Markdown `.md`, and CSV `.csv`
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="p-1 rounded hover:bg-hover text-textMuted hover:text-textPrimary disabled:opacity-40 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 bg-canvas text-xs">
          {/* Destination parent & CSV mode selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-textSecondary">
                Import location
              </label>
              <select
                value={parentId}
                disabled={busy}
                onChange={(e) => setParentId(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-md bg-elevated border border-borderSubtle text-xs text-textPrimary focus:outline-none focus:border-accent"
              >
                <option value="">Private (top level)</option>
                {activePages.map((p) => (
                  <option key={p.id} value={p.id}>
                    Inside: {p.title?.trim() || 'Untitled'}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-textSecondary">
                CSV import format
              </label>
              <select
                value={csvMode}
                disabled={busy}
                onChange={(e) =>
                  setCsvMode(e.target.value as 'database' | 'table')
                }
                className="w-full px-2.5 py-1.5 rounded-md bg-elevated border border-borderSubtle text-xs text-textPrimary focus:outline-none focus:border-accent"
              >
                <option value="database">Structured Database (auto-infer)</option>
                <option value="table">Static Table Page</option>
              </select>
            </div>
          </div>

          {/* Drag & Drop Zone */}
          {!summary && (
            <div
              onClick={() => !busy && fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                if (!busy) setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                if (busy) return;
                const f = e.dataTransfer.files?.[0];
                if (f) void handleFile(f);
              }}
              className={`rounded-xl border border-dashed p-8 text-center transition ${
                busy
                  ? 'border-borderSubtle bg-elevated/40 cursor-wait'
                  : dragging
                  ? 'border-accent bg-accent/10 cursor-copy'
                  : 'border-borderStrong bg-elevated/40 hover:bg-hover/50 cursor-pointer'
              }`}
            >
              {busy ? (
                <div className="space-y-3">
                  <Loader2 className="w-6 h-6 mx-auto text-accent animate-spin" />
                  <div className="font-medium text-textPrimary">
                    {progress?.message || 'Importing...'}
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-hover overflow-hidden">
                    <div
                      className="h-full bg-accent transition-all duration-150"
                      style={{ width: `${Math.max(8, progressPct)}%` }}
                    />
                  </div>
                </div>
              ) : (
                <>
                  <Upload className="w-6 h-6 mx-auto text-textMuted mb-2.5" />
                  <div className="font-medium text-textPrimary mb-1">
                    Drop a Notion `.zip`, `.md`, or `.csv` file here
                  </div>
                  <div className="text-[11px] text-textSecondary mb-3">
                    Or click to browse. UUIDs, YAML frontmatter, toggles, math, tables, and assets are converted automatically.
                  </div>
                  <div className="inline-flex items-center gap-3 text-[11px] text-textMuted">
                    <span className="inline-flex items-center gap-1">
                      <FileArchive className="w-3.5 h-3.5" /> .zip
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <FileText className="w-3.5 h-3.5" /> .md
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <FileSpreadsheet className="w-3.5 h-3.5" /> .csv
                    </span>
                  </div>
                </>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept=".zip,.md,.markdown,.csv,application/zip,text/markdown,text/csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleFile(f);
                  e.target.value = '';
                }}
              />
            </div>
          )}

          {/* Error banner */}
          {error && (
            <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg border border-red-500/40 bg-red-500/10 text-red-400">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Summary card */}
          {summary && (
            <div className="space-y-3">
              <div className="p-4 rounded-xl border border-borderSubtle bg-elevated/60 space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-medium text-textPrimary">
                  <CheckCircle2 className="w-4 h-4 text-[var(--notion-text-green)]" />
                  <span>Import complete ({summary.elapsedMs} ms)</span>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                  <div className="p-2 rounded-lg bg-canvas border border-borderSubtle">
                    <div className="text-base font-semibold text-textPrimary">
                      {summary.pagesImported}
                    </div>
                    <div className="text-[11px] text-textMuted">Pages</div>
                  </div>
                  <div className="p-2 rounded-lg bg-canvas border border-borderSubtle">
                    <div className="text-base font-semibold text-textPrimary">
                      {summary.assetsUploaded}
                    </div>
                    <div className="text-[11px] text-textMuted">Assets</div>
                  </div>
                  <div className="p-2 rounded-lg bg-canvas border border-borderSubtle">
                    <div className="text-base font-semibold text-textPrimary">
                      {summary.linksRewritten}
                    </div>
                    <div className="text-[11px] text-textMuted">Links</div>
                  </div>
                </div>
                {summary.pagesImported === 0 &&
                  summary.assetsUploaded > 0 &&
                  !summary.warnings.some((w) => w.includes('Markdown & CSV')) && (
                    <div className="mt-2 p-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-300 text-[11px] flex items-start gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>
                        No <code>.md</code> or <code>.csv</code> pages found. If this is a Notion export, make sure you exported as <strong>Markdown &amp; CSV</strong> rather than HTML.
                      </span>
                    </div>
                  )}
                {summary.warnings.length > 0 && (
                  <div className="mt-2 p-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-300 text-[11px] space-y-1 max-h-24 overflow-y-auto">
                    {summary.warnings.map((w, idx) => (
                      <div key={idx}>• {w}</div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSummary(null);
                    setProgress(null);
                  }}
                  className="px-3 py-1.5 rounded-md border border-borderSubtle hover:bg-hover text-textSecondary hover:text-textPrimary transition"
                >
                  Import another
                </button>
                {summary.rootPageIds[0] && onOpenPage && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenPage(summary.rootPageIds[0]);
                      onClose();
                    }}
                    className="px-3 py-1.5 rounded-md bg-accent text-white font-medium hover:opacity-90 transition"
                  >
                    Open imported page
                  </button>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setBusy(false);
                    onClose();
                  }}
                  className="px-3 py-1.5 rounded-md bg-hover hover:bg-active text-textPrimary font-medium transition"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
