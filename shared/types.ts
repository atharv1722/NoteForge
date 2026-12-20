export type CoverType = 'none' | 'gradient' | 'image';

export interface PageCover {
  type: CoverType;
  value: string;
  focalY: number; // 0 to 100 vertical focal point percentage
}

export interface ProseMirrorMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface ProseMirrorNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: ProseMirrorNode[];
  marks?: ProseMirrorMark[];
  text?: string;
}

export interface TreeNodeMeta {
  id: string;
  parentId: string | null;
  title: string;
  icon: string;
  cover: PageCover;
  order: number;
  createdAt: string;
  updatedAt: string;
  isTrashed: boolean;
  trashedAt?: string | null;
}

export interface WorkspaceTree {
  version: 1;
  updatedAt: string;
  nodes: TreeNodeMeta[];
}

export interface PlainTextIndex {
  title: string;
  headings: string[];
  codeBlocks: string[];
  mathFormulas: string[];
  bodyText: string;
  fullText: string;
}

export interface PageDocument {
  id: string;
  title: string;
  icon: string;
  cover: PageCover;
  content: ProseMirrorNode;
  plainTextIndex: PlainTextIndex;
  createdAt: string;
  updatedAt: string;
}

export interface AssetUploadResponse {
  filename: string;
  url: string;
  originalName: string;
  mimeType: string;
  size: number;
}

export type SearchMatchCategory = 'title' | 'heading' | 'code' | 'math' | 'body';

export interface SearchResultItem {
  pageId: string;
  title: string;
  icon: string;
  breadcrumb: string[];
  matchType: SearchMatchCategory;
  snippet: string;
  updatedAt: string;
}

export interface WorkspaceSettings {
  theme: 'dark' | 'light';
  lastActivePageId: string | null;
}

export interface CoverGradientPreset {
  id: string;
  name: string;
  css: string;
}

export const COVER_GRADIENTS: CoverGradientPreset[] = [
  {
    id: 'cyber-blueprint',
    name: 'Cyber Blueprint',
    css: 'radial-gradient(circle at 20% 25%, rgba(56, 189, 248, 0.35), transparent 52%), radial-gradient(circle at 82% 70%, rgba(59, 130, 246, 0.32), transparent 55%), linear-gradient(135deg, #071120 0%, #0D1F3C 52%, #091326 100%)',
  },
  {
    id: 'deep-matrix',
    name: 'Deep Matrix',
    css: 'radial-gradient(circle at 25% 30%, rgba(16, 185, 129, 0.32), transparent 50%), radial-gradient(circle at 78% 75%, rgba(6, 182, 212, 0.25), transparent 55%), linear-gradient(135deg, #051612 0%, #0A2821 50%, #07171D 100%)',
  },
  {
    id: 'quantum-violet',
    name: 'Quantum Violet',
    css: 'radial-gradient(circle at 18% 35%, rgba(168, 85, 247, 0.36), transparent 52%), radial-gradient(circle at 80% 25%, rgba(99, 102, 241, 0.32), transparent 50%), linear-gradient(135deg, #120B24 0%, #1E133A 50%, #0E152C 100%)',
  },
  {
    id: 'carbon-amber',
    name: 'Carbon Amber',
    css: 'radial-gradient(circle at 72% 30%, rgba(245, 158, 11, 0.30), transparent 50%), radial-gradient(circle at 22% 80%, rgba(234, 88, 12, 0.24), transparent 55%), linear-gradient(135deg, #171109 0%, #261B0D 52%, #121318 100%)',
  },
  {
    id: 'circuit-crimson',
    name: 'Circuit Crimson',
    css: 'radial-gradient(circle at 30% 30%, rgba(244, 63, 94, 0.32), transparent 52%), radial-gradient(circle at 80% 70%, rgba(139, 92, 246, 0.25), transparent 50%), linear-gradient(135deg, #1B0A12 0%, #2A111D 50%, #121020 100%)',
  },
  {
    id: 'obsidian-teal',
    name: 'Obsidian Teal',
    css: 'radial-gradient(circle at 75% 25%, rgba(45, 212, 191, 0.28), transparent 50%), radial-gradient(circle at 20% 70%, rgba(14, 165, 233, 0.26), transparent 52%), linear-gradient(135deg, #07161B 0%, #0E2931 50%, #0A131F 100%)',
  },
  {
    id: 'radar-indigo',
    name: 'Radar Indigo',
    css: 'radial-gradient(circle at 50% 0%, rgba(99, 102, 241, 0.38), transparent 60%), linear-gradient(160deg, #0A0E1E 0%, #151D3B 55%, #0A0D16 100%)',
  },
  {
    id: 'titanium-slate',
    name: 'Titanium Slate',
    css: 'radial-gradient(circle at 30% 20%, rgba(148, 163, 184, 0.22), transparent 55%), linear-gradient(135deg, #0F131A 0%, #1D2432 50%, #10141C 100%)',
  },
];

export function resolveCoverGradientCss(idOrCss: string): string {
  const preset = COVER_GRADIENTS.find((g) => g.id === idOrCss);
  return preset ? preset.css : idOrCss;
}
