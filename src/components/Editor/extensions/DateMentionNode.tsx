import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { mergeAttributes, Node } from '@tiptap/core';
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import { Bell, Calendar, Trash2 } from 'lucide-react';
import { useWorkspaceContext } from '../../../context/WorkspaceContext';

export function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalIsoDate(isoDate: string): Date | null {
  const m = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(dt.getTime()) ? null : dt;
}

export function formatRelativeDateChip(isoDate: string): {
  label: string;
  status: 'past' | 'today' | 'tomorrow' | 'future';
} {
  const target = parseLocalIsoDate(isoDate);
  if (!target) return { label: isoDate || 'Date', status: 'future' };

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const targetStart = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate()
  );
  const diffDays = Math.round(
    (targetStart.getTime() - todayStart.getTime()) / (24 * 60 * 60 * 1000)
  );

  if (diffDays === 0) return { label: 'Today', status: 'today' };
  if (diffDays === 1) return { label: 'Tomorrow', status: 'tomorrow' };
  if (diffDays === -1) return { label: 'Yesterday', status: 'past' };

  if (diffDays > 1 && diffDays <= 6) {
    const weekday = targetStart.toLocaleDateString(undefined, {
      weekday: 'long',
    });
    return { label: weekday, status: 'future' };
  }

  const formatted = targetStart.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year:
      targetStart.getFullYear() !== todayStart.getFullYear()
        ? 'numeric'
        : undefined,
  });
  return {
    label: formatted,
    status: diffDays < 0 ? 'past' : 'future',
  };
}

const DateMentionView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  deleteNode,
  editor,
}) => {
  const { isPrintMode } = useWorkspaceContext();
  const isoDate = String(node.attrs.isoDate || toLocalIsoDate(new Date()));
  const reminder = Boolean(node.attrs.reminder);

  const [popoverOpen, setPopoverOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const { label, status } = formatRelativeDateChip(isoDate);

  useEffect(() => {
    if (!popoverOpen) return;
    const updatePos = () => {
      const btn = btnRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const left = Math.max(
        12,
        Math.min(rect.left, window.innerWidth - 244)
      );
      const top =
        window.innerHeight - rect.bottom < 170 && rect.top > 170
          ? rect.top - 166
          : rect.bottom + 6;
      setPos({ top, left });
    };
    updatePos();

    const onOutside = (e: MouseEvent) => {
      const target = e.target as globalThis.Node | null;
      if (
        menuRef.current &&
        target &&
        !menuRef.current.contains(target) &&
        !(btnRef.current && btnRef.current.contains(target))
      ) {
        setPopoverOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopoverOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
    };
  }, [popoverOpen]);

  const toneClass = isPrintMode
    ? 'border-gray-300 bg-gray-100 text-gray-800'
    : reminder && (status === 'past' || status === 'today')
    ? 'border-[var(--notion-text-red)]/40 bg-[var(--notion-highlight-red)] text-[var(--notion-text-red)]'
    : reminder
    ? 'border-accent/40 bg-[var(--notion-highlight-blue)] text-[var(--notion-text-blue)]'
    : status === 'today'
    ? 'border-accent/30 bg-accent/10 text-accent'
    : 'border-borderSubtle bg-elevated text-textSecondary hover:text-textPrimary hover:bg-hover';

  return (
    <NodeViewWrapper as="span" className="inline-block align-baseline mx-0.5">
      <button
        ref={btnRef}
        type="button"
        data-date-mention="true"
        data-iso-date={isoDate}
        data-reminder={reminder ? 'true' : 'false'}
        disabled={isPrintMode || !editor.isEditable}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!isPrintMode && editor.isEditable) {
            setPopoverOpen((prev) => !prev);
          }
        }}
        title={isoDate}
        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[0.9em] font-medium transition ${toneClass} ${
          isPrintMode || !editor.isEditable ? 'cursor-default' : 'cursor-pointer'
        }`}
      >
        {reminder ? (
          <Bell className="w-3 h-3 shrink-0" />
        ) : (
          <Calendar className="w-3 h-3 shrink-0 opacity-80" />
        )}
        <span>@{label}</span>
      </button>

      {popoverOpen &&
        pos &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              top: pos.top,
              left: pos.left,
              zIndex: 9999,
            }}
            onClick={(e) => e.stopPropagation()}
            className="no-print w-56 rounded-xl notion-popover p-2.5 space-y-2 text-xs text-textPrimary select-none"
          >
            <div className="space-y-1">
              <label className="block text-[10px] font-medium text-textSecondary">
                Date
              </label>
              <input
                type="date"
                aria-label="Mention date"
                value={isoDate}
                onChange={(e) => {
                  if (e.target.value) {
                    updateAttributes({ isoDate: e.target.value });
                  }
                }}
                className="w-full px-2 py-1 rounded bg-canvas border border-borderSubtle text-xs text-textPrimary focus:outline-none focus:border-accent"
              />
            </div>

            <div className="flex items-center gap-1">
              {[
                { label: 'Today', offset: 0 },
                { label: 'Tomorrow', offset: 1 },
                { label: '+1w', offset: 7 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    const d = new Date();
                    d.setDate(d.getDate() + preset.offset);
                    updateAttributes({ isoDate: toLocalIsoDate(d) });
                  }}
                  className="flex-1 px-1.5 py-1 rounded bg-elevated hover:bg-hover text-[10px] text-textSecondary hover:text-textPrimary transition"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => updateAttributes({ reminder: !reminder })}
              className={`w-full flex items-center justify-between px-2 py-1.5 rounded-md transition ${
                reminder
                  ? 'bg-accent/15 text-accent font-medium'
                  : 'hover:bg-hover text-textSecondary hover:text-textPrimary'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5" />
                <span>Reminder highlight</span>
              </span>
              <span className="text-[10px]">{reminder ? 'On' : 'Off'}</span>
            </button>

            <div className="pt-1 border-t border-borderSubtle">
              <button
                type="button"
                onClick={() => {
                  setPopoverOpen(false);
                  deleteNode();
                }}
                className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-hover text-[var(--notion-text-red)] transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove</span>
              </button>
            </div>
          </div>,
          document.body
        )}
    </NodeViewWrapper>
  );
};

export const DateMentionNode = Node.create({
  name: 'dateMention',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      isoDate: {
        default: toLocalIsoDate(new Date()),
        parseHTML: (el) => el.getAttribute('data-iso-date') || toLocalIsoDate(new Date()),
        renderHTML: (attrs) => ({ 'data-iso-date': String(attrs.isoDate || '') }),
      },
      reminder: {
        default: false,
        parseHTML: (el) => el.getAttribute('data-reminder') === 'true',
        renderHTML: (attrs) => ({ 'data-reminder': attrs.reminder ? 'true' : 'false' }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-date-mention]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(HTMLAttributes, { 'data-date-mention': 'true' }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(DateMentionView);
  },
});
