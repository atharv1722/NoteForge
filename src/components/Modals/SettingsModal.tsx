import React, { useEffect, useRef, useState } from 'react';
import {
  Database,
  Download,
  Keyboard,
  Palette,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import type {
  PageFontStyle,
  StorageStatus,
  ThemeId,
  WorkspaceExportBundle,
  WorkspaceMeta,
} from '../../../shared/types';
import { storage } from '../../storage';

type SettingsSection = 'appearance' | 'import' | 'storage' | 'shortcuts';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const SHORTCUTS_LIST: Array<{ action: string; keys: string }> = [
  { action: 'Quick Find / Search pages', keys: 'Ctrl + K / Ctrl + P' },
  { action: 'Toggle sidebar', keys: 'Ctrl + \\' },
  { action: 'Open new tab', keys: 'Ctrl + T / Alt + T' },
  { action: 'Reopen closed tab', keys: 'Ctrl + Shift + T' },
  { action: 'Close current tab', keys: 'Ctrl + W / Alt + W' },
  { action: 'Switch to tab 1–9', keys: 'Ctrl + 1..9' },
  { action: 'Navigate back / forward', keys: 'Alt + ← / →  or  Ctrl + [ / ]' },
  { action: 'Open link in new tab', keys: 'Ctrl + Click / Middle Click' },
  { action: 'Focus Mode', keys: 'Ctrl + Shift + F' },
  { action: 'Insert block menu', keys: '/' },
  { action: 'Link internal page', keys: '[[' },
  { action: 'Inline / Display LaTeX math', keys: '$x$ / $$' },
];

export const SettingsModal: React.FC<{
  open: boolean;
  meta: WorkspaceMeta | null;
  theme: ThemeId;
  onChangeTheme: (theme: ThemeId) => void;
  onUpdateMeta: (patch: Partial<WorkspaceMeta>) => void;
  onOpenImportModal: () => void;
  onWorkspaceImported: () => Promise<void>;
  onWorkspaceReset: () => Promise<void>;
  onClose: () => void;
}> = ({
  open,
  meta,
  theme,
  onChangeTheme,
  onUpdateMeta,
  onOpenImportModal,
  onWorkspaceImported,
  onWorkspaceReset,
  onClose,
}) => {
  const [section, setSection] = useState<SettingsSection>('appearance');
  const [status, setStatus] = useState<StorageStatus | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setConfirmReset(false);
    setStatusMessage(null);
    void storage.getStatus().then(setStatus).catch(() => undefined);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const defaultFont: PageFontStyle = meta?.defaultFont ?? 'sans';

  const handleImportFile = async (file: File) => {
    setBusy(true);
    setStatusMessage(null);
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw) as WorkspaceExportBundle;
      await storage.importWorkspaceJson(parsed);
      await onWorkspaceImported();
      const refreshed = await storage.getStatus();
      setStatus(refreshed);
      setStatusMessage({
        kind: 'ok',
        text: `Imported ${parsed.pages?.length ?? 0} pages cleanly.`,
      });
    } catch (err) {
      setStatusMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to import JSON backup.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="no-print fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl h-[480px] rounded-xl notion-popover overflow-hidden flex text-textPrimary"
      >
        {/* Left Navigation Column */}
        <div className="w-48 shrink-0 bg-sidebar border-r border-borderSubtle p-2.5 flex flex-col justify-between">
          <div className="space-y-0.5">
            <div className="px-2.5 py-1.5 text-[11px] font-medium text-textMuted">
              Workspace
            </div>

            <button
              type="button"
              onClick={() => setSection('appearance')}
              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs transition ${
                section === 'appearance'
                  ? 'bg-hover text-textPrimary font-medium'
                  : 'text-textSecondary hover:bg-hover/60 hover:text-textPrimary'
              }`}
            >
              <Palette className="w-3.5 h-3.5 text-textMuted" />
              <span>Appearance</span>
            </button>

            <button
              type="button"
              onClick={() => setSection('import')}
              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs transition ${
                section === 'import'
                  ? 'bg-hover text-textPrimary font-medium'
                  : 'text-textSecondary hover:bg-hover/60 hover:text-textPrimary'
              }`}
            >
              <Upload className="w-3.5 h-3.5 text-textMuted" />
              <span>Import</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSection('storage');
                void storage.getStatus().then(setStatus).catch(() => undefined);
              }}
              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs transition ${
                section === 'storage'
                  ? 'bg-hover text-textPrimary font-medium'
                  : 'text-textSecondary hover:bg-hover/60 hover:text-textPrimary'
              }`}
            >
              <Database className="w-3.5 h-3.5 text-textMuted" />
              <span>Storage</span>
            </button>

            <button
              type="button"
              onClick={() => setSection('shortcuts')}
              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs transition ${
                section === 'shortcuts'
                  ? 'bg-hover text-textPrimary font-medium'
                  : 'text-textSecondary hover:bg-hover/60 hover:text-textPrimary'
              }`}
            >
              <Keyboard className="w-3.5 h-3.5 text-textMuted" />
              <span>Shortcuts</span>
            </button>
          </div>
        </div>

        {/* Right Content Column */}
        <div className="flex-1 flex flex-col min-w-0 bg-canvas">
          <div className="flex items-center justify-between px-6 py-3.5 border-b border-borderSubtle">
            <h2 className="text-sm font-semibold capitalize">{section}</h2>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded hover:bg-hover text-textMuted hover:text-textPrimary transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
            {section === 'appearance' && (
              <>
                <div className="space-y-2">
                  <label className="block font-medium text-textPrimary">
                    Workspace name
                  </label>
                  <input
                    type="text"
                    value={meta?.name ?? 'My Workspace'}
                    onChange={(e) => onUpdateMeta({ name: e.target.value })}
                    placeholder="My Workspace"
                    className="w-full max-w-xs px-3 py-1.5 rounded-md bg-elevated border border-borderSubtle text-xs text-textPrimary focus:outline-none focus:border-accent"
                  />
                </div>

                <div className="space-y-2">
                  <div className="font-medium text-textPrimary">Theme</div>
                  <div className="grid grid-cols-3 gap-2.5">
                    {(
                      [
                        {
                          id: 'dark',
                          name: 'Notion Dark',
                          bg: '#191919',
                          side: '#202020',
                          fg: '#E6E6E6',
                        },
                        {
                          id: 'light',
                          name: 'Notion Light',
                          bg: '#FFFFFF',
                          side: '#F7F6F3',
                          fg: '#373530',
                        },
                        {
                          id: 'oled',
                          name: 'OLED Black',
                          bg: '#000000',
                          side: '#0B0B0B',
                          fg: '#E6E6E6',
                        },
                      ] as const
                    ).map((item) => {
                      const active = theme === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onChangeTheme(item.id)}
                          className={`p-2.5 rounded-lg border text-left transition ${
                            active
                              ? 'border-accent ring-1 ring-accent'
                              : 'border-borderSubtle hover:border-borderStrong'
                          }`}
                        >
                          <div
                            className="h-14 rounded border border-borderSubtle/60 mb-2 flex overflow-hidden"
                            style={{ backgroundColor: item.bg }}
                          >
                            <div
                              className="w-1/3 h-full border-r border-black/10"
                              style={{ backgroundColor: item.side }}
                            />
                            <div className="flex-1 p-2 space-y-1.5">
                              <div
                                className="h-1.5 w-8 rounded-full opacity-80"
                                style={{ backgroundColor: item.fg }}
                              />
                              <div
                                className="h-1 w-12 rounded-full opacity-40"
                                style={{ backgroundColor: item.fg }}
                              />
                            </div>
                          </div>
                          <div className="font-medium text-textPrimary">
                            {item.name}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="font-medium text-textPrimary">
                    Default font for new pages
                  </div>
                  <div className="inline-flex rounded-lg border border-borderSubtle p-0.5 bg-elevated">
                    {(
                      [
                        { id: 'sans', label: 'Default (Sans)', cls: 'notion-font-sans' },
                        { id: 'serif', label: 'Serif', cls: 'notion-font-serif' },
                        { id: 'mono', label: 'Mono', cls: 'notion-font-mono' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => onUpdateMeta({ defaultFont: f.id })}
                        className={`px-3 py-1.5 rounded-md text-xs transition ${f.cls} ${
                          defaultFont === f.id
                            ? 'bg-hover text-textPrimary font-medium'
                            : 'text-textSecondary hover:text-textPrimary'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {section === 'import' && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl border border-borderSubtle bg-elevated/50 space-y-2.5">
                  <div className="font-medium text-textPrimary">
                    Import Notion Export, Markdown, or CSV
                  </div>
                  <p className="text-textSecondary leading-relaxed">
                    Import full Notion `.zip` exports (nested folders, sub-pages, stripped UUIDs, <code>&lt;details&gt;</code> toggles, math, tables, and relinked images/PDFs) or single `.md` and `.csv` files directly into your active storage backend.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenImportModal();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent text-white font-medium hover:opacity-90 transition"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Open Import Dialog</span>
                  </button>
                </div>
              </div>
            )}

            {section === 'storage' && (
              <div className="space-y-5">
                <div className="p-3.5 rounded-lg border border-borderSubtle bg-elevated/50 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-textSecondary">Active storage mode</span>
                    <span className="font-medium text-textPrimary">
                      {status?.label ?? 'Detecting...'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-textSecondary">Approximate usage</span>
                    <span className="font-mono text-textPrimary">
                      {status ? formatBytes(status.approxBytes) : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-textSecondary">Stored items</span>
                    <span className="text-textPrimary">
                      {status
                        ? `${status.pageCount} pages • ${status.assetCount} assets`
                        : '—'}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="font-medium text-textPrimary">
                    Workspace backup
                  </div>
                  <p className="text-textSecondary leading-relaxed">
                    Export or restore all pages, hierarchy, preferences, and binary assets as a portable JSON bundle.
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await storage.downloadWorkspaceJson();
                          setStatusMessage({
                            kind: 'ok',
                            text: 'Downloaded workspace JSON backup.',
                          });
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-hover hover:bg-active border border-borderSubtle text-textPrimary font-medium transition"
                    >
                      <Download className="w-3.5 h-3.5 text-textSecondary" />
                      <span>Export Workspace JSON</span>
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-hover hover:bg-active border border-borderSubtle text-textPrimary font-medium transition"
                    >
                      <Upload className="w-3.5 h-3.5 text-textSecondary" />
                      <span>Import Workspace JSON</span>
                    </button>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".json,application/json"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleImportFile(f);
                        e.target.value = '';
                      }}
                    />
                  </div>
                </div>

                {statusMessage && (
                  <div
                    className={`px-3 py-2 rounded-md border text-xs ${
                      statusMessage.kind === 'ok'
                        ? 'border-borderSubtle bg-elevated text-textPrimary'
                        : 'border-red-500/40 bg-red-500/10 text-red-400'
                    }`}
                  >
                    {statusMessage.text}
                  </div>
                )}

                <div className="pt-3 border-t border-borderSubtle space-y-2">
                  <div className="font-medium text-textPrimary">
                    Reset workspace
                  </div>
                  <p className="text-textSecondary">
                    Permanently deletes all local pages and assets and starts fresh with a single blank Untitled page.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      if (!confirmReset) {
                        setConfirmReset(true);
                        return;
                      }
                      setBusy(true);
                      setConfirmReset(false);
                      try {
                        await onWorkspaceReset();
                        const refreshed = await storage.getStatus();
                        setStatus(refreshed);
                        setStatusMessage({
                          kind: 'ok',
                          text: 'Workspace reset to a clean blank page.',
                        });
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border font-medium transition ${
                      confirmReset
                        ? 'bg-red-600 border-red-600 text-white'
                        : 'border-borderSubtle hover:border-red-500/50 text-red-400 hover:bg-red-500/10'
                    }`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>
                      {confirmReset
                        ? 'Click again to erase workspace'
                        : 'Reset workspace'}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {section === 'shortcuts' && (
              <div className="rounded-lg border border-borderSubtle divide-y divide-borderSubtle/70 overflow-hidden">
                {SHORTCUTS_LIST.map((row) => (
                  <div
                    key={row.action}
                    className="flex items-center justify-between px-3.5 py-2.5"
                  >
                    <span className="text-textPrimary">{row.action}</span>
                    <kbd className="px-2 py-0.5 rounded bg-elevated border border-borderSubtle font-mono text-[11px] text-textSecondary">
                      {row.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
