import React, { useEffect, useMemo, useRef, useState } from 'react';
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import { AllSelection, Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';
import { createLowlight } from 'lowlight';
import c from 'highlight.js/lib/languages/c';
import cpp from 'highlight.js/lib/languages/cpp';
import csharp from 'highlight.js/lib/languages/csharp';
import java from 'highlight.js/lib/languages/java';
import python from 'highlight.js/lib/languages/python';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import css from 'highlight.js/lib/languages/css';
import scss from 'highlight.js/lib/languages/scss';
import sql from 'highlight.js/lib/languages/sql';
import bash from 'highlight.js/lib/languages/bash';
import powershell from 'highlight.js/lib/languages/powershell';
import json from 'highlight.js/lib/languages/json';
import yaml from 'highlight.js/lib/languages/yaml';
import markdown from 'highlight.js/lib/languages/markdown';
import matlab from 'highlight.js/lib/languages/matlab';
import r from 'highlight.js/lib/languages/r';
import rust from 'highlight.js/lib/languages/rust';
import go from 'highlight.js/lib/languages/go';
import php from 'highlight.js/lib/languages/php';
import ruby from 'highlight.js/lib/languages/ruby';
import kotlin from 'highlight.js/lib/languages/kotlin';
import swift from 'highlight.js/lib/languages/swift';
import plaintext from 'highlight.js/lib/languages/plaintext';
import { Check, ChevronDown, Copy, Hash, Search, WrapText } from 'lucide-react';
import { useWorkspaceContext } from '../../../context/WorkspaceContext';

export const lowlight = createLowlight();
lowlight.register('c', c);
lowlight.register('cpp', cpp);
lowlight.register('csharp', csharp);
lowlight.register('java', java);
lowlight.register('python', python);
lowlight.register('javascript', javascript);
lowlight.register('typescript', typescript);
lowlight.register('jsx', javascript);
lowlight.register('tsx', typescript);
lowlight.register('html', xml);
lowlight.register('xml', xml);
lowlight.register('css', css);
lowlight.register('scss', scss);
lowlight.register('sql', sql);
lowlight.register('bash', bash);
lowlight.register('powershell', powershell);
lowlight.register('json', json);
lowlight.register('yaml', yaml);
lowlight.register('markdown', markdown);
lowlight.register('matlab', matlab);
lowlight.register('r', r);
lowlight.register('rust', rust);
lowlight.register('go', go);
lowlight.register('php', php);
lowlight.register('ruby', ruby);
lowlight.register('kotlin', kotlin);
lowlight.register('swift', swift);
lowlight.register('plaintext', plaintext);

lowlight.registerAlias({
  cpp: ['c++', 'cc', 'hpp', 'cxx', 'h'],
  csharp: ['cs', 'c#'],
  python: ['py'],
  javascript: ['js', 'mjs', 'cjs'],
  typescript: ['ts', 'mts', 'cts'],
  html: ['htm', 'svg', 'markup'],
  bash: ['sh', 'shell', 'zsh'],
  powershell: ['ps1', 'ps', 'pwsh'],
  yaml: ['yml'],
  markdown: ['md'],
  matlab: ['m', 'octave'],
  rust: ['rs'],
  go: ['golang'],
  ruby: ['rb'],
  kotlin: ['kt', 'kts'],
  plaintext: ['text', 'txt'],
});

export interface LanguageOption {
  value: string;
  label: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { value: 'c', label: 'C' },
  { value: 'cpp', label: 'C++' },
  { value: 'csharp', label: 'C#' },
  { value: 'java', label: 'Java' },
  { value: 'python', label: 'Python' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'jsx', label: 'JSX' },
  { value: 'tsx', label: 'TSX' },
  { value: 'html', label: 'HTML' },
  { value: 'css', label: 'CSS' },
  { value: 'scss', label: 'SCSS' },
  { value: 'sql', label: 'SQL' },
  { value: 'bash', label: 'Bash' },
  { value: 'powershell', label: 'PowerShell' },
  { value: 'json', label: 'JSON' },
  { value: 'yaml', label: 'YAML' },
  { value: 'xml', label: 'XML' },
  { value: 'markdown', label: 'Markdown' },
  { value: 'matlab', label: 'MATLAB' },
  { value: 'r', label: 'R' },
  { value: 'rust', label: 'Rust' },
  { value: 'go', label: 'Go' },
  { value: 'php', label: 'PHP' },
  { value: 'ruby', label: 'Ruby' },
  { value: 'kotlin', label: 'Kotlin' },
  { value: 'swift', label: 'Swift' },
  { value: 'plaintext', label: 'Plain Text' },
];

const INDENT_UNIT = '  ';
const autoDedentPluginKey = new PluginKey('codeBlockAutoDedent');

const CodeBlockView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  editor,
}) => {
  const { isPrintMode } = useWorkspaceContext();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const language = String(node.attrs.language || 'plaintext').toLowerCase();
  const showLineNumbers = node.attrs.showLineNumbers !== false;
  const wrapLines = Boolean(node.attrs.wrapLines);

  const activeLangLabel =
    SUPPORTED_LANGUAGES.find((l) => l.value === language)?.label ??
    language.toUpperCase();

  const lineCount = useMemo(() => {
    const text = node.textContent || '';
    return Math.max(1, text.split('\n').length);
  }, [node.textContent]);

  useEffect(() => {
    if (!dropdownOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [dropdownOpen]);

  const filteredLanguages = SUPPORTED_LANGUAGES.filter(
    (l) =>
      !searchQuery.trim() ||
      l.label.toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
      l.value.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(node.textContent || '');
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = node.textContent || '';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <NodeViewWrapper
      spellCheck={false}
      className="noteforge-code-surface noteforge-avoid-break my-3 rounded-xl border border-borderSubtle bg-[var(--code-bg)] overflow-visible"
    >
      {/* Header Bar */}
      <div
        contentEditable={false}
        className="flex items-center justify-between px-3.5 py-2 border-b border-borderSubtle select-none text-xs"
      >
        <div className="relative" ref={dropdownRef}>
          {isPrintMode || !editor.isEditable ? (
            <span className="font-mono font-semibold text-[11px] uppercase tracking-wider text-textSecondary">
              {activeLangLabel}
            </span>
          ) : (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setDropdownOpen((prev) => !prev);
              }}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md font-mono text-xs font-medium text-textSecondary hover:text-textPrimary hover:bg-hover transition"
            >
              <span>{activeLangLabel}</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-70" />
            </button>
          )}

          {dropdownOpen && !isPrintMode && (
            <div className="absolute left-0 top-full mt-1.5 z-50 w-52 rounded-xl notion-popover p-1.5">
              <div className="relative mb-1">
                <Search className="w-3.5 h-3.5 text-textMuted absolute left-2 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setDropdownOpen(false);
                    if (e.key === 'Enter' && filteredLanguages[0]) {
                      e.preventDefault();
                      updateAttributes({ language: filteredLanguages[0].value });
                      setDropdownOpen(false);
                    }
                  }}
                  placeholder="Filter language..."
                  autoFocus
                  className="w-full pl-7 pr-2 py-1 text-xs rounded-md bg-canvas border border-borderSubtle text-textPrimary placeholder:text-textMuted focus:outline-none focus:border-accent"
                />
              </div>
              <div className="max-h-56 overflow-y-auto">
                {filteredLanguages.map((lang) => (
                  <button
                    key={lang.value}
                    type="button"
                    onClick={() => {
                      updateAttributes({ language: lang.value });
                      setDropdownOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs text-left transition ${
                      language === lang.value
                        ? 'bg-accent/15 text-accent font-medium'
                        : 'text-textPrimary hover:bg-hover'
                    }`}
                  >
                    <span>{lang.label}</span>
                    {language === lang.value && <Check className="w-3.5 h-3.5" />}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {!isPrintMode && (
          <div className="no-print flex items-center gap-1.5">
            {editor.isEditable && (
              <>
                <button
                  type="button"
                  title="Toggle word wrap"
                  onClick={() => updateAttributes({ wrapLines: !wrapLines })}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition ${
                    wrapLines
                      ? 'bg-hover text-textPrimary'
                      : 'text-textMuted hover:text-textPrimary hover:bg-hover'
                  }`}
                >
                  <WrapText className="w-3 h-3" />
                  <span>Wrap</span>
                </button>

                <button
                  type="button"
                  title="Toggle line numbers"
                  onClick={() =>
                    updateAttributes({ showLineNumbers: !showLineNumbers })
                  }
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition ${
                    showLineNumbers
                      ? 'bg-hover text-textPrimary'
                      : 'text-textMuted hover:text-textPrimary hover:bg-hover'
                  }`}
                >
                  <Hash className="w-3 h-3" />
                  <span>Lines</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleCopy}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition ${
                copied
                  ? 'bg-emerald-500/20 text-emerald-400'
                  : 'text-textSecondary hover:text-textPrimary hover:bg-hover'
              }`}
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Code Body */}
      <div className="flex overflow-x-auto text-[13.5px] leading-[1.65] font-mono">
        {showLineNumbers && (
          <div
            contentEditable={false}
            aria-hidden="true"
            className="select-none py-3.5 pl-3.5 pr-3 text-right text-textMuted/60 border-r border-borderSubtle/60 shrink-0 font-mono"
          >
            {Array.from({ length: lineCount }, (_, idx) => (
              <div key={idx + 1}>{idx + 1}</div>
            ))}
          </div>
        )}
        <pre
          spellCheck={false}
          className={`flex-1 m-0 py-3.5 px-4 bg-transparent ${
            wrapLines
              ? 'whitespace-pre-wrap break-words overflow-x-hidden'
              : 'overflow-x-auto'
          }`}
        >
          <NodeViewContent
            as="code"
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="off"
            className={`language-${language} block outline-none ${
              wrapLines ? 'whitespace-pre-wrap break-words' : ''
            }`}
          />
        </pre>
      </div>
    </NodeViewWrapper>
  );
};

export const CustomCodeBlock = CodeBlockLowlight.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      language: {
        default: 'c',
        parseHTML: (element) => {
          const langAttr = element.getAttribute('data-language');
          if (langAttr) return langAttr;
          const codeEl = element.querySelector('code');
          const cls = codeEl?.getAttribute('class') || '';
          const match = cls.match(/language-([a-z0-9+#-]+)/i);
          return match ? match[1].toLowerCase() : 'plaintext';
        },
        renderHTML: (attributes) => ({
          'data-language': attributes.language || 'plaintext',
        }),
      },
      showLineNumbers: {
        default: true,
        parseHTML: (element) =>
          element.getAttribute('data-line-numbers') !== 'false',
        renderHTML: (attributes) => ({
          'data-line-numbers': attributes.showLineNumbers !== false ? 'true' : 'false',
        }),
      },
      wrapLines: {
        default: false,
        parseHTML: (element) =>
          element.getAttribute('data-wrap-lines') === 'true',
        renderHTML: (attributes) => ({
          'data-wrap-lines': attributes.wrapLines ? 'true' : 'false',
        }),
      },
    };
  },

  addProseMirrorPlugins() {
    return [
      ...(this.parent?.() ?? []),
      new Plugin({
        key: autoDedentPluginKey,
        props: {
          handleTextInput(view, from, to, text) {
            if (text !== '}') return false;
            const { state } = view;
            const { $from } = state.selection;
            if ($from.parent.type.name !== 'codeBlock') return false;

            const blockStart = $from.start();
            const blockText = $from.parent.textContent;
            const relFrom = from - blockStart;
            const lineStart = blockText.lastIndexOf('\n', Math.max(0, relFrom - 1)) + 1;
            const beforeCursor = blockText.slice(lineStart, relFrom);

            // Auto-dedent only when typing '}' on a whitespace-only indented line
            if (/^[ \t]+$/.test(beforeCursor)) {
              const dedented = beforeCursor.endsWith(INDENT_UNIT)
                ? beforeCursor.slice(0, -INDENT_UNIT.length)
                : beforeCursor.endsWith('\t') || beforeCursor.endsWith(' ')
                ? beforeCursor.slice(0, -1)
                : beforeCursor;
              const tr = state.tr.insertText(
                `${dedented}}`,
                blockStart + lineStart,
                to
              );
              view.dispatch(tr);
              return true;
            }
            return false;
          },
        },
      }),
    ];
  },

  addKeyboardShortcuts() {
    return {
      ...this.parent?.(),

      // Smart Ctrl+A / Cmd+A: first press selects entire code block; second press selects whole document
      'Mod-a': ({ editor }) => {
        const { state, view } = editor;
        const { $from, from, to } = state.selection;
        if ($from.parent.type.name !== 'codeBlock') return false;

        const blockStart = $from.start();
        const blockEnd = $from.end();
        const alreadyFullBlock = from === blockStart && to === blockEnd;

        if (alreadyFullBlock) {
          view.dispatch(state.tr.setSelection(new AllSelection(state.doc)));
          return true;
        }

        view.dispatch(
          state.tr.setSelection(TextSelection.create(state.doc, blockStart, blockEnd))
        );
        return true;
      },

      // VS Code-style auto-indent on Enter inside code blocks
      Enter: ({ editor }) => {
        const { state, view } = editor;
        const { $from, from, to } = state.selection;
        if ($from.parent.type.name !== 'codeBlock') return false;

        const blockStart = $from.start();
        const blockText = $from.parent.textContent;
        const relFrom = from - blockStart;
        const lineStart = blockText.lastIndexOf('\n', Math.max(0, relFrom - 1)) + 1;
        const beforeCursor = blockText.slice(lineStart, relFrom);

        const leadingMatch = beforeCursor.match(/^[ \t]*/);
        const leadingIndent = leadingMatch ? leadingMatch[0] : '';
        const trimmedBefore = beforeCursor.trimEnd();
        const shouldIndentMore =
          trimmedBefore.endsWith('{') ||
          trimmedBefore.endsWith(':') ||
          trimmedBefore.endsWith('(') ||
          trimmedBefore.endsWith('[');

        const nextIndent = shouldIndentMore
          ? `${leadingIndent}${INDENT_UNIT}`
          : leadingIndent;

        const tr = state.tr.insertText(`\n${nextIndent}`, from, to);
        view.dispatch(tr.scrollIntoView());
        return true;
      },

      Tab: ({ editor }) => {
        if (!editor.isActive('codeBlock')) return false;
        const { state, view } = editor;
        const { from, to, empty, $from } = state.selection;
        if ($from.parent.type.name !== 'codeBlock') return false;

        if (empty) {
          view.dispatch(state.tr.insertText(INDENT_UNIT, from, to));
          return true;
        }

        const blockStart = $from.start();
        const blockText = $from.parent.textContent;
        const relFrom = from - blockStart;
        const relTo = to - blockStart;

        const lineStart = blockText.lastIndexOf('\n', Math.max(0, relFrom - 1)) + 1;
        const selectedSegment = blockText.slice(lineStart, relTo);
        const indented = selectedSegment
          .split('\n')
          .map((line) => `${INDENT_UNIT}${line}`)
          .join('\n');

        const tr = state.tr.insertText(
          indented,
          blockStart + lineStart,
          blockStart + relTo
        );
        tr.setSelection(
          TextSelection.create(
            tr.doc,
            blockStart + lineStart,
            blockStart + lineStart + indented.length
          )
        );
        view.dispatch(tr);
        return true;
      },

      'Shift-Tab': ({ editor }) => {
        if (!editor.isActive('codeBlock')) return false;
        const { state, view } = editor;
        const { from, to, $from } = state.selection;
        if ($from.parent.type.name !== 'codeBlock') return false;

        const blockStart = $from.start();
        const blockText = $from.parent.textContent;
        const relFrom = from - blockStart;
        const relTo = to - blockStart;

        const lineStart = blockText.lastIndexOf('\n', Math.max(0, relFrom - 1)) + 1;
        const lineEndIdx = blockText.indexOf('\n', relTo);
        const effectiveEnd = lineEndIdx === -1 ? blockText.length : lineEndIdx;

        const segment = blockText.slice(lineStart, effectiveEnd);
        const outdented = segment
          .split('\n')
          .map((line) => {
            if (line.startsWith(INDENT_UNIT)) return line.slice(INDENT_UNIT.length);
            if (line.startsWith('\t') || line.startsWith(' ')) return line.slice(1);
            return line;
          })
          .join('\n');

        if (outdented !== segment) {
          const tr = state.tr.insertText(
            outdented,
            blockStart + lineStart,
            blockStart + effectiveEnd
          );
          const delta = segment.length - outdented.length;
          const nextTo = Math.max(blockStart + lineStart, to - delta);
          tr.setSelection(
            TextSelection.create(
              tr.doc,
              Math.max(blockStart + lineStart, from - Math.min(2, delta)),
              nextTo
            )
          );
          view.dispatch(tr);
        }
        return true;
      },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockView);
  },
}).configure({
  lowlight,
  defaultLanguage: 'c',
});
