import React, { useLayoutEffect, useRef, useState } from 'react';
import { CalendarDays, Home, PanelLeft, Plus, Sparkles, X } from 'lucide-react';
import type { OpenTabState, TreeNodeMeta } from '../../../shared/types';
import { PageIconView } from '../Common/PageIconView';

export const TabBar: React.FC<{
  tabs: OpenTabState[];
  activeTabId: string | null;
  treeNodes: TreeNodeMeta[];
  sidebarCollapsed: boolean;
  onExpandSidebar: () => void;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onNewTab: () => void;
  onReorderTabs: (fromIndex: number, toIndex: number) => void;
}> = ({
  tabs,
  activeTabId,
  treeNodes,
  sidebarCollapsed,
  onExpandSidebar,
  onSelectTab,
  onCloseTab,
  onNewTab,
  onReorderTabs,
}) => {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const tabElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const [pillStyle, setPillStyle] = useState<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const updatePill = () => {
      if (!activeTabId) {
        setPillStyle(null);
        return;
      }
      const el = tabElsRef.current.get(activeTabId);
      const track = trackRef.current;
      if (!el || !track) return;
      const trackRect = track.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      setPillStyle({
        left: elRect.left - trackRect.left,
        width: elRect.width,
      });
    };
    updatePill();
    window.addEventListener('resize', updatePill);
    return () => window.removeEventListener('resize', updatePill);
  }, [activeTabId, tabs, sidebarCollapsed]);

  const nodeMap = new Map(treeNodes.map((n) => [n.id, n]));

  const resolveTabDisplay = (
    tab: OpenTabState
  ): { title: string; iconType: 'home' | 'new' | 'timetable' | 'page'; iconValue: string } => {
    if (tab.target === '__HOME__') {
      return { title: 'Home', iconType: 'home', iconValue: '' };
    }
    if (tab.target === '__TIMETABLE__') {
      return { title: 'Timetable', iconType: 'timetable', iconValue: '' };
    }
    if (tab.target === '__NEW__') {
      return { title: 'New tab', iconType: 'new', iconValue: '' };
    }
    const meta = nodeMap.get(tab.target);
    return {
      title: meta?.title?.trim() || 'Untitled',
      iconType: 'page',
      iconValue: meta?.icon ?? '',
    };
  };

  return (
    <div
      role="tablist"
      aria-label="Open pages"
      className="no-print h-9 bg-sidebar border-b border-borderSubtle flex items-end px-1.5 gap-0.5 select-none overflow-x-auto shrink-0"
    >
      {sidebarCollapsed && (
        <button
          type="button"
          onClick={onExpandSidebar}
          title="Open sidebar (Ctrl+\)"
          className="mb-1 mr-1 p-1.5 rounded-md text-textMuted hover:text-textPrimary hover:bg-hover transition shrink-0"
        >
          <PanelLeft className="w-4 h-4" />
        </button>
      )}

      <div ref={trackRef} className="relative flex items-end gap-0.5 min-w-0">
        {pillStyle && (
          <div
            aria-hidden="true"
            style={{
              width: `${pillStyle.width}px`,
              transform: `translateX(${pillStyle.left}px)`,
            }}
            className="nf-sliding-pill pointer-events-none absolute top-0 h-[2px] rounded-full bg-accent z-20"
          />
        )}
        {tabs.map((tab, idx) => {
          const isActive = tab.id === activeTabId;
          const display = resolveTabDisplay(tab);
          const isDropBefore = dropIndex === idx && dragIndex !== idx;

          return (
            <div
              key={tab.id}
              ref={(el) => {
                if (el) tabElsRef.current.set(tab.id, el);
                else tabElsRef.current.delete(tab.id);
              }}
              role="tab"
              aria-selected={isActive}
              draggable
              onDragStart={(e) => {
                setDragIndex(idx);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', String(idx));
              }}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragIndex === null || dragIndex === idx) return;
                setDropIndex(idx);
              }}
              onDragLeave={() => {
                if (dropIndex === idx) setDropIndex(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const from =
                  dragIndex !== null
                    ? dragIndex
                    : Number(e.dataTransfer.getData('text/plain'));
                setDragIndex(null);
                setDropIndex(null);
                if (Number.isFinite(from) && from !== idx) {
                  onReorderTabs(from, idx);
                }
              }}
              onDragEnd={() => {
                setDragIndex(null);
                setDropIndex(null);
              }}
              onClick={() => onSelectTab(tab.id)}
              onAuxClick={(e) => {
                if (e.button === 1) {
                  e.preventDefault();
                  onCloseTab(tab.id);
                }
              }}
              className={`group/tab relative h-[31px] max-w-[200px] min-w-[110px] px-2.5 flex items-center gap-2 rounded-t-md text-xs cursor-pointer transition ${
                isActive
                  ? 'bg-canvas text-textPrimary font-medium border-t border-x border-borderSubtle -mb-px z-10'
                  : 'text-textSecondary hover:text-textPrimary hover:bg-hover border-t border-x border-transparent'
              }`}
            >
              {isDropBefore && (
                <div className="absolute left-0 top-1 bottom-1 w-0.5 bg-accent rounded-full" />
              )}

              {display.iconType === 'home' ? (
                <Home className="w-3.5 h-3.5 text-textMuted shrink-0" />
              ) : display.iconType === 'timetable' ? (
                <CalendarDays className="w-3.5 h-3.5 text-textMuted shrink-0" />
              ) : display.iconType === 'new' ? (
                <Sparkles className="w-3.5 h-3.5 text-textMuted shrink-0" />
              ) : (
                <PageIconView
                  icon={display.iconValue}
                  size="sm"
                  className={isActive ? 'text-textPrimary' : 'text-textMuted'}
                />
              )}

              <span className="flex-1 truncate">{display.title}</span>

              <button
                type="button"
                aria-label={`Close ${display.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseTab(tab.id);
                }}
                className={`w-4 h-4 rounded flex items-center justify-center text-textMuted hover:text-textPrimary hover:bg-hover transition shrink-0 ${
                  isActive
                    ? 'opacity-70 hover:opacity-100'
                    : 'opacity-0 group-hover/tab:opacity-100'
                }`}
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          );
        })}

        {/* '+' Button Immediately After Last Tab */}
        <button
          type="button"
          onClick={onNewTab}
          title="New tab (Ctrl+T)"
          aria-label="Open new tab"
          className="mb-1 ml-0.5 w-6 h-6 rounded-md flex items-center justify-center text-textMuted hover:text-textPrimary hover:bg-hover transition shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
