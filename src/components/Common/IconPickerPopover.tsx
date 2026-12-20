import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import emojiData from '@emoji-mart/data';
import {
  Clock,
  Cpu,
  Flag,
  Heart,
  Leaf,
  Lightbulb,
  Plane,
  Search,
  Shuffle,
  Smile,
  Sparkles,
  Trash2,
  Trophy,
  Utensils,
} from 'lucide-react';
import type { NotionColorId } from '../../../shared/types';
import { NOTION_COLOR_TOKENS } from '../../theme/themeEngine';
import {
  ENGINEERING_ICONS,
  formatIconSpec,
  parseIconSpec,
} from './PageIconView';

interface EmojiEntry {
  id: string;
  native: string;
  name: string;
  keywords: string[];
  categoryId: string;
}

interface RawEmojiData {
  categories: Array<{ id: string; emojis: string[] }>;
  emojis: Record<
    string,
    {
      id: string;
      name: string;
      keywords?: string[];
      skins?: Array<{ native?: string }>;
    }
  >;
}

const RAW_DATA = emojiData as unknown as RawEmojiData;

const CATEGORY_META: Array<{
  id: string;
  label: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { id: 'recent', label: 'Recent', Icon: Clock },
  { id: 'people', label: 'Smileys', Icon: Smile },
  { id: 'nature', label: 'Nature', Icon: Leaf },
  { id: 'foods', label: 'Food', Icon: Utensils },
  { id: 'activity', label: 'Activity', Icon: Trophy },
  { id: 'places', label: 'Travel', Icon: Plane },
  { id: 'objects', label: 'Objects', Icon: Lightbulb },
  { id: 'symbols', label: 'Symbols', Icon: Heart },
  { id: 'flags', label: 'Flags', Icon: Flag },
];

// Build flat offline emoji index once at module load
const ALL_EMOJIS: EmojiEntry[] = [];
const EMOJIS_BY_CAT = new Map<string, EmojiEntry[]>();

for (const cat of RAW_DATA.categories) {
  const list: EmojiEntry[] = [];
  for (const emojiId of cat.emojis) {
    const raw = RAW_DATA.emojis[emojiId];
    const native = raw?.skins?.[0]?.native;
    if (!raw || !native) continue;
    const entry: EmojiEntry = {
      id: raw.id,
      native,
      name: raw.name.toLowerCase(),
      keywords: (raw.keywords ?? []).map((k) => k.toLowerCase()),
      categoryId: cat.id,
    };
    list.push(entry);
    ALL_EMOJIS.push(entry);
  }
  EMOJIS_BY_CAT.set(cat.id, list);
}

// In-memory recent emoji queue (no localStorage needed)
const recentEmojis: EmojiEntry[] = [
  '📝',
  '📘',
  '💡',
  '🧠',
  '⚡',
  '📡',
  '🔬',
  '💻',
  '✅',
  '🎯',
]
  .map((native) => ALL_EMOJIS.find((e) => e.native === native))
  .filter((e): e is EmojiEntry => Boolean(e));

function pushRecentEmoji(entry: EmojiEntry): void {
  const idx = recentEmojis.findIndex((r) => r.native === entry.native);
  if (idx !== -1) recentEmojis.splice(idx, 1);
  recentEmojis.unshift(entry);
  if (recentEmojis.length > 24) recentEmojis.length = 24;
}

export const IconPickerPopover: React.FC<{
  currentIcon: string;
  onSelect: (newIcon: string) => void;
  onRemove?: () => void;
  onClose: () => void;
}> = ({ currentIcon, onSelect, onRemove, onClose }) => {
  const parsedCurrent = useMemo(() => parseIconSpec(currentIcon), [currentIcon]);
  const [tab, setTab] = useState<'emoji' | 'icons'>(
    parsedCurrent.kind === 'lucide' ? 'icons' : 'emoji'
  );
  const [selectedColor, setSelectedColor] = useState<NotionColorId>(
    parsedCurrent.kind === 'lucide' ? parsedCurrent.colorId : 'default'
  );
  const [activeCategory, setActiveCategory] = useState<string>('people');
  const [query, setQuery] = useState('');
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  const anchorRef = useRef<HTMLSpanElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const computePos = () => {
      const anchor = anchorRef.current?.parentElement;
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();
      const width = 344;
      const height = 392;
      const left = Math.max(
        12,
        Math.min(rect.left, window.innerWidth - width - 12)
      );
      const top =
        window.innerHeight - rect.bottom < height && rect.top > height
          ? Math.max(12, rect.top - height - 6)
          : Math.min(rect.bottom + 6, window.innerHeight - height - 12);
      setPos({ top: Math.max(12, top), left });
    };

    computePos();

    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        popoverRef.current &&
        !popoverRef.current.contains(target) &&
        !(anchorRef.current?.parentElement?.contains(target))
      ) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };

    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', computePos);
    window.addEventListener('scroll', computePos, true);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', computePos);
      window.removeEventListener('scroll', computePos, true);
    };
  }, [onClose]);

  const q = query.trim().toLowerCase();

  const filteredIcons = useMemo(
    () =>
      ENGINEERING_ICONS.filter(
        (item) =>
          !q ||
          item.label.toLowerCase().includes(q) ||
          item.keywords.some((k) => k.includes(q))
      ),
    [q]
  );

  const displayedEmojis = useMemo(() => {
    if (q) {
      const results: EmojiEntry[] = [];
      for (const e of ALL_EMOJIS) {
        if (
          e.name.includes(q) ||
          e.id.includes(q) ||
          e.native === q ||
          e.keywords.some((k) => k.includes(q))
        ) {
          results.push(e);
          if (results.length >= 160) break;
        }
      }
      return results;
    }
    if (activeCategory === 'recent') {
      return [...recentEmojis];
    }
    return EMOJIS_BY_CAT.get(activeCategory) ?? [];
  }, [q, activeCategory]);

  const handleRandom = () => {
    if (tab === 'icons') {
      const icon =
        ENGINEERING_ICONS[Math.floor(Math.random() * ENGINEERING_ICONS.length)];
      if (icon) {
        onSelect(formatIconSpec(icon.id, selectedColor));
        onClose();
      }
      return;
    }
    const pool = ALL_EMOJIS.filter((e) => e.categoryId !== 'flags');
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) {
      pushRecentEmoji(pick);
      onSelect(pick.native);
      onClose();
    }
  };

  return (
    <>
      <span ref={anchorRef} className="hidden" aria-hidden="true" />
      {pos &&
        createPortal(
          <div
            ref={popoverRef}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: pos.top,
              left: pos.left,
              zIndex: 9999,
            }}
            className="no-print w-[344px] rounded-xl notion-popover p-2.5 text-textPrimary select-none"
          >
            {/* Header Tabs + Random + Remove */}
            <div className="flex items-center justify-between gap-1 pb-2 mb-2 border-b border-borderSubtle">
              <div className="flex items-center gap-0.5">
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

              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  title="Pick random"
                  onClick={handleRandom}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-textSecondary hover:text-textPrimary hover:bg-hover transition"
                >
                  <Shuffle className="w-3 h-3" />
                  <span>Random</span>
                </button>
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
            </div>

            {/* Instant Search */}
            <div className="relative mb-2">
              <Search className="w-3.5 h-3.5 text-textMuted absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  tab === 'emoji'
                    ? `Search ${ALL_EMOJIS.length.toLocaleString()} emojis...`
                    : 'Filter icons...'
                }
                autoFocus
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md bg-canvas border border-borderSubtle text-textPrimary placeholder:text-textSecondary focus:outline-none focus:border-accent"
              />
            </div>

            {tab === 'emoji' ? (
              <>
                {/* Category jump tabs (hidden while searching) */}
                {!q && (
                  <div className="flex items-center justify-between gap-0.5 pb-1.5 mb-1.5 border-b border-borderSubtle/70">
                    {CATEGORY_META.map(({ id, label, Icon }) => {
                      const active = activeCategory === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          title={label}
                          onClick={() => setActiveCategory(id)}
                          className={`p-1.5 rounded-md transition ${
                            active
                              ? 'bg-hover text-textPrimary'
                              : 'text-textMuted hover:text-textPrimary hover:bg-hover/60'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="grid grid-cols-8 gap-0.5 h-60 overflow-y-auto content-start">
                  {displayedEmojis.map((item) => {
                    const active = currentIcon === item.native;
                    return (
                      <button
                        key={`${item.categoryId}-${item.id}`}
                        type="button"
                        title={item.name}
                        onClick={() => {
                          pushRecentEmoji(item);
                          onSelect(item.native);
                          onClose();
                        }}
                        className={`h-9 w-9 flex items-center justify-center rounded-md text-lg transition ${
                          active ? 'bg-hover ring-1 ring-accent' : 'hover:bg-hover'
                        }`}
                      >
                        {item.native}
                      </button>
                    );
                  })}
                  {displayedEmojis.length === 0 && (
                    <div className="col-span-8 py-10 text-center text-xs text-textMuted">
                      No matching emojis
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                {/* Notion 10-color swatch bar */}
                <div className="flex items-center justify-between gap-1 px-1 pb-2 mb-2 border-b border-borderSubtle/70">
                  {NOTION_COLOR_TOKENS.map((token) => {
                    const active = selectedColor === token.id;
                    return (
                      <button
                        key={token.id}
                        type="button"
                        title={token.label}
                        onClick={() => setSelectedColor(token.id)}
                        className={`w-5 h-5 rounded-full border flex items-center justify-center transition ${
                          active
                            ? 'border-textPrimary scale-110 ring-1 ring-accent'
                            : 'border-borderStrong hover:scale-105'
                        }`}
                        style={{ backgroundColor: token.textVar }}
                      />
                    );
                  })}
                </div>

                {/* Monochrome/colored Lucide icons grid */}
                <div className="grid grid-cols-7 gap-1 h-60 overflow-y-auto content-start">
                  {filteredIcons.map((item) => {
                    const IconComp = item.Component;
                    const encoded = formatIconSpec(item.id, selectedColor);
                    const active =
                      parsedCurrent.kind === 'lucide' &&
                      parsedCurrent.baseId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        title={item.label}
                        onClick={() => {
                          onSelect(encoded);
                          onClose();
                        }}
                        className={`h-9 w-full flex items-center justify-center rounded-md transition ${
                          active
                            ? 'bg-hover ring-1 ring-accent'
                            : 'hover:bg-hover'
                        }`}
                      >
                        <IconComp
                          className="w-[18px] h-[18px]"
                          style={
                            selectedColor !== 'default'
                              ? { color: `var(--notion-text-${selectedColor})` }
                              : { color: 'var(--text-secondary)' }
                          }
                        />
                      </button>
                    );
                  })}
                  {filteredIcons.length === 0 && (
                    <div className="col-span-7 py-10 text-center text-xs text-textMuted">
                      No matching icons
                    </div>
                  )}
                </div>
              </>
            )}
          </div>,
          document.body
        )}
    </>
  );
};
