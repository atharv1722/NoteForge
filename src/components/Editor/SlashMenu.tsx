import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Editor } from '@tiptap/react';
import {
  CheckSquare,
  ChevronRightSquare,
  Code2,
  Columns,
  Database,
  FileUp,
  FolderKanban,
  FunctionSquare,
  Globe,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  Lightbulb,
  Link2,
  List,
  ListOrdered,
  ListTree,
  Minus,
  Quote,
  RefreshCw,
  Sigma,
  Table as TableIcon,
  Type,
} from 'lucide-react';
import { createColumnsContent } from './extensions/ColumnsBlock';
import { createTabsContent } from './extensions/TabsBlock';
import { createSyncedBlockContent } from './extensions/SyncedBlock';

export type SlashCategory =
  | 'Basic'
  | 'Layout & Organization'
  | 'STEM & Code'
  | 'Media & Files';

export interface SlashCommandItem {
  id: string;
  title: string;
  description: string;
  category: SlashCategory;
  keywords: string[];
  shortcut?: string;
  icon: React.FC<{ className?: string }>;
  execute: (
    editor: Editor,
    triggerPageLink?: () => void,
    triggerCreateDatabase?: () => void
  ) => void;
}

const CATEGORY_ORDER: SlashCategory[] = [
  'Basic',
  'Layout & Organization',
  'STEM & Code',
  'Media & Files',
];

export const SLASH_COMMANDS: SlashCommandItem[] = [
  // ================= BASIC =================
  {
    id: 'text',
    title: 'Text',
    description: 'Start writing with plain text',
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
    description: 'Big section heading',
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
    description: 'Medium section heading',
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
    description: 'Small section heading',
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
    description: 'Toggles can hide and show content inside',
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
          content: [{ type: 'toggleSummary' }, { type: 'paragraph' }],
        })
        .run();
    },
  },
  {
    id: 'toggle-h1',
    title: 'Toggle Heading 1',
    description: 'Hide content inside a large heading',
    category: 'Basic',
    keywords: ['toggle heading 1', 'th1', 'collapsible h1'],
    icon: ChevronRightSquare,
    execute: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'toggleBlock',
          attrs: { open: true, level: 1 },
          content: [{ type: 'toggleSummary' }, { type: 'paragraph' }],
        })
        .run();
    },
  },
  {
    id: 'toggle-h2',
    title: 'Toggle Heading 2',
    description: 'Hide content inside a medium heading',
    category: 'Basic',
    keywords: ['toggle heading 2', 'th2', 'collapsible h2'],
    icon: ChevronRightSquare,
    execute: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'toggleBlock',
          attrs: { open: true, level: 2 },
          content: [{ type: 'toggleSummary' }, { type: 'paragraph' }],
        })
        .run();
    },
  },
  {
    id: 'toggle-h3',
    title: 'Toggle Heading 3',
    description: 'Hide content inside a small heading',
    category: 'Basic',
    keywords: ['toggle heading 3', 'th3', 'collapsible h3'],
    icon: ChevronRightSquare,
    execute: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'toggleBlock',
          attrs: { open: true, level: 3 },
          content: [{ type: 'toggleSummary' }, { type: 'paragraph' }],
        })
        .run();
    },
  },
  {
    id: 'bullet',
    title: 'Bulleted List',
    description: 'Create a simple bulleted list',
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
    description: 'Create a list with numbering',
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
    description: 'Track tasks with a to-do list',
    category: 'Basic',
    keywords: ['todo', 'task', 'checkbox', 'check', '[]'],
    shortcut: '[]',
    icon: CheckSquare,
    execute: (editor) => {
      editor.chain().focus().toggleTaskList().run();
    },
  },
  {
    id: 'quote',
    title: 'Quote',
    description: 'Capture a quote or theorem statement',
    category: 'Basic',
    keywords: ['quote', 'blockquote', '>'],
    shortcut: '>',
    icon: Quote,
    execute: (editor) => {
      editor.chain().focus().toggleBlockquote().run();
    },
  },
  {
    id: 'callout',
    title: 'Callout',
    description: 'Make writing stand out with an icon & color tint',
    category: 'Basic',
    keywords: ['callout', 'tip', 'note', 'alert', 'box', 'warning'],
    icon: Lightbulb,
    execute: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'calloutBlock',
          attrs: { icon: '💡', showIcon: true, variant: 'gray' },
          content: [{ type: 'paragraph' }],
        })
        .run();
    },
  },
  {
    id: 'divider',
    title: 'Divider',
    description: 'Visually divide blocks',
    category: 'Basic',
    keywords: ['hr', 'divider', 'line', '---'],
    shortcut: '---',
    icon: Minus,
    execute: (editor) => {
      editor.chain().focus().setHorizontalRule().run();
    },
  },
  {
    id: 'page-link',
    title: 'Link to Page',
    description: 'Link to another page in your workspace',
    category: 'Basic',
    keywords: ['link', 'page', 'mention', 'internal', '[['],
    shortcut: '[[',
    icon: Link2,
    execute: (_editor, triggerPageLink) => {
      triggerPageLink?.();
    },
  },

  // ================= LAYOUT & ORGANIZATION =================
  {
    id: 'database',
    title: 'Database (Full Page)',
    description: 'Create a structured database with Table, Board, List & Gallery views',
    category: 'Layout & Organization',
    keywords: ['database', 'db', 'kanban', 'board', 'gallery', 'tracker'],
    shortcut: '/database',
    icon: Database,
    execute: (_editor, _triggerPageLink, triggerCreateDatabase) => {
      triggerCreateDatabase?.();
    },
  },
  {
    id: 'linked-db',
    title: 'Linked View of Database',
    description: 'Embed a live view of an existing database with independent filters & sorts',
    category: 'Layout & Organization',
    keywords: ['linked-db', 'linked', 'embed database', 'view', 'db'],
    shortcut: '/linked-db',
    icon: Database,
    execute: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'linkedDatabase',
          attrs: { sourcePageId: '' },
        })
        .run();
    },
  },
  {
    id: '2col',
    title: '2 Columns',
    description: 'Create 2 resizable columns of blocks',
    category: 'Layout & Organization',
    keywords: ['2col', 'columns', 'two columns', 'layout', 'split'],
    shortcut: '/2col',
    icon: Columns,
    execute: (editor) => {
      editor.chain().focus().insertContent(createColumnsContent(2)).run();
    },
  },
  {
    id: '3col',
    title: '3 Columns',
    description: 'Create 3 resizable columns of blocks',
    category: 'Layout & Organization',
    keywords: ['3col', 'columns', 'three columns', 'layout'],
    shortcut: '/3col',
    icon: Columns,
    execute: (editor) => {
      editor.chain().focus().insertContent(createColumnsContent(3)).run();
    },
  },
  {
    id: '4col',
    title: '4 Columns',
    description: 'Create 4 resizable columns of blocks',
    category: 'Layout & Organization',
    keywords: ['4col', 'columns', 'four columns', 'layout'],
    shortcut: '/4col',
    icon: Columns,
    execute: (editor) => {
      editor.chain().focus().insertContent(createColumnsContent(4)).run();
    },
  },
  {
    id: 'tabs',
    title: 'Tabs',
    description: 'Organize sections into horizontal in-page tabs',
    category: 'Layout & Organization',
    keywords: ['tabs', 'tab', 'sections', 'panels', 'switch'],
    shortcut: '/tabs',
    icon: FolderKanban,
    execute: (editor) => {
      editor.chain().focus().insertContent(createTabsContent()).run();
    },
  },
  {
    id: 'toc',
    title: 'Table of Contents',
    description: 'Show an auto-updating outline of page headings',
    category: 'Layout & Organization',
    keywords: ['toc', 'table of contents', 'outline', 'headings', 'index'],
    shortcut: '/toc',
    icon: ListTree,
    execute: (editor) => {
      editor.chain().focus().insertContent({ type: 'tableOfContents' }).run();
    },
  },
  {
    id: 'sync',
    title: 'Synced Block',
    description: 'Sync content across multiple instances live',
    category: 'Layout & Organization',
    keywords: ['sync', 'synced', 'mirror', 'reusable', 'shared'],
    shortcut: '/sync',
    icon: RefreshCw,
    execute: (editor) => {
      editor.chain().focus().insertContent(createSyncedBlockContent()).run();
    },
  },

  // ================= STEM & CODE =================
  {
    id: 'code',
    title: 'Code Block',
    description: 'Syntax-highlighted code with line numbers & Copy',
    category: 'STEM & Code',
    keywords: ['code', 'c', 'cpp', 'python', 'js', 'ts', 'html', 'css', 'bash', 'sql', 'json', 'yaml', '```'],
    shortcut: '```',
    icon: Code2,
    execute: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'codeBlock',
          attrs: { language: 'typescript', showLineNumbers: true },
        })
        .run();
    },
  },
  {
    id: 'code-matlab',
    title: 'MATLAB Code Block',
    description: 'Pre-configured MATLAB syntax block',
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
    title: 'Block Equation (KaTeX)',
    description: 'Borderless display LaTeX equation',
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
    title: 'Inline Equation',
    description: 'Inline KaTeX math inside prose ($x$)',
    category: 'STEM & Code',
    keywords: ['inline math', 'sigma', 'formula', '$'],
    shortcut: '$x$',
    icon: Sigma,
    execute: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'inlineMath',
          attrs: { latex: 'x^2', autoEdit: true },
        })
        .run();
    },
  },
  {
    id: 'table',
    title: 'Table',
    description: '3×3 table with header row, column resize & KaTeX',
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

  // ================= MEDIA & FILES =================
  {
    id: 'image',
    title: 'Image',
    description: 'Upload or paste (Ctrl+V) PNG, JPG, WebP, or SVG',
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
    description: 'Attach a local PDF or reference file',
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
    id: 'embed',
    title: 'Embed (YouTube / PDF)',
    description: 'Embed a YouTube video, inline PDF preview, or web iframe',
    category: 'Media & Files',
    keywords: ['embed', 'youtube', 'video', 'pdf', 'iframe', 'media'],
    shortcut: '/embed',
    icon: Globe,
    execute: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'embedBlock',
          attrs: { url: '', kind: 'iframe', title: '', height: 460 },
        })
        .run();
    },
  },
];

function fuzzyMatch(item: SlashCommandItem, query: string): number {
  if (!query) return 1;
  const q = query.toLowerCase();
  const title = item.title.toLowerCase();
  if (item.id === q) return 110;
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
    const scored = SLASH_COMMANDS.map((cmd) => ({
      cmd,
      score: fuzzyMatch(cmd, query),
    })).filter((entry) => entry.score > 0);

    if (!query.trim()) {
      return scored.map((e) => e.cmd);
    }
    return scored.sort((a, b) => b.score - a.score).map((e) => e.cmd);
  }, [query]);

  const grouped = useMemo(() => {
    if (query.trim()) {
      return [{ category: 'Matches' as const, items: filtered }];
    }
    return CATEGORY_ORDER.map((cat) => ({
      category: cat,
      items: filtered.filter((item) => item.category === cat),
    })).filter((g) => g.items.length > 0);
  }, [filtered, query]);

  const flatOrdered = useMemo(
    () => grouped.flatMap((g) => g.items),
    [grouped]
  );

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        setSelectedIndex((prev) =>
          flatOrdered.length > 0 ? (prev + 1) % flatOrdered.length : 0
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        setSelectedIndex((prev) =>
          flatOrdered.length > 0
            ? (prev - 1 + flatOrdered.length) % flatOrdered.length
            : 0
        );
      } else if (e.key === 'Enter') {
        if (flatOrdered[selectedIndex]) {
          e.preventDefault();
          e.stopPropagation();
          onSelect(flatOrdered[selectedIndex]);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [flatOrdered, selectedIndex, onSelect, onClose]);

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

  const menuHeight = 360;
  const openUpward =
    window.innerHeight - coords.top < menuHeight && coords.top > menuHeight;
  const clampedLeft = Math.max(12, Math.min(coords.left, window.innerWidth - 340));
  const clampedTop = openUpward
    ? Math.max(12, coords.top - menuHeight - 24)
    : Math.max(12, Math.min(coords.top + 6, window.innerHeight - menuHeight));

  let runningIdx = 0;

  return createPortal(
    <div
      ref={menuRef}
      style={{ top: clampedTop, left: clampedLeft, zIndex: 9999 }}
      className="no-print fixed w-80 max-h-[360px] overflow-y-auto rounded-xl notion-popover p-1.5"
    >
      {flatOrdered.length === 0 ? (
        <div className="px-3 py-6 text-center text-xs text-textMuted">
          No matching block commands
        </div>
      ) : (
        grouped.map((group, gIdx) => (
          <div key={group.category} className={gIdx > 0 ? 'mt-2 pt-1.5 border-t border-borderSubtle' : ''}>
            <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-textMuted flex items-center justify-between">
              <span>
                {group.category}
                {gIdx === 0 && query ? ` — "${query}"` : ''}
              </span>
              {gIdx === 0 && <span>↑↓ Enter</span>}
            </div>

            {group.items.map((item) => {
              const idx = runningIdx++;
              const IconComp = item.icon;
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-slash-idx={idx}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => onSelect(item)}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-left transition ${
                    isSelected
                      ? 'bg-hover text-textPrimary'
                      : 'text-textPrimary hover:bg-hover/70'
                  }`}
                >
                  <div
                    className={`w-7 h-7 rounded-md border flex items-center justify-center shrink-0 ${
                      isSelected
                        ? 'border-accent/50 bg-accent/15 text-accent'
                        : 'border-borderSubtle bg-canvas/70 text-textSecondary'
                    }`}
                  >
                    <IconComp className="w-3.5 h-3.5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium truncate flex items-center justify-between gap-2">
                      <span>{item.title}</span>
                      {item.shortcut && (
                        <span className="font-mono text-[10px] text-textMuted px-1 py-0.5 rounded bg-canvas/80 border border-borderSubtle">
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
            })}
          </div>
        ))
      )}
    </div>,
    document.body
  );
};
