import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { TreeNodeMeta } from '../../../shared/types';
import { PageIconView } from '../Common/PageIconView';

export const PageLinkMenu: React.FC<{
  query: string;
  pages: TreeNodeMeta[];
  coords: { top: number; left: number };
  onSelect: (page: TreeNodeMeta) => void;
  onClose: () => void;
}> = ({ query, pages, coords, onSelect, onClose }) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return pages
      .filter((p) => !p.isTrashed && (!q || (p.title || 'Untitled').toLowerCase().includes(q)))
      .slice(0, 12);
  }, [pages, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        setSelectedIndex((prev) =>
          filtered.length ? (prev + 1) % filtered.length : 0
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        setSelectedIndex((prev) =>
          filtered.length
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
    const onClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [onClose]);

  const clampedLeft = Math.min(coords.left, window.innerWidth - 300);
  const clampedTop = Math.min(coords.top + 6, window.innerHeight - 280);

  return (
    <div
      ref={menuRef}
      style={{ top: Math.max(12, clampedTop), left: Math.max(12, clampedLeft) }}
      className="no-print fixed z-50 w-72 max-h-64 overflow-y-auto rounded-xl bg-elevated border border-borderStrong shadow-2xl p-1.5"
    >
      <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-textMuted">
        Link to Notebook Page
      </div>

      {filtered.length === 0 ? (
        <div className="px-3 py-4 text-center text-xs text-textMuted">
          No matching pages
        </div>
      ) : (
        filtered.map((p, idx) => (
          <button
            key={p.id}
            type="button"
            onMouseEnter={() => setSelectedIndex(idx)}
            onClick={() => onSelect(p)}
            className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs transition ${
              idx === selectedIndex
                ? 'bg-accent/15 text-accent font-medium'
                : 'text-textPrimary hover:bg-hover'
            }`}
          >
            <PageIconView icon={p.icon} size="sm" />
            <span className="truncate">{p.title || 'Untitled'}</span>
          </button>
        ))
      )}
    </div>
  );
};
