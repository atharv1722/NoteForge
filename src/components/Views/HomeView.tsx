import React, { useMemo } from 'react';
import { Clock, Plus, Star } from 'lucide-react';
import type { TreeNodeMeta } from '../../../shared/types';
import { PageIconView } from '../Common/PageIconView';

function formatRelativeDate(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 60_000) return 'Just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

export const HomeView: React.FC<{
  workspaceName: string;
  treeNodes: TreeNodeMeta[];
  onOpenPage: (pageId: string, options?: { newTab?: boolean }) => void;
  onCreatePage: () => void;
}> = ({ workspaceName, treeNodes, onOpenPage, onCreatePage }) => {
  const activePages = useMemo(
    () => treeNodes.filter((n) => !n.isTrashed),
    [treeNodes]
  );

  const favoritePages = useMemo(
    () =>
      activePages
        .filter((n) => n.isFavorite)
        .sort((a, b) => a.order - b.order),
    [activePages]
  );

  const recentPages = useMemo(
    () =>
      activePages
        .slice()
        .sort((a, b) =>
          (b.lastOpenedAt || b.updatedAt).localeCompare(
            a.lastOpenedAt || a.updatedAt
          )
        )
        .slice(0, 12),
    [activePages]
  );

  return (
    <div className="flex-1 py-14 px-6 sm:px-12 select-none">
      <div className="max-w-[720px] mx-auto space-y-10">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-textPrimary tracking-tight">
              {workspaceName || 'My Workspace'}
            </h1>
            <p className="text-xs text-textSecondary mt-1">
              Recent and starred pages
            </p>
          </div>

          <button
            type="button"
            onClick={onCreatePage}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-hover hover:bg-active border border-borderSubtle text-xs font-medium text-textPrimary transition"
          >
            <Plus className="w-3.5 h-3.5 text-textSecondary" />
            <span>New page</span>
          </button>
        </div>

        {/* Favorites Section */}
        {favoritePages.length > 0 && (
          <section className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-textSecondary">
              <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
              <span>Favorites</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {favoritePages.map((page) => (
                <button
                  key={page.id}
                  type="button"
                  onClick={(e) =>
                    onOpenPage(page.id, { newTab: e.ctrlKey || e.metaKey })
                  }
                  onAuxClick={(e) => {
                    if (e.button === 1) {
                      e.preventDefault();
                      onOpenPage(page.id, { newTab: true });
                    }
                  }}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border border-borderSubtle bg-elevated/40 hover:bg-hover text-left transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PageIconView
                      icon={page.icon}
                      size="sm"
                      className="text-textSecondary"
                    />
                    <span className="text-xs font-medium text-textPrimary truncate">
                      {page.title || 'Untitled'}
                    </span>
                  </div>
                  <span className="text-[11px] text-textMuted shrink-0">
                    {formatRelativeDate(page.updatedAt)}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Recently Opened Section */}
        <section className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-textSecondary">
            <Clock className="w-3.5 h-3.5 text-textMuted" />
            <span>Recently visited</span>
          </div>

          {recentPages.length === 0 ? (
            <div className="py-8 px-4 rounded-lg border border-borderSubtle text-center">
              <p className="text-xs text-textSecondary mb-2.5">
                No pages in this workspace yet.
              </p>
              <button
                type="button"
                onClick={onCreatePage}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-hover hover:bg-active text-xs text-textPrimary font-medium transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New page</span>
              </button>
            </div>
          ) : (
            <div className="rounded-lg border border-borderSubtle divide-y divide-borderSubtle/70 overflow-hidden">
              {recentPages.map((page) => (
                <button
                  key={page.id}
                  type="button"
                  onClick={(e) =>
                    onOpenPage(page.id, { newTab: e.ctrlKey || e.metaKey })
                  }
                  onAuxClick={(e) => {
                    if (e.button === 1) {
                      e.preventDefault();
                      onOpenPage(page.id, { newTab: true });
                    }
                  }}
                  className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-hover text-left transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PageIconView
                      icon={page.icon}
                      size="sm"
                      className="text-textMuted"
                    />
                    <span className="text-xs font-medium text-textPrimary truncate">
                      {page.title || 'Untitled'}
                    </span>
                  </div>
                  <span className="text-[11px] text-textMuted shrink-0">
                    {formatRelativeDate(page.lastOpenedAt || page.updatedAt)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
