import type { NotionColorId, PageFontStyle, ThemeId } from '../../shared/types';

export function applyThemeToDocument(theme: ThemeId): void {
  const html = document.documentElement;
  html.setAttribute('data-theme', theme);
  if (theme === 'dark' || theme === 'oled') {
    html.classList.add('dark');
  } else {
    html.classList.remove('dark');
  }
}

export function getPageFontClass(font: PageFontStyle): string {
  switch (font) {
    case 'serif':
      return 'notion-font-serif';
    case 'mono':
      return 'notion-font-mono';
    default:
      return 'notion-font-sans';
  }
}

export const NOTION_COLOR_TOKENS: Array<{
  id: NotionColorId;
  label: string;
  textVar: string;
  highlightVar: string;
  blockBgVar: string;
}> = [
  {
    id: 'default',
    label: 'Default',
    textVar: 'var(--notion-text-default)',
    highlightVar: 'var(--notion-highlight-default)',
    blockBgVar: 'var(--notion-block-bg-default)',
  },
  {
    id: 'gray',
    label: 'Gray',
    textVar: 'var(--notion-text-gray)',
    highlightVar: 'var(--notion-highlight-gray)',
    blockBgVar: 'var(--notion-block-bg-gray)',
  },
  {
    id: 'brown',
    label: 'Brown',
    textVar: 'var(--notion-text-brown)',
    highlightVar: 'var(--notion-highlight-brown)',
    blockBgVar: 'var(--notion-block-bg-brown)',
  },
  {
    id: 'orange',
    label: 'Orange',
    textVar: 'var(--notion-text-orange)',
    highlightVar: 'var(--notion-highlight-orange)',
    blockBgVar: 'var(--notion-block-bg-orange)',
  },
  {
    id: 'yellow',
    label: 'Yellow',
    textVar: 'var(--notion-text-yellow)',
    highlightVar: 'var(--notion-highlight-yellow)',
    blockBgVar: 'var(--notion-block-bg-yellow)',
  },
  {
    id: 'green',
    label: 'Green',
    textVar: 'var(--notion-text-green)',
    highlightVar: 'var(--notion-highlight-green)',
    blockBgVar: 'var(--notion-block-bg-green)',
  },
  {
    id: 'blue',
    label: 'Blue',
    textVar: 'var(--notion-text-blue)',
    highlightVar: 'var(--notion-highlight-blue)',
    blockBgVar: 'var(--notion-block-bg-blue)',
  },
  {
    id: 'purple',
    label: 'Purple',
    textVar: 'var(--notion-text-purple)',
    highlightVar: 'var(--notion-highlight-purple)',
    blockBgVar: 'var(--notion-block-bg-purple)',
  },
  {
    id: 'pink',
    label: 'Pink',
    textVar: 'var(--notion-text-pink)',
    highlightVar: 'var(--notion-highlight-pink)',
    blockBgVar: 'var(--notion-block-bg-pink)',
  },
  {
    id: 'red',
    label: 'Red',
    textVar: 'var(--notion-text-red)',
    highlightVar: 'var(--notion-highlight-red)',
    blockBgVar: 'var(--notion-block-bg-red)',
  },
];
