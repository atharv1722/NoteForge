import React, { useEffect, useRef, useState } from 'react';
import { Search, Sparkles, Cpu } from 'lucide-react';
import { CURATED_EMOJIS, ENGINEERING_ICONS } from './PageIconView';

export const IconPickerPopover: React.FC<{
  currentIcon: string;
  onSelect: (newIcon: string) => void;
  onClose: () => void;
}> = ({ currentIcon, onSelect, onClose }) => {
  const [tab, setTab] = useState<'engineering' | 'emoji'>(
    currentIcon.startsWith('eng:') ? 'engineering' : 'emoji'
  );
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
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
      className="absolute z-50 mt-2 w-80 rounded-xl bg-elevated border border-borderSubtle shadow-2xl p-3 text-textPrimary"
    >
      <div className="flex items-center gap-1 p-1 rounded-lg bg-canvas/60 border border-borderSubtle mb-2.5">
        <button
          type="button"
          onClick={() => setTab('engineering')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium transition ${
            tab === 'engineering'
              ? 'bg-hover text-textPrimary shadow-sm'
              : 'text-textSecondary hover:text-textPrimary'
          }`}
        >
          <Cpu className="w-3.5 h-3.5" />
          Engineering
        </button>
        <button
          type="button"
          onClick={() => setTab('emoji')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium transition ${
            tab === 'emoji'
              ? 'bg-hover text-textPrimary shadow-sm'
              : 'text-textSecondary hover:text-textPrimary'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          Emojis
        </button>
      </div>

      <div className="relative mb-2.5">
        <Search className="w-3.5 h-3.5 text-textMuted absolute left-2.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search icons (e.g., matrix, cpu, graph)..."
          autoFocus
          className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-canvas border border-borderSubtle text-textPrimary placeholder:text-textMuted focus:outline-none focus:border-accent"
        />
      </div>

      {tab === 'engineering' ? (
        <div className="grid grid-cols-4 gap-1.5 max-h-56 overflow-y-auto pr-0.5">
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
                className={`flex flex-col items-center justify-center gap-1 p-2 rounded-lg border transition ${
                  active
                    ? 'border-accent bg-accent/15 text-accent'
                    : 'border-transparent hover:bg-hover text-textPrimary'
                }`}
              >
                <IconComp className="w-5 h-5" />
                <span className="text-[10px] text-textSecondary truncate w-full text-center">
                  {item.label.split(' ')[0]}
                </span>
              </button>
            );
          })}
          {filteredEngineering.length === 0 && (
            <div className="col-span-4 py-6 text-center text-xs text-textMuted">
              No matching engineering icons
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-6 gap-1 max-h-56 overflow-y-auto pr-0.5">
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
                className={`h-9 w-9 flex items-center justify-center rounded-lg text-xl transition ${
                  active
                    ? 'bg-accent/20 ring-1 ring-accent'
                    : 'hover:bg-hover'
                }`}
              >
                {item.emoji}
              </button>
            );
          })}
          {filteredEmojis.length === 0 && (
            <div className="col-span-6 py-6 text-center text-xs text-textMuted">
              No matching emojis
            </div>
          )}
        </div>
      )}
    </div>
  );
};
