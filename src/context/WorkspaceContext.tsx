import React, { createContext, useContext } from 'react';
import type { TreeNodeMeta } from '../../shared/types';

export interface WorkspaceContextValue {
  treeNodes: TreeNodeMeta[];
  activePageId: string | null;
  isPrintMode: boolean;
  forceExpandAll: boolean;
  onNavigatePage: (pageId: string, options?: { newTab?: boolean }) => void;
  onOpenLightbox: (src: string, caption?: string) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue>({
  treeNodes: [],
  activePageId: null,
  isPrintMode: false,
  forceExpandAll: false,
  onNavigatePage: () => undefined,
  onOpenLightbox: () => undefined,
});

export const WorkspaceProvider: React.FC<{
  value: WorkspaceContextValue;
  children: React.ReactNode;
}> = ({ value, children }) => {
  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
};

export function useWorkspaceContext(): WorkspaceContextValue {
  return useContext(WorkspaceContext);
}
