import React, { useEffect, useState } from 'react';
import type { Editor } from '@tiptap/react';

interface HeadingEntry {
  pos: number;
  level: 1 | 2 | 3;
  text: string;
}

export const HeadingMinimap: React.FC<{ editor: Editor }> = ({ editor }) => {
  const [headings, setHeadings] = useState<HeadingEntry[]>([]);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    const collect = () => {
      const next: HeadingEntry[] = [];
      editor.state.doc.descendants((node, pos) => {
        if (node.type.name === 'heading') {
          const text = node.textContent.trim();
          if (text) {
            const level = Math.min(3, Math.max(1, Number(node.attrs.level || 1))) as
              | 1
              | 2
              | 3;
            next.push({ pos, level, text });
          }
          return false;
        }
        return true;
      });
      setHeadings(next);
    };

    collect();
    editor.on('update', collect);
    return () => {
      editor.off('update', collect);
    };
  }, [editor]);

  // Only show minimap on structured pages with 3+ headings
  if (headings.length < 3) return null;

  const jumpTo = (pos: number) => {
    try {
      const dom = editor.view.nodeDOM(pos);
      if (dom instanceof HTMLElement) {
        dom.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      const targetPos = Math.min(pos + 1, editor.state.doc.content.size);
      editor.chain().focus().setTextSelection(targetPos).run();
    } catch {
      // Ignore stale position
    }
  };

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      aria-label="Page outline"
      className="no-print fixed right-3 top-1/2 -translate-y-1/2 z-20 hidden lg:flex items-center select-none"
    >
      {/* Expanded floating list on hover */}
      {hovered && (
        <nav className="mr-2.5 w-52 max-h-[60vh] overflow-y-auto rounded-lg notion-popover p-1.5 space-y-0.5 text-xs">
          {headings.map((h, idx) => (
            <button
              key={`${h.pos}-${idx}`}
              type="button"
              onClick={() => jumpTo(h.pos)}
              style={{ paddingLeft: `${(h.level - 1) * 10 + 8}px` }}
              className="w-full text-left py-1 pr-2 rounded-md text-textSecondary hover:text-textPrimary hover:bg-hover transition truncate block"
            >
              {h.text}
            </button>
          ))}
        </nav>
      )}

      {/* Minimal Notion-style tick marks */}
      <div className="flex flex-col items-end gap-1.5 py-2 px-1 cursor-pointer">
        {headings.slice(0, 18).map((h, idx) => {
          const widthClass =
            h.level === 1 ? 'w-3.5' : h.level === 2 ? 'w-2.5' : 'w-1.5';
          return (
            <button
              key={`tick-${h.pos}-${idx}`}
              type="button"
              title={h.text}
              onClick={() => jumpTo(h.pos)}
              className={`h-[2px] rounded-full transition-colors ${widthClass} ${
                hovered
                  ? 'bg-textSecondary/80 hover:bg-textPrimary'
                  : 'bg-textMuted/40 hover:bg-textSecondary'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
};
