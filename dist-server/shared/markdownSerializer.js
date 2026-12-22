function formatFileSize(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0)
        return '0 B';
    if (bytes < 1024)
        return `${bytes} B`;
    if (bytes < 1024 * 1024)
        return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
function toRelativeAssetPath(src) {
    if (src.startsWith('/assets/')) {
        return `.${src}`;
    }
    return src;
}
function applyMarks(text, marks) {
    if (!marks || marks.length === 0 || !text)
        return text;
    const hasCode = marks.some((m) => m.type === 'code');
    if (hasCode) {
        const linkMark = marks.find((m) => m.type === 'link');
        const wrapped = `\`${text}\``;
        if (linkMark && linkMark.attrs?.href) {
            return `[${wrapped}](${String(linkMark.attrs.href)})`;
        }
        return wrapped;
    }
    let result = text;
    for (const mark of marks) {
        switch (mark.type) {
            case 'bold':
                result = `**${result}**`;
                break;
            case 'italic':
                result = `*${result}*`;
                break;
            case 'strike':
                result = `~~${result}~~`;
                break;
            case 'underline':
                result = `<u>${result}</u>`;
                break;
            case 'link':
                if (mark.attrs?.href) {
                    result = `[${result}](${String(mark.attrs.href)})`;
                }
                break;
            default:
                break;
        }
    }
    return result;
}
function serializeInline(nodes, pageLookup) {
    if (!nodes || nodes.length === 0)
        return '';
    return nodes
        .map((node) => {
        if (node.type === 'text') {
            return applyMarks(node.text ?? '', node.marks);
        }
        if (node.type === 'hardBreak') {
            return '  \n';
        }
        if (node.type === 'inlineMath') {
            const latex = String(node.attrs?.latex ?? '').trim();
            return latex ? `$${latex}$` : '';
        }
        if (node.type === 'pageLink') {
            const pageId = String(node.attrs?.pageId ?? '');
            const fallback = String(node.attrs?.fallbackTitle ?? 'Untitled');
            const resolved = pageLookup.get(pageId) ?? fallback;
            const sanitized = resolved.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '_') || 'Untitled';
            return `[${resolved}](./${sanitized}.md)`;
        }
        if (node.type === 'dateMention') {
            const isoDate = String(node.attrs?.isoDate ?? '');
            const reminder = Boolean(node.attrs?.reminder);
            return isoDate ? (reminder ? `⏰ @${isoDate}` : `@${isoDate}`) : '';
        }
        if (node.content) {
            return serializeInline(node.content, pageLookup);
        }
        return '';
    })
        .join('');
}
function serializeListItems(items, prefixFn, indent, pageLookup) {
    if (!items || items.length === 0)
        return '';
    const lines = [];
    items.forEach((item, idx) => {
        const prefix = prefixFn(idx, item);
        const children = item.content ?? [];
        if (children.length === 0) {
            lines.push(`${indent}${prefix}`);
            return;
        }
        children.forEach((child, childIdx) => {
            if (child.type === 'paragraph') {
                const text = serializeInline(child.content, pageLookup);
                if (childIdx === 0) {
                    lines.push(`${indent}${prefix}${text}`);
                }
                else {
                    lines.push(`${indent}  ${text}`);
                }
            }
            else if (child.type === 'bulletList' || child.type === 'orderedList' || child.type === 'taskList') {
                const nested = serializeBlock(child, pageLookup, `${indent}  `);
                if (nested)
                    lines.push(nested);
            }
            else {
                const nested = serializeBlock(child, pageLookup, `${indent}  `);
                if (nested) {
                    if (childIdx === 0) {
                        lines.push(`${indent}${prefix}${nested.trimStart()}`);
                    }
                    else {
                        lines.push(nested);
                    }
                }
            }
        });
    });
    return lines.join('\n');
}
function serializeTable(node, pageLookup) {
    const rows = (node.content ?? []).filter((r) => r.type === 'tableRow');
    if (rows.length === 0)
        return '';
    const matrix = [];
    const alignments = [];
    rows.forEach((row, rIdx) => {
        const cells = row.content ?? [];
        const rowValues = [];
        cells.forEach((cell, cIdx) => {
            if (rIdx === 0) {
                const align = cell.attrs?.textAlign;
                alignments[cIdx] = align === 'center' || align === 'right' ? align : 'left';
            }
            const cellParagraphs = (cell.content ?? [])
                .map((block) => serializeInline(block.content, pageLookup).trim())
                .filter(Boolean);
            const cellText = cellParagraphs.join('<br>').replace(/\|/g, '\\|');
            rowValues.push(cellText || ' ');
        });
        matrix.push(rowValues);
    });
    const colCount = Math.max(...matrix.map((r) => r.length), 1);
    const normalizeRow = (r) => {
        const padded = [...r];
        while (padded.length < colCount)
            padded.push(' ');
        return `| ${padded.join(' | ')} |`;
    };
    const separatorCells = Array.from({ length: colCount }, (_, idx) => {
        const align = alignments[idx] ?? 'left';
        if (align === 'center')
            return ':---:';
        if (align === 'right')
            return '---:';
        return ':---';
    });
    const output = [];
    output.push(normalizeRow(matrix[0]));
    output.push(`| ${separatorCells.join(' | ')} |`);
    for (let i = 1; i < matrix.length; i++) {
        output.push(normalizeRow(matrix[i]));
    }
    return output.join('\n');
}
function serializeBlock(node, pageLookup, indent = '') {
    switch (node.type) {
        case 'paragraph': {
            return `${indent}${serializeInline(node.content, pageLookup)}`;
        }
        case 'heading': {
            const level = Math.min(Math.max(Number(node.attrs?.level ?? 1), 1), 6);
            const hashes = '#'.repeat(level);
            return `${hashes} ${serializeInline(node.content, pageLookup)}`;
        }
        case 'toggleBlock': {
            const children = node.content ?? [];
            const summaryNode = children.find((c) => c.type === 'toggleSummary');
            const bodyNodes = children.filter((c) => c.type !== 'toggleSummary');
            const summaryText = summaryNode
                ? serializeInline(summaryNode.content, pageLookup).trim()
                : 'Toggle';
            const bodyMd = bodyNodes
                .map((child) => serializeBlock(child, pageLookup, indent))
                .filter((s) => s.trim().length > 0)
                .join('\n\n');
            return bodyMd
                ? `<details>\n<summary>${summaryText}</summary>\n\n${bodyMd}\n\n</details>`
                : `<details>\n<summary>${summaryText}</summary>\n</details>`;
        }
        case 'codeBlock': {
            const lang = String(node.attrs?.language ?? 'plaintext').trim();
            const langTag = lang === 'plaintext' ? '' : lang;
            const code = (node.content ?? []).map((c) => c.text ?? '').join('');
            return `\`\`\`${langTag}\n${code}\n\`\`\``;
        }
        case 'mathBlock': {
            const latex = String(node.attrs?.latex ?? '').trim();
            return `$$\n${latex}\n$$`;
        }
        case 'calloutBlock': {
            const icon = String(node.attrs?.icon ?? '💡');
            const inner = (node.content ?? [])
                .map((c) => serializeBlock(c, pageLookup))
                .filter(Boolean)
                .join('\n\n');
            const lines = inner.split('\n');
            return lines
                .map((line, i) => (i === 0 ? `> ${icon} ${line}` : `> ${line}`))
                .join('\n');
        }
        case 'blockquote': {
            const inner = (node.content ?? [])
                .map((c) => serializeBlock(c, pageLookup))
                .filter(Boolean)
                .join('\n\n');
            return inner
                .split('\n')
                .map((l) => `> ${l}`)
                .join('\n');
        }
        case 'bulletList': {
            return serializeListItems(node.content, () => '- ', indent, pageLookup);
        }
        case 'orderedList': {
            const start = Number(node.attrs?.start ?? 1);
            return serializeListItems(node.content, (i) => `${start + i}. `, indent, pageLookup);
        }
        case 'taskList': {
            return serializeListItems(node.content, (_, item) => (item.attrs?.checked ? '- [x] ' : '- [ ] '), indent, pageLookup);
        }
        case 'table': {
            return serializeTable(node, pageLookup);
        }
        case 'imageBlock': {
            const src = toRelativeAssetPath(String(node.attrs?.src ?? ''));
            const caption = String(node.attrs?.caption ?? '').trim();
            const alt = String(node.attrs?.alt ?? caption ?? 'Diagram').trim() || 'Diagram';
            if (caption) {
                return `![${alt}](${src})\n*${caption}*`;
            }
            return `![${alt}](${src})`;
        }
        case 'fileAttachment': {
            const url = toRelativeAssetPath(String(node.attrs?.url ?? ''));
            const filename = String(node.attrs?.filename ?? 'Attachment');
            const size = Number(node.attrs?.size ?? 0);
            return `📎 **[${filename}](${url})** *(${formatFileSize(size)})*`;
        }
        case 'horizontalRule': {
            return '---';
        }
        case 'columnList': {
            return (node.content ?? [])
                .map((col) => (col.content ?? [])
                .map((c) => serializeBlock(c, pageLookup, indent))
                .filter(Boolean)
                .join('\n\n'))
                .filter(Boolean)
                .join('\n\n');
        }
        case 'tabsBlock': {
            return (node.content ?? [])
                .map((panel) => {
                const panelTitle = String(panel.attrs?.title ?? 'Section').trim();
                const body = (panel.content ?? [])
                    .map((c) => serializeBlock(c, pageLookup, indent))
                    .filter(Boolean)
                    .join('\n\n');
                return body ? `### ${panelTitle}\n\n${body}` : `### ${panelTitle}`;
            })
                .join('\n\n');
        }
        case 'syncedBlock': {
            return (node.content ?? [])
                .map((c) => serializeBlock(c, pageLookup, indent))
                .filter(Boolean)
                .join('\n\n');
        }
        case 'tableOfContents': {
            return '';
        }
        case 'embedBlock': {
            const url = String(node.attrs?.url ?? '').trim();
            const title = String(node.attrs?.title ?? '').trim() || url;
            return url ? `[${title}](${url})` : '';
        }
        case 'linkedDatabase': {
            const srcId = String(node.attrs?.sourcePageId ?? '').trim();
            const dbTitle = pageLookup.get(srcId) ?? 'Linked Database';
            const sanitized = dbTitle.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '_') ||
                'Database';
            return srcId ? `📊 **Linked Database:** [${dbTitle}](./${sanitized}.md)` : '';
        }
        default: {
            if (node.content) {
                return node.content
                    .map((c) => serializeBlock(c, pageLookup, indent))
                    .filter(Boolean)
                    .join('\n\n');
            }
            return '';
        }
    }
}
export function serializePageToMarkdown(page, treeNodes = [], options) {
    const pageLookup = new Map();
    for (const n of treeNodes) {
        pageLookup.set(n.id, n.title);
    }
    const includeFrontmatter = options?.includeFrontmatter !== false;
    const escapedTitle = (page.title || 'Untitled').replace(/"/g, '\\"');
    const frontmatterLines = [
        '---',
        `title: "${escapedTitle}"`,
    ];
    if (page.icon && !page.icon.startsWith('eng:')) {
        frontmatterLines.push(`icon: "${page.icon.replace(/"/g, '\\"')}"`);
    }
    if (page.updatedAt) {
        frontmatterLines.push(`updated: "${page.updatedAt}"`);
    }
    frontmatterLines.push('---');
    const iconPrefix = page.icon && !page.icon.startsWith('eng:') ? `${page.icon} ` : '';
    const header = `# ${iconPrefix}${page.title || 'Untitled'}`;
    const blocks = (page.content?.content ?? [])
        .map((block) => serializeBlock(block, pageLookup))
        .filter((section) => section.trim().length > 0);
    let markdown = includeFrontmatter
        ? `${frontmatterLines.join('\n')}\n\n${header}\n\n${blocks.join('\n\n')}\n`
        : `${header}\n\n${blocks.join('\n\n')}\n`;
    if (options?.assetUrlMap && options.assetUrlMap.size > 0) {
        for (const [originalUrl, relPath] of options.assetUrlMap.entries()) {
            markdown = markdown.split(originalUrl).join(relPath);
        }
    }
    return markdown;
}
