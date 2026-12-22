import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell, Calendar } from 'lucide-react';
import type { TreeNodeMeta } from '../../../shared/types';
import { PageIconView } from '../Common/PageIconView';
import { toLocalIsoDate } from './extensions/DateMentionNode';

export type MentionSelection =
  | { kind: 'date'; isoDate: string; reminder: boolean; label: string }
  | { kind: 'page'; page: TreeNodeMeta };

const MONTH_MAP: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

const WEEKDAY_MAP: Record<string, number> = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tues: 2,
  tuesday: 2,
  wed: 3,
  wednesday: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
};

export function parseNaturalDateQuery(rawQuery: string): {
  isoDate: string;
  label: string;
} | null {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return null;

  const now = new Date();
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (q === 'today' || q === 'tod') {
    return { isoDate: toLocalIsoDate(base), label: 'Today' };
  }
  if (q === 'tomorrow' || q === 'tmr' || q === 'tom') {
    const d = new Date(base);
    d.setDate(d.getDate() + 1);
    return { isoDate: toLocalIsoDate(d), label: 'Tomorrow' };
  }
  if (q === 'yesterday' || q === 'yest') {
    const d = new Date(base);
    d.setDate(d.getDate() - 1);
    return { isoDate: toLocalIsoDate(d), label: 'Yesterday' };
  }

  // ISO format YYYY-MM-DD
  const isoMatch = q.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    const dt = new Date(
      Number(isoMatch[1]),
      Number(isoMatch[2]) - 1,
      Number(isoMatch[3])
    );
    if (!Number.isNaN(dt.getTime())) {
      return {
        isoDate: toLocalIsoDate(dt),
        label: dt.toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
      };
    }
  }

  // "in N days/weeks"
  const inMatch = q.match(/^in\s+(\d{1,3})\s*(d|day|days|w|week|weeks)$/);
  if (inMatch) {
    const amount = Number(inMatch[1]);
    const isWeeks = inMatch[2].startsWith('w');
    const d = new Date(base);
    d.setDate(d.getDate() + (isWeeks ? amount * 7 : amount));
    return {
      isoDate: toLocalIsoDate(d),
      label: d.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: d.getFullYear() !== base.getFullYear() ? 'numeric' : undefined,
      }),
    };
  }

  // "next monday" / weekday
  const nextMatch = q.match(/^(?:next\s+)?([a-z]{3,9})$/);
  if (nextMatch && Object.prototype.hasOwnProperty.call(WEEKDAY_MAP, nextMatch[1])) {
    const targetDow = WEEKDAY_MAP[nextMatch[1]];
    const delta = ((targetDow - base.getDay() + 7) % 7) || 7;
    const d = new Date(base);
    d.setDate(d.getDate() + delta);
    return {
      isoDate: toLocalIsoDate(d),
      label: `Next ${d.toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
      })}`,
    };
  }

  // "dec 28" / "28 dec" / "december 28 2027"
  const mdMatch = q.match(/^([a-z]{3,9})\s+(\d{1,2})(?:\s+(\d{4}))?$/);
  const dmMatch = q.match(/^(\d{1,2})\s+([a-z]{3,9})(?:\s+(\d{4}))?$/);
  const match = mdMatch ?? dmMatch;
  if (match) {
    const monthToken = mdMatch ? match[1] : match[2];
    const dayToken = Number(mdMatch ? match[2] : match[1]);
    const yearToken = match[3] ? Number(match[3]) : base.getFullYear();
    if (
      Object.prototype.hasOwnProperty.call(MONTH_MAP, monthToken) &&
      dayToken >= 1 &&
      dayToken <= 31
    ) {
      const mIdx = MONTH_MAP[monthToken];
      let dt = new Date(yearToken, mIdx, dayToken);
      if (dt.getMonth() === mIdx) {
        if (!match[3] && dt.getTime() < base.getTime() - 7 * 24 * 60 * 60 * 1000) {
          dt = new Date(yearToken + 1, mIdx, dayToken);
        }
        return {
          isoDate: toLocalIsoDate(dt),
          label: dt.toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            year: dt.getFullYear() !== base.getFullYear() ? 'numeric' : undefined,
          }),
        };
      }
    }
  }

  return null;
}

export const MentionMenu: React.FC<{
  query: string;
  pages: TreeNodeMeta[];
  coords: { top: number; left: number };
  onSelect: (selection: MentionSelection) => void;
  onClose: () => void;
}> = ({ query, pages, coords, onSelect, onClose }) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);

  const items = useMemo(() => {
    const list: Array<{
      id: string;
      section: 'date' | 'page';
      title: string;
      subtitle?: string;
      reminder?: boolean;
      icon?: string;
      selection: MentionSelection;
    }> = [];

    const q = query.trim().toLowerCase();
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);

    const parsed = parseNaturalDateQuery(query);
    if (parsed) {
      list.push({
        id: `date_parsed_${parsed.isoDate}`,
        section: 'date',
        title: parsed.label,
        subtitle: parsed.isoDate,
        selection: {
          kind: 'date',
          isoDate: parsed.isoDate,
          reminder: false,
          label: parsed.label,
        },
      });
      list.push({
        id: `date_parsed_rem_${parsed.isoDate}`,
        section: 'date',
        title: `Remind: ${parsed.label}`,
        subtitle: `${parsed.isoDate} • Reminder`,
        reminder: true,
        selection: {
          kind: 'date',
          isoDate: parsed.isoDate,
          reminder: true,
          label: parsed.label,
        },
      });
    } else {
      const quickDates = [
        { key: 'today', title: 'Today', date: today },
        { key: 'tomorrow', title: 'Tomorrow', date: tomorrow },
        { key: 'yesterday', title: 'Yesterday', date: yesterday },
      ];
      for (const qd of quickDates) {
        if (!q || qd.key.includes(q) || qd.title.toLowerCase().includes(q)) {
          const iso = toLocalIsoDate(qd.date);
          list.push({
            id: `date_${qd.key}`,
            section: 'date',
            title: qd.title,
            subtitle: iso,
            selection: { kind: 'date', isoDate: iso, reminder: false, label: qd.title },
          });
        }
      }
    }

    const matchingPages = pages
      .filter(
        (p) =>
          !p.isTrashed &&
          (!q || (p.title || 'Untitled').toLowerCase().includes(q))
      )
      .slice(0, 8);

    for (const p of matchingPages) {
      list.push({
        id: `page_${p.id}`,
        section: 'page',
        title: p.title || 'Untitled',
        icon: p.icon,
        selection: { kind: 'page', page: p },
      });
    }

    return list;
  }, [query, pages]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        setSelectedIndex((prev) =>
          items.length > 0 ? (prev + 1) % items.length : 0
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        setSelectedIndex((prev) =>
          items.length > 0 ? (prev - 1 + items.length) % items.length : 0
        );
      } else if (e.key === 'Enter') {
        if (items[selectedIndex]) {
          e.preventDefault();
          e.stopPropagation();
          onSelect(items[selectedIndex].selection);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [items, selectedIndex, onSelect, onClose]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [onClose]);

  const clampedLeft = Math.max(12, Math.min(coords.left, window.innerWidth - 300));
  const menuHeight = 300;
  const openUpward =
    window.innerHeight - coords.top < menuHeight && coords.top > menuHeight;
  const clampedTop = openUpward
    ? Math.max(12, coords.top - menuHeight - 24)
    : Math.max(12, Math.min(coords.top + 6, window.innerHeight - menuHeight));

  const dateItems = items.filter((i) => i.section === 'date');
  const pageItems = items.filter((i) => i.section === 'page');
  let runningIdx = 0;

  return createPortal(
    <div
      ref={menuRef}
      style={{ top: clampedTop, left: clampedLeft, zIndex: 9999 }}
      className="no-print fixed w-72 max-h-[300px] overflow-y-auto rounded-xl notion-popover p-1.5"
    >
      {items.length === 0 ? (
        <div className="px-3 py-4 text-center text-xs text-textMuted">
          No matching dates or pages
        </div>
      ) : (
        <>
          {dateItems.length > 0 && (
            <div className="mb-1">
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-textMuted">
                Date &amp; Reminders
              </div>
              {dateItems.map((item) => {
                const idx = runningIdx++;
                const isSelected = idx === selectedIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => onSelect(item.selection)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs transition ${
                      isSelected
                        ? 'bg-accent/15 text-accent font-medium'
                        : 'text-textPrimary hover:bg-hover'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      {item.reminder ? (
                        <Bell className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Calendar className="w-3.5 h-3.5 shrink-0 text-textMuted" />
                      )}
                      <span className="truncate">{item.title}</span>
                    </span>
                    {item.subtitle && (
                      <span className="text-[10px] text-textMuted shrink-0 font-mono">
                        {item.subtitle}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {pageItems.length > 0 && (
            <div className={dateItems.length > 0 ? 'pt-1 border-t border-borderSubtle' : ''}>
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-textMuted">
                Link to Page
              </div>
              {pageItems.map((item) => {
                const idx = runningIdx++;
                const isSelected = idx === selectedIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => onSelect(item.selection)}
                    className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs transition ${
                      isSelected
                        ? 'bg-accent/15 text-accent font-medium'
                        : 'text-textPrimary hover:bg-hover'
                    }`}
                  >
                    <PageIconView icon={item.icon || ''} size="sm" />
                    <span className="truncate">{item.title}</span>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>,
    document.body
  );
};
