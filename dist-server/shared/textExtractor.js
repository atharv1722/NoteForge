function collectInlineText(node, mathFormulas, treeLookup) {
    if (node.type === 'text') {
        return node.text ?? '';
    }
    if (node.type === 'hardBreak') {
        return '\n';
    }
    if (node.type === 'inlineMath') {
        const latex = String(node.attrs?.latex ?? '').trim();
        if (latex) {
            mathFormulas.push(latex);
            return ` ${latex} `;
        }
        return '';
    }
    if (node.type === 'pageLink') {
        const pageId = String(node.attrs?.pageId ?? '');
        const fallback = String(node.attrs?.fallbackTitle ?? 'Untitled');
        return treeLookup?.get(pageId) ?? fallback;
    }
    if (node.type === 'dateMention') {
        const iso = String(node.attrs?.isoDate ?? '').trim();
        return iso ? `@${iso}` : '';
    }
    if (!node.content || node.content.length === 0) {
        return '';
    }
    return node.content
        .map((child) => collectInlineText(child, mathFormulas, treeLookup))
        .join('');
}
export function extractPlainTextIndex(title, doc, treeNodes) {
    const headings = [];
    const codeBlocks = [];
    const mathFormulas = [];
    const bodyChunks = [];
    const treeLookup = new Map();
    if (treeNodes) {
        for (const n of treeNodes) {
            treeLookup.set(n.id, n.title);
        }
    }
    function walk(node) {
        if (!node)
            return;
        switch (node.type) {
            case 'heading':
            case 'toggleSummary': {
                const text = collectInlineText(node, mathFormulas, treeLookup).trim();
                if (text)
                    headings.push(text);
                return;
            }
            case 'codeBlock': {
                const code = (node.content ?? [])
                    .map((c) => c.text ?? '')
                    .join('')
                    .trim();
                if (code)
                    codeBlocks.push(code);
                return;
            }
            case 'mathBlock': {
                const latex = String(node.attrs?.latex ?? '').trim();
                if (latex)
                    mathFormulas.push(latex);
                return;
            }
            case 'imageBlock': {
                const caption = String(node.attrs?.caption ?? '').trim();
                const alt = String(node.attrs?.alt ?? '').trim();
                if (caption)
                    bodyChunks.push(caption);
                else if (alt)
                    bodyChunks.push(alt);
                return;
            }
            case 'fileAttachment': {
                const filename = String(node.attrs?.filename ?? '').trim();
                if (filename)
                    bodyChunks.push(filename);
                return;
            }
            case 'paragraph': {
                const text = collectInlineText(node, mathFormulas, treeLookup).trim();
                if (text)
                    bodyChunks.push(text);
                return;
            }
            default: {
                if (node.content) {
                    for (const child of node.content) {
                        walk(child);
                    }
                }
            }
        }
    }
    walk(doc);
    const bodyText = bodyChunks.join('\n');
    const fullText = [
        title,
        headings.join(' '),
        bodyText,
        codeBlocks.join('\n'),
        mathFormulas.join(' '),
    ]
        .filter(Boolean)
        .join('\n');
    return {
        title,
        headings,
        codeBlocks,
        mathFormulas,
        bodyText,
        fullText,
    };
}
