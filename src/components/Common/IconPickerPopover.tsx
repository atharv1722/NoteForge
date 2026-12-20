import React, { useEffect, useRef, useState } from 'react';
import { Cpu, Search, Sparkles, Trash2 } from 'lucide-react';
import { CURATED_EMOJIS, ENGINEERING_ICONS } from './PageIconView';

export const IconPickerPopover: React.FC<{
  currentIcon: string;
  onSelect: (newIcon: string) => void;
  onRemove?: () => void;
  onClose: () => void;
}> = ({ currentIcon, onSelect, onRemove, onClose }) => {
  const [tab, setTab] = useState<'emoji' | 'icons'>(
    currentIcon.startsWith('eng:') ? 'icons' : 'emoji'
  );
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onClose]);

  const q = query.trim().toLowerCase();

  const filteredEngineering = ENGINEERING_ICONS.filter(
    (item) =>
      !q ||
      item.label.toLowerCase().includes(q) ||
      item.keywords.some((k) => k.includes(q))
  );

  const filteredEmojis = CURATED_EMOJIS.filter(
    (item) => !q || item.keywords.includes(q) || item.emoji.includes(q)
  );

  return (
    <div
      ref={containerRef}
      className="absolute left-0 top-full z-50 mt-1.5 w-80 rounded-xl notion-popover p-2.5 text-textPrimary select-none"
    >
      <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-borderSubtle">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTab('emoji')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs transition ${
              tab === 'emoji'
                ? 'bg-hover text-textPrimary font-medium'
                : 'text-textSecondary hover:text-textPrimary'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Emojis</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('icons')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs transition ${
              tab === 'icons'
                ? 'bg-hover text-textPrimary font-medium'
                : 'text-textSecondary hover:text-textPrimary'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Icons</span>
          </button>
        </div>

        {currentIcon && onRemove && (
          <button
            type="button"
            onClick={() => {
              onRemove();
              onClose();
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-textSecondary hover:text-textPrimary hover:bg-hover transition"
          >
            <Trash2 className="w-3 h-3" />
            <span>Remove</span>
          </button>
        )}
      </div>

      <div className="relative mb-2">
        <Search className="w-3.5 h-3.5 text-textMuted absolute left-2.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose();
          }}
          placeholder="Filter..."
          autoFocus
          className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md bg-canvas border border-borderSubtle text-textPrimary placeholder:text-textSecondary focus:outline-none focus:border-accent"
        />
      </div>

      {tab === 'icons' ? (
        <div className="grid grid-cols-6 gap-1 max-h-52 overflow-y-auto">
          {filteredEngineering.map((item) => {
            const IconComp = item.Component;
            const active = currentIcon === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                onClick={() => {
                  onSelect(item.id);
                  onClose();
                }}
                className={`h-9 w-full flex items-center justify-center rounded-md transition ${
                  active
                    ? 'bg-hover ring-1 ring-accent text-textPrimary'
                    : 'hover:bg-hover text-textSecondary hover:text-textPrimary'
                }`}
              >
                <IconComp className="w-4 h-4" />
              </button>
            );
          })}
          {filteredEngineering.length === 0 && (
            <div className="col-span-6 py-6 text-center text-xs text-textMuted">
              No matching icons
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-7 gap-0.5 max-h-52 overflow-y-auto">
          {filteredEmojis.map((item) => {
            const active = currentIcon === item.emoji;
            return (
              <button
                key={item.emoji}
                type="button"
                onClick={() => {
                  onSelect(item.emoji);
                  onClose();
                }}
                className={`h-9 w-9 flex items-center justify-center rounded-md text-lg transition ${
                  active ? 'bg-hover ring-1 ring-accent' : 'hover:bg-hover'
                }`}
              >
                {item.emoji}
              </button>
            );
          })}
          {filteredEmojis.length === 0 && (
            <div className="col-span-7 py-6 text-center text-xs text-textMuted">
              No matching emojis
            </div>
          )}
        </div>
      )}
    </div>
  );
};
