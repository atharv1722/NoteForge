import React, { useEffect, useRef } from 'react';
import {
  BadgeCheck,
  Copy,
  FolderInput,
  History,
  Layers,
  LayoutTemplate,
  Lock,
  Maximize2,
  SpellCheck,
  Trash2,
  Type,
} from 'lucide-react';
import type { PageFontStyle, PagePreferences } from '../../../shared/types';

const TogglePill: React.FC<{ checked: boolean }> = ({ checked }) => (
  <span
    className={`w-7 h-4 rounded-full p-0.5 inline-flex items-center transition-colors ${
      checked ? 'bg-accent justify-end' : 'bg-borderStrong justify-start'
    }`}
  >
    <span className="w-3 h-3 rounded-full bg-white shadow-sm block" />
  </span>
);

export const PageSettingsMenu: React.FC<{
  prefs: PagePreferences;
  updatedAt: string;
  wordCount: number;
  charCount: number;
  readingTimeMinutes: number;
  onUpdatePrefs: (patch: Partial<PagePreferences>) => void;
  onDuplicate: () => void;
  onMoveTo: () => void;
  onSaveAsTemplate: () => void;
  onOpenHistory: () => void;
  onOpenFlashcards?: () => void;
  onDelete: () => void;
  onClose: () => void;
}> = ({
  prefs,
  updatedAt,
  wordCount,
  charCount,
  readingTimeMinutes,
  onUpdatePrefs,
  onDuplicate,
  onMoveTo,
  onSaveAsTemplate,
  onOpenHistory,
  onOpenFlashcards,
  onDelete,
  onClose,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const fontOptions: Array<{
    id: PageFontStyle;
    label: string;
    fontClass: string;
  }> = [
    { id: 'sans', label: 'Default', fontClass: 'notion-font-sans' },
    { id: 'serif', label: 'Serif', fontClass: 'notion-font-serif' },
    { id: 'mono', label: 'Mono', fontClass: 'notion-font-mono' },
  ];

  return (
    <div
      ref={menuRef}
      className="absolute right-0 top-full mt-1.5 z-50 w-60 rounded-xl notion-popover p-1.5 text-xs text-textPrimary select-none"
    >
      {/* Font Switcher Cards */}
      <div className="px-2 pt-1 pb-1.5">
        <div className="text-[11px] text-textMuted mb-1.5">Style</div>
        <div className="grid grid-cols-3 gap-1">
          {fontOptions.map((opt) => {
            const active = prefs.font === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdatePrefs({ font: opt.id })}
                className={`flex flex-col items-center justify-center py-2 px-1 rounded-md border transition ${
                  active
                    ? 'border-accent bg-accent/10 text-textPrimary'
                    : 'border-transparent hover:bg-hover text-textSecondary hover:text-textPrimary'
                }`}
              >
                <span className={`text-lg leading-none mb-1 ${opt.fontClass}`}>
                  Ag
                </span>
                <span className="text-[11px]">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="my-1 border-t border-borderSubtle" />

      {/* Page Toggles */}
      <button
        type="button"
        onClick={() => onUpdatePrefs({ smallText: !prefs.smallText })}
        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md hover:bg-hover transition"
      >
        <span className="inline-flex items-center gap-2">
          <Type className="w-3.5 h-3.5 text-textMuted" />
          <span>Small text</span>
        </span>
        <TogglePill checked={prefs.smallText} />
      </button>

      <button
        type="button"
        onClick={() => onUpdatePrefs({ fullWidth: !prefs.fullWidth })}
        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md hover:bg-hover transition"
      >
        <span className="inline-flex items-center gap-2">
          <Maximize2 className="w-3.5 h-3.5 text-textMuted" />
          <span>Full width</span>
        </span>
        <TogglePill checked={prefs.fullWidth} />
      </button>

      <button
        type="button"
        onClick={() =>
          onUpdatePrefs({ spellcheck: prefs.spellcheck === false ? true : false })
        }
        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md hover:bg-hover transition"
      >
        <span className="inline-flex items-center gap-2">
          <SpellCheck className="w-3.5 h-3.5 text-textMuted" />
          <span>Spellcheck</span>
        </span>
        <TogglePill checked={prefs.spellcheck !== false} />
      </button>

      <div className="my-1 border-t border-borderSubtle" />

      <button
        type="button"
        onClick={() => onUpdatePrefs({ locked: !prefs.locked })}
        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md hover:bg-hover transition"
      >
        <span className="inline-flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 text-textMuted" />
          <span>Lock page</span>
        </span>
        <TogglePill checked={prefs.locked} />
      </button>

      <button
        type="button"
        onClick={() => {
          const next = !prefs.verified;
          onUpdatePrefs({
            verified: next,
            verifiedAt: next ? new Date().toISOString() : null,
          });
        }}
        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md hover:bg-hover transition"
      >
        <span className="inline-flex items-center gap-2">
          <BadgeCheck className="w-3.5 h-3.5 text-textMuted" />
          <span>Mark as verified</span>
        </span>
        <TogglePill checked={prefs.verified} />
      </button>

      <div className="my-1 border-t border-borderSubtle" />

      {/* Page Actions */}
      <button
        type="button"
        onClick={() => {
          onClose();
          onDuplicate();
        }}
        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md hover:bg-hover text-left transition"
      >
        <Copy className="w-3.5 h-3.5 text-textMuted" />
        <span>Duplicate</span>
      </button>

      <button
        type="button"
        onClick={() => {
          onClose();
          onMoveTo();
        }}
        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md hover:bg-hover text-left transition"
      >
        <FolderInput className="w-3.5 h-3.5 text-textMuted" />
        <span>Move to...</span>
      </button>

      <button
        type="button"
        onClick={() => {
          onClose();
          onSaveAsTemplate();
        }}
        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md hover:bg-hover text-left transition"
      >
        <LayoutTemplate className="w-3.5 h-3.5 text-textMuted" />
        <span>Save as template</span>
      </button>

      <button
        type="button"
        onClick={() => {
          onClose();
          onOpenHistory();
        }}
        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md hover:bg-hover text-left transition"
      >
        <History className="w-3.5 h-3.5 text-textMuted" />
        <span>Page history</span>
      </button>

      {onOpenFlashcards && (
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenFlashcards();
          }}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md hover:bg-hover text-left transition"
        >
          <Layers className="w-3.5 h-3.5 text-textMuted" />
          <span>Study flashcards</span>
        </button>
      )}

      <button
        type="button"
        onClick={() => {
          onClose();
          onDelete();
        }}
        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md hover:bg-hover text-red-400 text-left transition"
      >
        <Trash2 className="w-3.5 h-3.5" />
        <span>Delete</span>
      </button>

      <div className="mt-1 pt-2 px-2.5 pb-1 border-t border-borderSubtle text-[11px] text-textMuted space-y-0.5">
        <div className="flex items-center justify-between">
          <span>Words: {wordCount.toLocaleString()}</span>
          <span>Chars: {charCount.toLocaleString()}</span>
        </div>
        <div>
          Reading time:{' '}
          {readingTimeMinutes > 0 ? `~${readingTimeMinutes} min` : '< 1 min'}
        </div>
        <div className="pt-0.5 opacity-80">
          Edited {new Date(updatedAt).toLocaleString()}
        </div>
      </div>
    </div>
  );
};
