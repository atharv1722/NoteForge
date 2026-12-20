import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { mergeAttributes, Node } from '@tiptap/core';
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import { Eye, EyeOff, Palette } from 'lucide-react';
import type { NotionColorId } from '../../../../shared/types';
import { NOTION_COLOR_TOKENS } from '../../../theme/themeEngine';
import { useWorkspaceContext } from '../../../context/WorkspaceContext';

const CALLOUT_ICONS = ['💡', '📘', '⚠️', '🧠', '⚡', '📡', '🧮', '🔬', '✅', '📌', '🔥', '🎯'];

function normalizeVariant(raw: unknown): NotionColorId {
  const val = String(raw || 'gray').toLowerCase();
  const legacyMap: Record<string, NotionColorId> = {
    info: 'blue',
    warning: 'yellow',
    success: 'green',
    neutral: 'gray',
  };
  if (val in legacyMap) return legacyMap[val];
  if (NOTION_COLOR_TOKENS.some((t) => t.id === val)) {
    return val as NotionColorId;
  }
  return 'gray';
}

const CalloutBlockView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  editor,
}) => {
  const { isPrintMode } = useWorkspaceContext();
  const [iconMenuOpen, setIconMenuOpen] = useState(false);
  const [colorMenuOpen, setColorMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(null);

  const iconTriggerRef = useRef<HTMLButtonElement>(null);
  const colorTriggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const icon = String(node.attrs.icon ?? '💡');
  const showIcon = node.attrs.showIcon !== false && icon !== '';
  const colorId = normalizeVariant(node.attrs.variant);
  const colorToken =
    NOTION_COLOR_TOKENS.find((t) => t.id === colorId) ?? NOTION_COLOR_TOKENS[1];

  useEffect(() => {
    if (!iconMenuOpen && !colorMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as globalThis.Node;
      if (
        popoverRef.current &&
        !popoverRef.current.contains(target) &&
        !(iconTriggerRef.current && iconTriggerRef.current.contains(target)) &&
        !(colorTriggerRef.current && colorTriggerRef.current.contains(target))
      ) {
        setIconMenuOpen(false);
        setColorMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIconMenuOpen(false);
        setColorMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [iconMenuOpen, colorMenuOpen]);

  const openMenuAt = (
    el: HTMLElement | null,
    which: 'icon' | 'color',
    width: number
  ) => {
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    const top = Math.min(rect.bottom + 6, window.innerHeight - 220);
    setMenuPos({ top, left });
    if (which === 'icon') {
      setColorMenuOpen(false);
      setIconMenuOpen((prev) => !prev);
    } else {
      setIconMenuOpen(false);
      setColorMenuOpen((prev) => !prev);
    }
  };

  return (
    <NodeViewWrapper
      style={{
        backgroundColor:
          colorToken.id === 'default'
            ? 'transparent'
            : colorToken.blockBgVar,
      }}
      className={`noteforge-callout-block noteforge-avoid-break group/callout relative my-2.5 rounded-lg border px-4 py-3 flex items-start gap-3 transition-colors ${
        colorToken.id === 'default'
          ? 'border-borderSubtle'
          : 'border-borderSubtle/60'
      }`}
    >
      {showIcon && (
        <div contentEditable={false} className="relative select-none shrink-0 mt-0.5">
          <button
            ref={iconTriggerRef}
            type="button"
            disabled={isPrintMode || !editor.isEditable}
            onClick={() => openMenuAt(iconTriggerRef.current, 'icon', 192)}
            title="Change callout icon"
            className="w-7 h-7 rounded-md flex items-center justify-center text-lg hover:bg-hover transition"
          >
            {icon || '💡'}
          </button>
        </div>
      )}

      <div className="flex-1 min-w-0">
        <NodeViewContent className="noteforge-callout-content" />
      </div>

      {!isPrintMode && editor.isEditable && (
        <div
          contentEditable={false}
          className="no-print opacity-0 group-hover/callout:opacity-100 transition-opacity flex items-center gap-0.5 select-none shrink-0"
        >
          <button
            type="button"
            title={showIcon ? 'Hide icon' : 'Show icon'}
            onClick={() =>
              updateAttributes({
                showIcon: !showIcon,
                icon: icon || '💡',
              })
            }
            className="p-1 rounded hover:bg-hover text-textMuted hover:text-textPrimary transition"
          >
            {showIcon ? (
              <EyeOff className="w-3.5 h-3.5" />
            ) : (
              <Eye className="w-3.5 h-3.5" />
            )}
          </button>
          <button
            ref={colorTriggerRef}
            type="button"
            title="Callout color"
            onClick={() => openMenuAt(colorTriggerRef.current, 'color', 208)}
            className="p-1 rounded hover:bg-hover text-textMuted hover:text-textPrimary transition"
          >
            <Palette className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {iconMenuOpen &&
        menuPos &&
        !isPrintMode &&
        createPortal(
          <div
            ref={popoverRef}
            contentEditable={false}
            style={{
              position: 'fixed',
              top: menuPos.top,
              left: menuPos.left,
              zIndex: 9999,
            }}
            className="no-print w-48 rounded-lg notion-popover p-2"
          >
            <div className="grid grid-cols-6 gap-1">
              {CALLOUT_ICONS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => {
                    updateAttributes({ icon: em, showIcon: true });
                    setIconMenuOpen(false);
                  }}
                  className="w-7 h-7 rounded-md hover:bg-hover flex items-center justify-center text-base"
                >
                  {em}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                updateAttributes({ showIcon: false });
                setIconMenuOpen(false);
              }}
              className="mt-1.5 w-full px-2 py-1 rounded text-[11px] text-textMuted hover:text-textPrimary hover:bg-hover text-left transition"
            >
              Hide icon
            </button>
          </div>,
          document.body
        )}

      {colorMenuOpen &&
        menuPos &&
        !isPrintMode &&
        createPortal(
          <div
            ref={popoverRef}
            contentEditable={false}
            style={{
              position: 'fixed',
              top: menuPos.top,
              left: menuPos.left,
              zIndex: 9999,
            }}
            className="no-print w-52 rounded-lg notion-popover p-1.5 text-xs"
          >
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-textMuted">
              Background
            </div>
            <div className="grid grid-cols-2 gap-0.5">
              {NOTION_COLOR_TOKENS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    updateAttributes({ variant: t.id });
                    setColorMenuOpen(false);
                  }}
                  className={`flex items-center gap-2 px-2 py-1.5 rounded-md text-left transition ${
                    colorId === t.id
                      ? 'bg-hover text-textPrimary font-medium'
                      : 'text-textSecondary hover:bg-hover hover:text-textPrimary'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded border border-borderStrong shrink-0"
                    style={{
                      backgroundColor:
                        t.id === 'default' ? 'var(--bg-canvas)' : t.blockBgVar,
                    }}
                  />
                  <span className="truncate">{t.label}</span>
                </button>
              ))}
            </div>
          </div>,
          document.body
        )}
    </NodeViewWrapper>
  );
};

export const CalloutBlock = Node.create({
  name: 'calloutBlock',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      icon: { default: '💡' },
      showIcon: {
        default: true,
        parseHTML: (el) => el.getAttribute('data-show-icon') !== 'false',
        renderHTML: (attrs) => ({
          'data-show-icon': attrs.showIcon === false ? 'false' : 'true',
        }),
      },
      variant: { default: 'gray' },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-callout-block]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-callout-block': 'true' }),
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutBlockView);
  },
});
