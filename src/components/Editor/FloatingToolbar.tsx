import React, { useState } from 'react';
import { BubbleMenu, type Editor } from '@tiptap/react';
import { AllSelection } from '@tiptap/pm/state';
import {
  Bold,
  Check,
  ChevronDown,
  Code,
  Highlighter,
  Italic,
  Link2,
  Palette,
  Sigma,
  Strikethrough,
  Trash2,
  Underline as UnderlineIcon,
} from 'lucide-react';
import { NOTION_COLOR_TOKENS } from '../../theme/themeEngine';
import {
  getActiveTurnIntoLabel,
  TURN_INTO_OPTIONS,
  turnBlockInto,
} from './blockTransforms';

export const FloatingToolbar: React.FC<{
  editor: Editor;
  containerRef?: React.RefObject<HTMLDivElement | null>;
}> = ({ editor, containerRef }) => {
  const [activeSubmenu, setActiveSubmenu] = useState<
    'none' | 'turnInto' | 'color' | 'highlight' | 'link'
  >('none');
  const [linkDraft, setLinkDraft] = useState('');

  const convertSelectionToInlineMath = () => {
    const { from, to } = editor.state.selection;
    const selectedText = editor.state.doc.textBetween(from, to, ' ').trim();
    const cleaned = selectedText.replace(/^\$+|\$+$/g, '') || 'x';
    editor
      .chain()
      .focus()
      .deleteSelection()
      .insertContent({
        type: 'inlineMath',
        attrs: { latex: cleaned, autoEdit: !selectedText },
      })
      .run();
  };

  const openLinkEditor = () => {
    const existingHref = String(editor.getAttributes('link').href || '');
    setLinkDraft(existingHref);
    setActiveSubmenu((prev) => (prev === 'link' ? 'none' : 'link'));
  };

  const applyLink = () => {
    const url = linkDraft.trim();
    if (!url) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
    } else {
      const normalized =
        url.startsWith('http://') ||
        url.startsWith('https://') ||
        url.startsWith('mailto:') ||
        url.startsWith('/')
          ? url
          : `https://${url}`;
      editor
        .chain()
        .focus()
        .extendMarkRange('link')
        .setLink({ href: normalized })
        .run();
    }
    setActiveSubmenu('none');
  };

  return (
    <BubbleMenu
      editor={editor}
      tippyOptions={{
        duration: 120,
        maxWidth: 540,
        placement: 'top',
        offset: [0, 8],
        appendTo: () => containerRef?.current ?? document.body,
        popperOptions: {
          strategy: 'absolute',
          modifiers: [
            {
              name: 'preventOverflow',
              options: {
                boundary: containerRef?.current ?? 'clippingParents',
                altAxis: true,
                tether: false,
                padding: 8,
              },
            },
            {
              name: 'flip',
              options: {
                boundary: containerRef?.current ?? 'clippingParents',
                fallbackPlacements: ['bottom', 'bottom-start', 'top-start'],
              },
            },
          ],
        },
        onHidden: () => setActiveSubmenu('none'),
      }}
      shouldShow={({ editor: ed, state }) => {
        if (!ed.isEditable) return false;
        const { selection } = state;
        if (selection.empty) return false;
        if (selection instanceof AllSelection) return false;
        if (ed.isActive('codeBlock')) return false;
        if (ed.isActive('imageBlock') || ed.isActive('mathBlock')) return false;
        const text = state.doc.textBetween(selection.from, selection.to, ' ');
        return text.length > 0;
      }}
      className="no-print relative flex items-center gap-0.5 px-1.5 py-1 rounded-lg notion-popover text-textPrimary"
    >
      {/* Turn into dropdown */}
      <button
        type="button"
        title="Turn into"
        onClick={() =>
          setActiveSubmenu((prev) => (prev === 'turnInto' ? 'none' : 'turnInto'))
        }
        className={`px-2 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 transition ${
          activeSubmenu === 'turnInto'
            ? 'bg-hover text-textPrimary'
            : 'text-textSecondary hover:bg-hover hover:text-textPrimary'
        }`}
      >
        <span className="max-w-[82px] truncate">{getActiveTurnIntoLabel(editor)}</span>
        <ChevronDown className="w-3 h-3 opacity-70" />
      </button>

      <span className="w-px h-4 bg-borderSubtle mx-0.5" />

      <button
        type="button"
        title="Bold (Ctrl+B)"
        onClick={() => editor.chain().focus().toggleBold().run()}
        className={`p-1.5 rounded-lg transition ${
          editor.isActive('bold')
            ? 'bg-accent/20 text-accent'
            : 'hover:bg-hover text-textSecondary hover:text-textPrimary'
        }`}
      >
        <Bold className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        title="Italic (Ctrl+I)"
        onClick={() => editor.chain().focus().toggleItalic().run()}
        className={`p-1.5 rounded-lg transition ${
          editor.isActive('italic')
            ? 'bg-accent/20 text-accent'
            : 'hover:bg-hover text-textSecondary hover:text-textPrimary'
        }`}
      >
        <Italic className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        title="Underline (Ctrl+U)"
        onClick={() => editor.chain().focus().toggleUnderline().run()}
        className={`p-1.5 rounded-lg transition ${
          editor.isActive('underline')
            ? 'bg-accent/20 text-accent'
            : 'hover:bg-hover text-textSecondary hover:text-textPrimary'
        }`}
      >
        <UnderlineIcon className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        title="Strikethrough"
        onClick={() => editor.chain().focus().toggleStrike().run()}
        className={`p-1.5 rounded-lg transition ${
          editor.isActive('strike')
            ? 'bg-accent/20 text-accent'
            : 'hover:bg-hover text-textSecondary hover:text-textPrimary'
        }`}
      >
        <Strikethrough className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        title="Inline Code (`)"
        onClick={() => editor.chain().focus().toggleCode().run()}
        className={`p-1.5 rounded-lg transition ${
          editor.isActive('code')
            ? 'bg-accent/20 text-accent'
            : 'hover:bg-hover text-textSecondary hover:text-textPrimary'
        }`}
      >
        <Code className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        title="Convert selection to Inline KaTeX Math ($x$)"
        onClick={convertSelectionToInlineMath}
        className="px-2 py-1 rounded-lg hover:bg-hover text-textSecondary hover:text-textPrimary transition inline-flex items-center gap-1 text-xs font-mono"
      >
        <Sigma className="w-3.5 h-3.5 text-accent" />
        <span>$x$</span>
      </button>

      <span className="w-px h-4 bg-borderSubtle mx-0.5" />

      {/* Text Color */}
      <button
        type="button"
        title="Text Color"
        onClick={() =>
          setActiveSubmenu((prev) => (prev === 'color' ? 'none' : 'color'))
        }
        className={`p-1.5 rounded-lg transition ${
          activeSubmenu === 'color'
            ? 'bg-hover text-textPrimary'
            : 'hover:bg-hover text-textSecondary hover:text-textPrimary'
        }`}
      >
        <Palette className="w-3.5 h-3.5" />
      </button>

      {/* Highlight Color */}
      <button
        type="button"
        title="Highlight Color"
        onClick={() =>
          setActiveSubmenu((prev) =>
            prev === 'highlight' ? 'none' : 'highlight'
          )
        }
        className={`p-1.5 rounded-lg transition ${
          editor.isActive('highlight') || activeSubmenu === 'highlight'
            ? 'bg-accent/20 text-accent'
            : 'hover:bg-hover text-textSecondary hover:text-textPrimary'
        }`}
      >
        <Highlighter className="w-3.5 h-3.5" />
      </button>

      {/* Link */}
      <button
        type="button"
        title="Add / Edit Link"
        onClick={openLinkEditor}
        className={`p-1.5 rounded-lg transition ${
          editor.isActive('link') || activeSubmenu === 'link'
            ? 'bg-accent/20 text-accent'
            : 'hover:bg-hover text-textSecondary hover:text-textPrimary'
        }`}
      >
        <Link2 className="w-3.5 h-3.5" />
      </button>

      {/* Popover Submenus */}
      {activeSubmenu === 'turnInto' && (
        <div className="absolute left-0 top-full mt-2 z-50 w-44 max-h-64 overflow-y-auto rounded-lg notion-popover p-1 text-xs">
          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-textMuted">
            Turn into
          </div>
          {TURN_INTO_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                turnBlockInto(editor, opt.id);
                setActiveSubmenu('none');
              }}
              className="w-full flex items-center justify-between px-2 py-1.5 rounded-md text-left text-textPrimary hover:bg-hover transition"
            >
              <span>{opt.label}</span>
              <span className="text-[10px] text-textMuted font-mono">
                {opt.shortLabel}
              </span>
            </button>
          ))}
        </div>
      )}

      {activeSubmenu === 'color' && (
        <div className="absolute left-1/2 -translate-x-1/2 top-full mt-2 z-50 p-2 rounded-lg notion-popover flex items-center gap-1.5">
          {NOTION_COLOR_TOKENS.map((c) => (
            <button
              key={c.id}
              type="button"
              title={`Text: ${c.label}`}
              onClick={() => {
                if (c.id === 'default') {
                  editor.chain().focus().unsetColor().run();
                } else {
                  editor.chain().focus().setColor(c.textVar).run();
                }
                setActiveSubmenu('none');
              }}
              className="w-5 h-5 rounded-md border border-borderStrong flex items-center justify-center text-[11px] font-semibold hover:bg-hover transition"
              style={{ color: c.textVar }}
            >
              A
            </button>
          ))}
        </div>
      )}

      {activeSubmenu === 'highlight' && (
        <div className="absolute left-1/2 -translate-x-1/2 top-full mt-2 z-50 p-2 rounded-lg notion-popover flex items-center gap-1.5">
          {NOTION_COLOR_TOKENS.map((h) => (
            <button
              key={h.id}
              type="button"
              title={`Highlight: ${h.label}`}
              onClick={() => {
                if (h.id === 'default') {
                  editor.chain().focus().unsetHighlight().run();
                } else {
                  editor
                    .chain()
                    .focus()
                    .setHighlight({ color: h.highlightVar })
                    .run();
                }
                setActiveSubmenu('none');
              }}
              className="w-5 h-5 rounded-md border border-borderStrong hover:scale-110 transition"
              style={{
                backgroundColor:
                  h.id === 'default' ? 'var(--bg-canvas)' : h.highlightVar,
              }}
            />
          ))}
        </div>
      )}

      {activeSubmenu === 'link' && (
        <div className="absolute right-0 top-full mt-2 z-50 w-72 p-2 rounded-xl bg-elevated border border-borderStrong shadow-2xl flex items-center gap-1.5">
          <input
            type="text"
            value={linkDraft}
            onChange={(e) => setLinkDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                applyLink();
              } else if (e.key === 'Escape') {
                setActiveSubmenu('none');
              }
            }}
            placeholder="Paste URL (https://...)"
            autoFocus
            className="flex-1 px-2.5 py-1 rounded-lg bg-canvas border border-borderSubtle text-xs text-textPrimary focus:outline-none focus:border-accent"
          />
          <button
            type="button"
            onClick={applyLink}
            title="Apply Link"
            className="p-1.5 rounded-lg bg-accent text-white hover:opacity-90"
          >
            <Check className="w-3.5 h-3.5" />
          </button>
          {editor.isActive('link') && (
            <button
              type="button"
              onClick={() => {
                editor.chain().focus().unsetLink().run();
                setActiveSubmenu('none');
              }}
              title="Remove Link"
              className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </BubbleMenu>
  );
};
