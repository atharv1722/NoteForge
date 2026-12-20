import type { ProseMirrorMark, ProseMirrorNode } from '../../shared/types';

export interface ParsedFrontmatter {
  title?: string;
  icon?: string;
  properties: Record<string, string>;
  body: string;
}

export interface MarkdownParseOptions {
  /** Resolves a relative image/file path to a stored asset URL (e.g. idb://... or /assets/...) */
  resolveAssetUrl?: (rawHref: string) => { url: string; filename?: string; size?: number; mimeType?: string } | null;
  /** Resolves a relative .md link to an imported NoteForge page */
  resolvePageLink?: (rawHref: string, label: string) => { pageId: string; title: string } | null;
  /** Keeps track of relative .md links so a later pass can rewrite them cleanly */
  onInternalLink?: (rawHref: string) => void;
}

/**
 * Strips Notion's trailing 32-char hex UUID (or hyphenated UUID) from a page/folder/file name.
 * Examples:
 *  - "Lecture Notes 1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d.md" -> "Lecture Notes"
 *  - "My Page 0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0" -> "My Page"
 *  - "export-all_1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d" -> "export-all"
 */
export function stripNotionUuid(rawName: string): string {
  let name = rawName;
  try {
    name = decodeURIComponent(name);
  } catch {
    // Keep raw if malformed encoding
  }
  // Remove known extensions first if present
  name = name.replace(/\.(md|markdown|csv)$/i, '');
  // Strip trailing hyphenated UUID or 32-hex UUID preceded by space/dash/underscore
  name = name.replace(/[\s_-]+[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, '');
  name = name.replace(/[\s_-]+[0-9a-f]{32}$/i, '');
  // If the entire name is just a 32-hex UUID, keep a fallback
  if (/^[0-9a-f]{32}$/i.test(name.trim())) {
    return 'Untitled';
  }
  return name.trim() || 'Untitled';
}

/**
 * Extracts YAML frontmatter (`--- ... ---`) cleanly so raw metadata is never dumped into the editor body.
 */
export function parseFrontmatter(markdown: string): ParsedFrontmatter {
  const normalized = markdown.replace(/\r\n/g, '\n');
  const properties: Record<string, string> = {};
  let title: string | undefined;
  let icon: string | undefined;
  let body = normalized;

  const fmMatch = normalized.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  if (fmMatch) {
    const yamlBlock = fmMatch[1];
    body = normalized.slice(fmMatch[0].length);
    for (const line of yamlBlock.split('\n')) {
      const kv = line.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
      if (!kv) continue;
      const key = kv[1].trim().toLowerCase();
      let val = kv[2].trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (!val) continue;
      properties[key] = val;
      if (key === 'title' && !title) title = val;
      if ((key === 'icon' || key === 'emoji') && !icon) icon = val;
    }
  }

  // Also strip leading Notion-style empty/metadata lines right under a top H1 title
  return { title, icon, properties, body };
}

function makeTextNode(text: string, marks?: ProseMirrorMark[]): ProseMirrorNode {
  const node: ProseMirrorNode = { type: 'text', text };
  if (marks && marks.length > 0) {
    node.marks = marks;
  }
  return node;
}

function isRelativeMarkdownLink(href: string): boolean {
  const trimmed = href.trim();
  if (!trimmed || /^(https?:|mailto:|tel:|#|idb:\/\/|\/assets\/|data:)/i.test(trimmed)) {
    return false;
  }
  const clean = trimmed.split('#')[0].split('?')[0];
  return /\.(md|markdown)$/i.test(clean);
}

function isImageHref(href: string): boolean {
  const clean = href.split('#')[0].split('?')[0];
  return /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i.test(clean);
}

function isAttachmentHref(href: string): boolean {
  const clean = href.split('#')[0].split('?')[0];
  return /\.(pdf|zip|docx?|xlsx?|pptx?|txt|m|c|cpp|h|py|json|csv)$/i.test(clean);
}

/**
 * Parses inline Markdown syntax (code, math, bold, italic, strike, underline, links, images)
 * into TipTap/ProseMirror inline nodes.
 */
export function parseInlineMarkdown(
  rawText: string,
  options: MarkdownParseOptions = {},
  inheritedMarks: ProseMirrorMark[] = []
): ProseMirrorNode[] {
  const nodes: ProseMirrorNode[] = [];
  let i = 0;

  const pushText = (t: string, marks: ProseMirrorMark[] = inheritedMarks) => {
    if (!t) return;
    const prev = nodes[nodes.length - 1];
    if (
      prev &&
      prev.type === 'text' &&
      JSON.stringify(prev.marks ?? []) === JSON.stringify(marks)
    ) {
      prev.text = (prev.text ?? '') + t;
    } else {
      nodes.push(makeTextNode(t, marks.length ? [...marks] : undefined));
    }
  };

  while (i < rawText.length) {
    const rest = rawText.slice(i);

    // Inline code: `...`
    const codeMatch = rest.match(/^`([^`\n]+)`/);
    if (codeMatch) {
      pushText(codeMatch[1], [...inheritedMarks, { type: 'code' }]);
      i += codeMatch[0].length;
      continue;
    }

    // Inline math: $...$ (avoid matching $$ or currency like "$5 and $10")
    const mathMatch = rest.match(/^\$(?!\$)([^\n$]+?)(?<!\s)\$/);
    if (mathMatch) {
      nodes.push({
        type: 'inlineMath',
        attrs: { latex: mathMatch[1].trim() },
      });
      i += mathMatch[0].length;
      continue;
    }

    // Inline underline: <u>...</u>
    const uMatch = rest.match(/^<u>([\s\S]*?)<\/u>/i);
    if (uMatch) {
      nodes.push(
        ...parseInlineMarkdown(uMatch[1], options, [
          ...inheritedMarks,
          { type: 'underline' },
        ])
      );
      i += uMatch[0].length;
      continue;
    }

    // Bold+Italic: ***...***
    const biMatch = rest.match(/^\*\*\*([^*]+?)\*\*\*/);
    if (biMatch) {
      nodes.push(
        ...parseInlineMarkdown(biMatch[1], options, [
          ...inheritedMarks,
          { type: 'bold' },
          { type: 'italic' },
        ])
      );
      i += biMatch[0].length;
      continue;
    }

    // Bold: **...** or __...__
    const boldMatch = rest.match(/^(\*\*|__)([\s\S]+?)\1/);
    if (boldMatch) {
      nodes.push(
        ...parseInlineMarkdown(boldMatch[2], options, [
          ...inheritedMarks,
          { type: 'bold' },
        ])
      );
      i += boldMatch[0].length;
      continue;
    }

    // Strikethrough: ~~...~~
    const strikeMatch = rest.match(/^~~([\s\S]+?)~~/);
    if (strikeMatch) {
      nodes.push(
        ...parseInlineMarkdown(strikeMatch[1], options, [
          ...inheritedMarks,
          { type: 'strike' },
        ])
      );
      i += strikeMatch[0].length;
      continue;
    }

    // Italic: *...*
    const italicMatch = rest.match(/^\*([^*\n]+?)\*/);
    if (italicMatch) {
      nodes.push(
        ...parseInlineMarkdown(italicMatch[1], options, [
          ...inheritedMarks,
          { type: 'italic' },
        ])
      );
      i += italicMatch[0].length;
      continue;
    }

    // Inline image: ![alt](src)
    const imgMatch = rest.match(/^!\[([^\]]*)\]\(([^)]+)\)/);
    if (imgMatch) {
      const alt = imgMatch[1] || 'Image';
      const rawSrc = imgMatch[2].trim().replace(/^<|>$/g, '');
      const resolved = options.resolveAssetUrl?.(rawSrc);
      const src = resolved?.url ?? rawSrc;
      pushText(`[${alt}](${src})`, [
        ...inheritedMarks,
        { type: 'link', attrs: { href: src } },
      ]);
      i += imgMatch[0].length;
      continue;
    }

    // Link: [label](href)
    const linkMatch = rest.match(/^\[([^\]]+)\]\(([^)]+)\)/);
    if (linkMatch) {
      const label = linkMatch[1];
      const rawHref = linkMatch[2].trim().replace(/^<|>$/g, '');

      if (isRelativeMarkdownLink(rawHref)) {
        const resolvedPage = options.resolvePageLink?.(rawHref, label);
        if (resolvedPage) {
          nodes.push({
            type: 'pageLink',
            attrs: {
              pageId: resolvedPage.pageId,
              fallbackTitle: resolvedPage.title || label,
            },
          });
          i += linkMatch[0].length;
          continue;
        }
        options.onInternalLink?.(rawHref);
        pushText(label, [
          ...inheritedMarks,
          { type: 'link', attrs: { href: `noteforge-import://${rawHref}` } },
        ]);
        i += linkMatch[0].length;
        continue;
      }

      const resolvedAsset = options.resolveAssetUrl?.(rawHref);
      const finalHref = resolvedAsset?.url ?? rawHref;
      nodes.push(
        ...parseInlineMarkdown(label, options, [
          ...inheritedMarks,
          { type: 'link', attrs: { href: finalHref } },
        ])
      );
      i += linkMatch[0].length;
      continue;
    }

    // Escaped character
    if (rawText[i] === '\\' && i + 1 < rawText.length) {
      pushText(rawText[i + 1]);
      i += 2;
      continue;
    }

    pushText(rawText[i]);
    i += 1;
  }

  return nodes;
}

function makeParagraphNode(
  text: string,
  options: MarkdownParseOptions
): ProseMirrorNode {
  const inline = text ? parseInlineMarkdown(text, options) : [];
  return inline.length > 0
    ? { type: 'paragraph', content: inline }
    : { type: 'paragraph' };
}

function splitTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);

  const cells: string[] = [];
  let current = '';
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed[i] === '\\' && trimmed[i + 1] === '|') {
      current += '|';
      i++;
    } else if (trimmed[i] === '|') {
      cells.push(current.trim());
      current = '';
    } else {
      current += trimmed[i];
    }
  }
  cells.push(current.trim());
  return cells;
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('-')) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function parseTableAlignments(line: string): Array<'left' | 'center' | 'right'> {
  return splitTableRow(line).map((c) => {
    const starts = c.startsWith(':');
    const ends = c.endsWith(':');
    if (starts && ends) return 'center';
    if (ends) return 'right';
    return 'left';
  });
}

function normalizeCodeLang(rawLang: string): string {
  const l = rawLang.trim().toLowerCase();
  if (!l) return 'plaintext';
  const aliases: Record<string, string> = {
    'c++': 'cpp',
    cc: 'cpp',
    hpp: 'cpp',
    cs: 'csharp',
    'c#': 'csharp',
    py: 'python',
    js: 'javascript',
    ts: 'typescript',
    sh: 'bash',
    shell: 'bash',
    zsh: 'bash',
    ps1: 'powershell',
    pwsh: 'powershell',
    yml: 'yaml',
    md: 'markdown',
    m: 'matlab',
    rs: 'rust',
    rb: 'ruby',
    kt: 'kotlin',
    txt: 'plaintext',
    text: 'plaintext',
  };
  return aliases[l] ?? l;
}

function parseListBlock(
  lines: string[],
  startIndex: number,
  options: MarkdownParseOptions
): { node: ProseMirrorNode; nextIndex: number } {
  const firstMatch = lines[startIndex].match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/);
  const baseIndent = firstMatch ? firstMatch[1].length : 0;
  const firstMarker = firstMatch ? firstMatch[2] : '-';
  const isTaskList =
    /^(\s*)[-*+]\s+\[[ xX]\]\s+/.test(lines[startIndex]);
  const isOrdered = /^\d+\.$/.test(firstMarker);

  const listType = isTaskList
    ? 'taskList'
    : isOrdered
    ? 'orderedList'
    : 'bulletList';

  const items: ProseMirrorNode[] = [];
  let i = startIndex;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) break;

    const itemMatch = line.match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/);
    if (!itemMatch) break;

    const indent = itemMatch[1].length;
    if (indent < baseIndent) break;

    if (indent === baseIndent) {
      const marker = itemMatch[2];
      const itemIsTask = /^\[([ xX])\]\s+(.*)$/.exec(itemMatch[3]);
      const itemIsOrdered = /^\d+\.$/.test(marker);

      // Stop if switching list kind at same indentation level
      if (isTaskList && !itemIsTask) break;
      if (!isTaskList && isOrdered !== itemIsOrdered) break;

      const textContent = itemIsTask ? itemIsTask[2] : itemMatch[3];
      const checked = itemIsTask ? itemIsTask[1].toLowerCase() === 'x' : false;

      const childBlocks: ProseMirrorNode[] = [
        makeParagraphNode(textContent, options),
      ];

      i++;
      // Consume nested list items or continuation lines
      while (i < lines.length) {
        const nextLine = lines[i];
        if (!nextLine.trim()) break;
        const nextMatch = nextLine.match(/^(\s*)([-*+]|\d+\.)\s+/);
        if (nextMatch && nextMatch[1].length > baseIndent) {
          const nested = parseListBlock(lines, i, options);
          childBlocks.push(nested.node);
          i = nested.nextIndex;
        } else if (
          nextMatch &&
          nextMatch[1].length <= baseIndent
        ) {
          break;
        } else if (/^\s{2,}\S/.test(nextLine)) {
          // Continuation paragraph inside list item
          childBlocks.push(makeParagraphNode(nextLine.trim(), options));
          i++;
        } else {
          break;
        }
      }

      if (isTaskList) {
        items.push({
          type: 'taskItem',
          attrs: { checked },
          content: childBlocks,
        });
      } else {
        items.push({
          type: 'listItem',
          content: childBlocks,
        });
      }
    } else {
      // Unexpected deeper indent without parent -> attach to previous item
      const nested = parseListBlock(lines, i, options);
      if (items.length > 0) {
        items[items.length - 1].content = [
          ...(items[items.length - 1].content ?? []),
          nested.node,
        ];
      }
      i = nested.nextIndex;
    }
  }

  return {
    node: { type: listType, content: items },
    nextIndex: i,
  };
}

function detectCalloutHeader(
  firstLine: string
): { icon: string; variant: string; rest: string } | null {
  // GitHub/Notion-style alerts: [!NOTE], [!WARNING], [!TIP], [!IMPORTANT], [!CAUTION]
  const alertMatch = firstLine.match(
    /^\[!(NOTE|INFO|TIP|SUCCESS|WARNING|IMPORTANT|CAUTION|ERROR)\]\s*(.*)$/i
  );
  if (alertMatch) {
    const kind = alertMatch[1].toUpperCase();
    const map: Record<string, { icon: string; variant: string }> = {
      NOTE: { icon: '📘', variant: 'blue' },
      INFO: { icon: '💡', variant: 'blue' },
      TIP: { icon: '✅', variant: 'green' },
      SUCCESS: { icon: '✅', variant: 'green' },
      WARNING: { icon: '⚠️', variant: 'yellow' },
      IMPORTANT: { icon: '📌', variant: 'purple' },
      CAUTION: { icon: '⚠️', variant: 'orange' },
      ERROR: { icon: '🔥', variant: 'red' },
    };
    const meta = map[kind] ?? { icon: '💡', variant: 'gray' };
    return { ...meta, rest: alertMatch[2] || '' };
  }

  // Leading emoji callout exported by NoteForge/Notion: e.g. "> 💡 Note text"
  const emojiMatch = firstLine.match(
    /^(💡|📘|⚠️|🧠|⚡|📡|🧮|🔬|✅|📌|🔥|🎯|❗|ℹ️|📝|🚨)\s+(.*)$/
  );
  if (emojiMatch) {
    const em = emojiMatch[1];
    const variantMap: Record<string, string> = {
      '⚠️': 'yellow',
      '🚨': 'red',
      '🔥': 'orange',
      '✅': 'green',
      '📘': 'blue',
      'ℹ️': 'blue',
      '🧠': 'purple',
    };
    return {
      icon: em,
      variant: variantMap[em] ?? 'gray',
      rest: emojiMatch[2],
    };
  }

  return null;
}

/**
 * Parses Markdown blocks recursively into an array of ProseMirror block nodes.
 */
export function parseMarkdownBlocks(
  markdown: string,
  options: MarkdownParseOptions = {}
): ProseMirrorNode[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: ProseMirrorNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // 1. HTML <details><summary>...</summary>...</details> -> Toggle Block
    if (/^<details(?:\s[^>]*)?>/i.test(trimmed)) {
      let depth = 0;
      const start = i;
      while (i < lines.length) {
        const l = lines[i];
        const opens = (l.match(/<details(?:\s[^>]*)?>/gi) ?? []).length;
        const closes = (l.match(/<\/details>/gi) ?? []).length;
        depth += opens - closes;
        i++;
        if (depth <= 0) break;
      }

      const rawDetails = lines.slice(start, i).join('\n');
      const inner = rawDetails
        .replace(/^[\s\S]*?<details(?:\s[^>]*)?>/i, '')
        .replace(/<\/details>\s*$/i, '')
        .trim();

      let summaryText = 'Toggle';
      let bodyText = inner;
      const summaryMatch = inner.match(/<summary(?:\s[^>]*)?>([\s\S]*?)<\/summary>/i);
      if (summaryMatch) {
        summaryText = summaryMatch[1].replace(/<[^>]+>/g, '').trim() || 'Toggle';
        bodyText = inner.replace(summaryMatch[0], '').trim();
      }

      const openAttr = /^<details[^>]*\bopen\b/i.test(trimmed);
      const bodyBlocks = bodyText
        ? parseMarkdownBlocks(bodyText, options)
        : [];
      if (bodyBlocks.length === 0) {
        bodyBlocks.push({ type: 'paragraph' });
      }

      blocks.push({
        type: 'toggleBlock',
        attrs: { open: openAttr, level: 0 },
        content: [
          {
            type: 'toggleSummary',
            content: summaryText ? parseInlineMarkdown(summaryText, options) : undefined,
          },
          ...bodyBlocks,
        ],
      });
      continue;
    }

    // 2. Fenced Code Block: ```lang ... ```
    const fenceMatch = trimmed.match(/^(`{3,}|~{3,})([a-zA-Z0-9+#_-]*)\s*$/);
    if (fenceMatch) {
      const fence = fenceMatch[1];
      const lang = normalizeCodeLang(fenceMatch[2] || 'plaintext');
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(fence)) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++; // skip closing fence
      const codeText = codeLines.join('\n');
      blocks.push({
        type: 'codeBlock',
        attrs: { language: lang, showLineNumbers: true },
        content: codeText ? [{ type: 'text', text: codeText }] : undefined,
      });
      continue;
    }

    // 3. Display Math Block: $$ ... $$ (single-line or multi-line)
    if (trimmed.startsWith('$$')) {
      const singleLine = trimmed.match(/^\$\$([\s\S]+?)\$\$$/);
      if (singleLine) {
        blocks.push({
          type: 'mathBlock',
          attrs: { latex: singleLine[1].trim() },
        });
        i++;
        continue;
      }

      const mathLines: string[] = [];
      const afterOpen = trimmed.slice(2).trim();
      if (afterOpen) mathLines.push(afterOpen);
      i++;
      while (i < lines.length) {
        const ml = lines[i];
        const mTrim = ml.trim();
        if (mTrim.endsWith('$$')) {
          const beforeClose = mTrim.slice(0, -2).trim();
          if (beforeClose) mathLines.push(beforeClose);
          i++;
          break;
        }
        mathLines.push(ml);
        i++;
      }
      blocks.push({
        type: 'mathBlock',
        attrs: { latex: mathLines.join('\n').trim() },
      });
      continue;
    }

    // 4. Horizontal Rule
    if (/^(?:---+|\*\*\*+|___+)$/.test(trimmed)) {
      blocks.push({ type: 'horizontalRule' });
      i++;
      continue;
    }

    // 5. Heading (# .. ###)
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      const rawLevel = headingMatch[1].length;
      const level = Math.min(3, Math.max(1, rawLevel));
      const text = headingMatch[2].trim();
      // Recognize NoteForge toggle-heading marker (e.g. "## ▼ Section")
      const toggleHeadMatch = text.match(/^▼\s+(.*)$/);
      if (toggleHeadMatch && i + 1 < lines.length) {
        blocks.push({
          type: 'heading',
          attrs: { level },
          content: parseInlineMarkdown(toggleHeadMatch[1], options),
        });
      } else {
        blocks.push({
          type: 'heading',
          attrs: { level },
          content: text ? parseInlineMarkdown(text, options) : undefined,
        });
      }
      i++;
      continue;
    }

    // 6. Table (pipe table with separator row)
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headerCells = splitTableRow(line);
      const alignments = parseTableAlignments(lines[i + 1]);
      const rows: ProseMirrorNode[] = [];

      rows.push({
        type: 'tableRow',
        content: headerCells.map((cellText, cIdx) => ({
          type: 'tableHeader',
          attrs: { textAlign: alignments[cIdx] ?? 'left' },
          content: [makeParagraphNode(cellText, options)],
        })),
      });

      i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        const rowCells = splitTableRow(lines[i]);
        while (rowCells.length < headerCells.length) rowCells.push('');
        rows.push({
          type: 'tableRow',
          content: rowCells.slice(0, headerCells.length).map((cellText, cIdx) => ({
            type: 'tableCell',
            attrs: { textAlign: alignments[cIdx] ?? 'left' },
            content: [makeParagraphNode(cellText, options)],
          })),
        });
        i++;
      }

      blocks.push({ type: 'table', content: rows });
      continue;
    }

    // 7. Blockquote / Callout
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      const callout = detectCalloutHeader(quoteLines[0] ?? '');
      if (callout) {
        const bodyLines = [callout.rest, ...quoteLines.slice(1)].filter(
          (l, idx) => idx > 0 || l.trim().length > 0
        );
        const innerBlocks = parseMarkdownBlocks(bodyLines.join('\n'), options);
        blocks.push({
          type: 'calloutBlock',
          attrs: { icon: callout.icon, showIcon: true, variant: callout.variant },
          content: innerBlocks.length > 0 ? innerBlocks : [{ type: 'paragraph' }],
        });
      } else {
        const innerBlocks = parseMarkdownBlocks(quoteLines.join('\n'), options);
        blocks.push({
          type: 'blockquote',
          content: innerBlocks.length > 0 ? innerBlocks : [{ type: 'paragraph' }],
        });
      }
      continue;
    }

    // 8. Lists (Task / Bulleted / Ordered)
    if (/^(\s*)([-*+]|\d+\.)\s+/.test(line)) {
      const parsed = parseListBlock(lines, i, options);
      blocks.push(parsed.node);
      i = parsed.nextIndex;
      continue;
    }

    // 9. Standalone Image: ![alt](src)
    const imgOnlyMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (imgOnlyMatch) {
      const alt = imgOnlyMatch[1].trim();
      const rawSrc = imgOnlyMatch[2].trim().replace(/^<|>$/g, '');
      const resolved = options.resolveAssetUrl?.(rawSrc);
      let caption = '';
      if (
        i + 1 < lines.length &&
        /^\*[^*]+\*$/.test(lines[i + 1].trim())
      ) {
        caption = lines[i + 1].trim().slice(1, -1);
        i++;
      }
      blocks.push({
        type: 'imageBlock',
        attrs: {
          src: resolved?.url ?? rawSrc,
          alt: alt || 'Imported image',
          caption,
          width: 85,
          align: 'center',
        },
      });
      i++;
      continue;
    }

    // 10. Standalone File / PDF Attachment link
    const fileMatch = trimmed.match(
      /^(?:📎\s*)?(?:\*\*)?\[([^\]]+)\]\(([^)]+)\)(?:\*\*)?(?:\s*\*\([^)]+\)\*)?$/
    );
    if (fileMatch) {
      const label = fileMatch[1].trim();
      const rawHref = fileMatch[2].trim().replace(/^<|>$/g, '');
      if (isAttachmentHref(rawHref) && !isImageHref(rawHref)) {
        const resolved = options.resolveAssetUrl?.(rawHref);
        if (resolved || /^(\.\.?\/|\/assets\/|idb:\/\/)/.test(rawHref)) {
          blocks.push({
            type: 'fileAttachment',
            attrs: {
              url: resolved?.url ?? rawHref,
              filename: resolved?.filename ?? label,
              size: resolved?.size ?? 0,
              mimeType:
                resolved?.mimeType ??
                (/\.pdf$/i.test(rawHref)
                  ? 'application/pdf'
                  : 'application/octet-stream'),
            },
          });
          i++;
          continue;
        }
      }
    }

    // 11. Standard Paragraph (merge consecutive plain text lines)
    const paraLines: string[] = [trimmed];
    i++;
    while (i < lines.length) {
      const next = lines[i];
      const nextTrim = next.trim();
      if (
        !nextTrim ||
        /^#{1,6}\s/.test(nextTrim) ||
        /^(`{3,}|~{3,})/.test(nextTrim) ||
        nextTrim.startsWith('$$') ||
        nextTrim.startsWith('>') ||
        /^<details(?:\s|>)/i.test(nextTrim) ||
        /^(?:---+|\*\*\*+|___+)$/.test(nextTrim) ||
        /^(\s*)([-*+]|\d+\.)\s+/.test(next) ||
        /^!\[[^\]]*\]\([^)]+\)$/.test(nextTrim) ||
        (next.includes('|') &&
          i + 1 < lines.length &&
          isTableSeparatorLine(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(nextTrim);
      i++;
    }

    blocks.push(makeParagraphNode(paraLines.join(' '), options));
  }

  return blocks.length > 0 ? blocks : [{ type: 'paragraph' }];
}

/**
 * Full Markdown document -> NoteForge page title/icon + TipTap doc AST.
 */
export function markdownToPageDoc(
  markdown: string,
  fallbackTitle: string,
  options: MarkdownParseOptions = {}
): { title: string; icon: string; doc: ProseMirrorNode } {
  const fm = parseFrontmatter(markdown);
  let title = fm.title?.trim() || fallbackTitle.trim() || 'Untitled';
  const icon = fm.icon?.trim() || '';
  let body = fm.body.trimStart();

  // If the first block is an H1 title matching the page title (Notion export convention),
  // extract it as the page title and avoid duplicating it in the editor body.
  const firstH1 = body.match(/^#\s+([^\n]+)(?:\n+|$)/);
  if (firstH1) {
    const h1Text = firstH1[1].trim();
    if (!fm.title) {
      title = stripNotionUuid(h1Text);
    }
    body = body.slice(firstH1[0].length);
  }

  const content = parseMarkdownBlocks(body, options);
  return {
    title: title || 'Untitled',
    icon,
    doc: { type: 'doc', content },
  };
}

/**
 * RFC-4180 CSV parser converting rows into a formatted TipTap table document.
 */
export function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const text = csvText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) {
      rows.push(row);
    }
  }
  return rows;
}

export function csvToProseMirrorDoc(csvText: string): ProseMirrorNode {
  const rows = parseCsvRows(csvText);
  if (rows.length === 0) {
    return { type: 'doc', content: [{ type: 'paragraph' }] };
  }
  const colCount = Math.max(...rows.map((r) => r.length), 1);
  const tableRows: ProseMirrorNode[] = rows.map((row, rIdx) => {
    const padded = [...row];
    while (padded.length < colCount) padded.push('');
    return {
      type: 'tableRow',
      content: padded.map((cellVal) => ({
        type: rIdx === 0 ? 'tableHeader' : 'tableCell',
        attrs: { textAlign: 'left' },
        content: [
          cellVal
            ? { type: 'paragraph', content: [{ type: 'text', text: cellVal }] }
            : { type: 'paragraph' },
        ],
      })),
    };
  });

  return {
    type: 'doc',
    content: [{ type: 'table', content: tableRows }],
  };
}
