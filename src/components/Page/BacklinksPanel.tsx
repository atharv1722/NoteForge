import React, { useEffect, useState } from 'react';
import { ArrowUpRight, ChevronDown, ChevronRight, Link2 } from 'lucide-react';
import type { ProseMirrorNode, TreeNodeMeta } from '../../../shared/types';
import { storage } from '../../storage';
import { PageIconView } from '../Common/PageIconView';

interface BacklinkItem {
  pageId: string;
  title: string;
  icon: string;
  updatedAt: string;
}

function docReferencesPage(node: ProseMirrorNode | undefined, targetId: string): boolean {
  if (!node) return false;
  if (node.type === 'pageLink' && String(node.attrs?.pageId || '') === targetId) {
    return true;
  }
  if (node.content) {
    for (const child of node.content) {
      if (docReferencesPage(child, targetId)) return true;
    }
  }
  return false;
}

export const BacklinksPanel: React.FC<{
  activePageId: string;
  treeNodes: TreeNodeMeta[];
  fullWidth?: boolean;
  onNavigatePage: (pageId: string, options?: { newTab?: boolean }) => void;
}> = ({ activePageId, treeNodes, fullWidth = false, onNavigatePage }) => {
  const [backlinks, setBacklinks] = useState<BacklinkItem[]>([]);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function computeBacklinks() {
      const candidates = treeNodes.filter(
        (n) => !n.isTrashed && n.id !== activePageId
      );
      const found: BacklinkItem[] = [];
      for (const node of candidates) {
        try {
          const doc = await storage.getPage(node.id);
          if (cancelled) return;
          if (docReferencesPage(doc.content, activePageId)) {
            found.push({
              pageId: node.id,
              title: node.title?.trim() || 'Untitled',
              icon: node.icon || '',
              updatedAt: node.updatedAt,
            });
          }
        } catch {
          // Skip unreadable pages
        }
      }
      if (!cancelled) {
        setBacklinks(found);
      }
    }
    void computeBacklinks();
    return () => {
      cancelled = true;
    };
  }, [activePageId, treeNodes]);

  if (backlinks.length === 0) return null;

  return (
    <section
      className={`no-print mt-12 pt-4 border-t border-borderSubtle ${
        fullWidth ? 'max-w-full px-10 sm:px-20' : 'max-w-[720px] mx-auto px-6 sm:px-12'
      }`}
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center gap-1.5 py-1 text-xs font-medium text-textMuted hover:text-textSecondary transition select-none"
      >
        {open ? (
          <ChevronDown className="w-3.5 h-3.5" />
        ) : (
          <ChevronRight className="w-3.5 h-3.5" />
        )}
        <Link2 className="w-3.5 h-3.5" />
        <span>
          {backlinks.length} Backlink{backlinks.length === 1 ? '' : 's'}
        </span>
      </button>

      {open && (
        <div className="mt-2 space-y-1">
          {backlinks.map((item) => (
            <button
              key={item.pageId}
              type="button"
              onClick={(e) =>
                onNavigatePage(item.pageId, { newTab: e.ctrlKey || e.metaKey })
              }
              className="group w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-borderSubtle/70 bg-elevated/40 hover:bg-hover text-left text-xs transition"
            >
              <span className="flex items-center gap-2 min-w-0">
                <PageIconView
                  icon={item.icon}
                  size="sm"
                  className="text-textMuted"
                />
                <span className="font-medium text-textPrimary truncate">
                  {item.title}
                </span>
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 text-textMuted opacity-60 group-hover:opacity-100 transition shrink-0" />
            </button>
          ))}
        </div>
      )}
    </section>
  );
};
