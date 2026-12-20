import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import {
  CheckSquare,
  ChevronRightSquare,
  Code2,
  FileUp,
  FunctionSquare,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  Lightbulb,
  Link2,
  List,
  ListOrdered,
  Minus,
  Quote,
  Sigma,
  Table as TableIcon,
  Type,
} from 'lucide-react';

export interface SlashCommandItem {
  id: string;
  title: string;
  description: string;
  category: 'Basic' | 'STEM & Code' | 'Media & Files';
  keywords: string[];
  shortcut?: string;
  icon: React.FC<{ className?: string }>;
  execute: (editor: Editor, triggerPageLink?: () => void) => void;
}

export const SLASH_COMMANDS: SlashCommandItem[] = [
  {
    id: 'text',
    title: 'Text',
    description: 'Plain lecture prose paragraph',
    category: 'Basic',
    keywords: ['p', 'paragraph', 'text'],
    icon: Type,
    execute: (editor) => {
      editor.chain().focus().setParagraph().run();
    },
  },
  {
    id: 'h1',
    title: 'Heading 1',
    description: 'Top-level unit or chapter heading',
    category: 'Basic',
    keywords: ['h1', 'heading', 'title', '#'],
    shortcut: '#',
    icon: Heading1,
    execute: (editor) => {
      editor.chain().focus().toggleHeading({ level: 1 }).run();
    },
  },
  {
    id: 'h2',
    title: 'Heading 2',
    description: 'Major topic section heading',
    category: 'Basic',
    keywords: ['h2', 'subheading', 'section', '##'],
    shortcut: '##',
    icon: Heading2,
    execute: (editor) => {
      editor.chain().focus().toggleHeading({ level: 2 }).run();
    },
  },
  {
    id: 'h3',
    title: 'Heading 3',
    description: 'Subsection or theorem heading',
    category: 'Basic',
    keywords: ['h3', 'subsection', '###'],
    shortcut: '###',
    icon: Heading3,
    execute: (editor) => {
      editor.chain().focus().toggleHeading({ level: 3 }).run();
    },
  },
  {
    id: 'toggle',
    title: 'Toggle List',
    description: 'Collapsible ▼ section for nested proofs & notes',
    category: 'Basic',
    keywords: ['toggle', 'collapse', 'dropdown', 'accordion', '>>'],
    shortcut: '>>',
    icon: ChevronRightSquare,
    execute: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'toggleBlock',
          attrs: { open: true, level: 0 },
          content: [
            { type: 'toggleSummary' },
            { type: 'paragraph' },
          ],
        })
        .run();
    },
  },
  {
    id: 'toggle-h2',
    title: 'Toggle Heading 2',
    description: 'Large collapsible ▼ section heading',
    category: 'Basic',
    keywords: ['toggle heading', 'th2', 'collapsible heading'],
    icon: ChevronRightSquare,
    execute: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'toggleBlock',
          attrs: { open: true, level: 2 },
          content: [
            { type: 'toggleSummary' },
            { type: 'paragraph' },
          ],
        })
        .run();
    },
  },
  {
    id: 'bullet',
    title: 'Bulleted List',
    description: 'Multi-level unordered bullet list',
    category: 'Basic',
    keywords: ['ul', 'bullet', 'list', '-'],
    shortcut: '-',
    icon: List,
    execute: (editor) => {
      editor.chain().focus().toggleBulletList().run();
    },
  },
  {
    id: 'numbered',
    title: 'Numbered List',
    description: 'Ordered derivation or step sequence',
    category: 'Basic',
    keywords: ['ol', 'numbered', 'ordered', '1.'],
    shortcut: '1.',
    icon: ListOrdered,
    execute: (editor) => {
      editor.chain().focus().toggleOrderedList().run();
    },
  },
  {
    id: 'todo',
    title: 'To-Do List',
    description: 'Interactive study or lab checklist',
    category: 'Basic',
    keywords: ['todo', 'task', 'checkbox', 'check', '[]'],
    shortcut: '[]',
    icon: CheckSquare,
    execute: (editor) => {
      editor.chain().focus().toggleTaskList().run();
    },
  },
  {
    id: 'callout',
    title: 'Callout Box',
    description: 'Highlighted definition, theorem, or exam tip box',
    category: 'Basic',
    keywords: ['callout', 'tip', 'note', 'alert', 'box', 'warning'],
    icon: Lightbulb,
    execute: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'calloutBlock',
          attrs: { icon: '💡', variant: 'info' },
          content: [{ type: 'paragraph' }],
        })
        .run();
    },
  },
  {
    id: 'quote',
    title: 'Blockquote',
    description: 'Academic quotation or theorem statement',
    category: 'Basic',
    keywords: ['quote', 'blockquote', '>'],
    shortcut: '>',
    icon: Quote,
    execute: (editor) => {
      editor.chain().focus().toggleBlockquote().run();
    },
  },
  {
    id: 'divider',
    title: 'Divider',
    description: 'Visual horizontal section rule',
    category: 'Basic',
    keywords: ['hr', 'divider', 'line', '---'],
    shortcut: '---',
    icon: Minus,
    execute: (editor) => {
      editor.chain().focus().setHorizontalRule().run();
    },
  },
  {
    id: 'code-c',
    title: 'Code Block (C / C++ / Python / ...)',
    description: 'Syntax-highlighted code with line numbers & Copy',
    category: 'STEM & Code',
    keywords: ['code', 'c', 'cpp', 'python', 'js', 'ts', 'bash', 'sql', '```'],
    shortcut: '```',
    icon: Code2,
    execute: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'codeBlock',
          attrs: { language: 'c', showLineNumbers: true },
        })
        .run();
    },
  },
  {
    id: 'code-matlab',
    title: 'MATLAB Code Block',
    description: 'Pre-configured MATLAB M-file syntax block',
    category: 'STEM & Code',
    keywords: ['matlab', 'matrix', 'mfile', 'octave', 'plot'],
    icon: Code2,
    execute: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'codeBlock',
          attrs: { language: 'matlab', showLineNumbers: true },
        })
        .run();
    },
  },
  {
    id: 'math-block',
    title: 'Display Math Block (KaTeX)',
    description: 'Centered LaTeX equation block with live preview drawer',
    category: 'STEM & Code',
    keywords: ['math', 'latex', 'katex', 'equation', 'formula', '$$'],
    shortcut: '$$',
    icon: FunctionSquare,
    execute: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'mathBlock',
          attrs: { latex: '', autoEdit: true },
        })
        .run();
    },
  },
  {
    id: 'inline-math',
    title: 'Inline Math Formula',
    description: 'Inline KaTeX formula inside prose ($formula$)',
    category: 'STEM & Code',
    keywords: ['inline math', 'sigma', 'complexity', 'big o', '$'],
    shortcut: '$x$',
    icon: Sigma,
    execute: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'inlineMath',
          attrs: { latex: 'O(n^2)', autoEdit: true },
        })
        .run();
    },
  },
  {
    id: 'table',
    title: 'Interactive Table',
    description: '3×3 grid supporting header row, column alignment & KaTeX',
    category: 'STEM & Code',
    keywords: ['table', 'grid', 'matrix', 'comparison', 'rows'],
    icon: TableIcon,
    execute: (editor) => {
      editor
        .chain()
        .focus()
        .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
        .run();
    },
  },
  {
    id: 'image',
    title: 'Image / Diagram',
    description: 'Upload or paste (Ctrl+V) local PNG, JPG, or SVG diagram',
    category: 'Media & Files',
    keywords: ['image', 'picture', 'diagram', 'svg', 'photo', 'upload'],
    icon: ImagePlus,
    execute: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'imageBlock',
          attrs: { src: '', width: 85, align: 'center' },
        })
        .run();
    },
  },
  {
    id: 'file',
    title: 'File / PDF Attachment',
    description: 'Attach local PDF or reference file to ./workspace_data/assets/',
    category: 'Media & Files',
    keywords: ['file', 'pdf', 'attachment', 'chip', 'upload', 'handout'],
    icon: FileUp,
    execute: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'fileAttachment',
          attrs: { url: '', filename: '', size: 0 },
        })
        .run();
    },
  },
  {
    id: 'page-link',
    title: 'Link to Page',
    description: 'Insert internal [[ link to another notebook page',
    category: 'Media & Files',
    keywords: ['link', 'page', 'mention', 'internal', '[['],
    shortcut: '[[',
    icon: Link2,
    execute: (_editor, triggerPageLink) => {
      triggerPageLink?.();
    },
  },
];

function fuzzyMatch(item: SlashCommandItem, query: string): number {
  if (!query) return 1;
  const q = query.toLowerCase();
  const title = item.title.toLowerCase();
  if (title.startsWith(q)) return 100;
  if (item.id.startsWith(q)) return 95;
  if (item.keywords.some((k) => k.startsWith(q))) return 90;
  if (title.includes(q)) return 75;
  if (item.keywords.some((k) => k.includes(q))) return 70;
  if (item.description.toLowerCase().includes(q)) return 55;

  // Subsequence fuzzy check
  let qi = 0;
  for (let i = 0; i < title.length && qi < q.length; i++) {
    if (title[i] === q[qi]) qi++;
  }
  return qi === q.length ? 35 : 0;
}

export const SlashMenu: React.FC<{
  query: string;
  coords: { top: number; left: number };
  onSelect: (item: SlashCommandItem) => void;
  onClose: () => void;
}> = ({ query, coords, onSelect, onClose }) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    return SLASH_COMMANDS.map((cmd) => ({
      cmd,
      score: fuzzyMatch(cmd, query),
    }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.cmd);
  }, [query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        setSelectedIndex((prev) =>
          filtered.length > 0 ? (prev + 1) % filtered.length : 0
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        setSelectedIndex((prev) =>
          filtered.length > 0
            ? (prev - 1 + filtered.length) % filtered.length
            : 0
        );
      } else if (e.key === 'Enter') {
        if (filtered[selectedIndex]) {
          e.preventDefault();
          e.stopPropagation();
          onSelect(filtered[selectedIndex]);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [filtered, selectedIndex, onSelect, onClose]);

  useEffect(() => {
    const activeEl = menuRef.current?.querySelector(
      `[data-slash-idx="${selectedIndex}"]`
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [onClose]);

  const clampedLeft = Math.min(coords.left, window.innerWidth - 340);
  const clampedTop = Math.min(coords.top + 6, window.innerHeight - 360);

  return (
    <div
      ref={menuRef}
      style={{ top: Math.max(12, clampedTop), left: Math.max(12, clampedLeft) }}
      className="no-print fixed z-50 w-80 max-h-80 overflow-y-auto rounded-xl bg-elevated border border-borderStrong shadow-2xl p-1.5"
    >
      <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-textMuted flex items-center justify-between">
        <span>Blocks {query ? `— "${query}"` : ''}</span>
        <span>↑↓ Enter</span>
      </div>

      {filtered.length === 0 ? (
        <div className="px-3 py-6 text-center text-xs text-textMuted">
          No matching block commands
        </div>
      ) : (
        filtered.map((item, idx) => {
          const IconComp = item.icon;
          const isSelected = idx === selectedIndex;
          return (
            <button
              key={item.id}
              type="button"
              data-slash-idx={idx}
              onMouseEnter={() => setSelectedIndex(idx)}
              onClick={() => onSelect(item)}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition ${
                isSelected
                  ? 'bg-accent/15 text-textPrimary'
                  : 'text-textPrimary hover:bg-hover'
              }`}
            >
              <div
                className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                  isSelected
                    ? 'border-accent/40 bg-accent/20 text-accent'
                    : 'border-borderSubtle bg-canvas/70 text-textSecondary'
                }`}
              >
                <IconComp className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-medium truncate flex items-center justify-between gap-2">
                  <span>{item.title}</span>
                  {item.shortcut && (
                    <span className="font-mono text-[10px] text-textMuted px-1.5 py-0.5 rounded bg-canvas/80 border border-borderSubtle">
                      {item.shortcut}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-textMuted truncate">
                  {item.description}
                </div>
              </div>
            </button>
          );
        })
      )}
    </div>
  );
};
