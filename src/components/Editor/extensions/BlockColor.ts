import { Extension } from '@tiptap/core';
import type { NotionColorId } from '../../../../shared/types';
import { NOTION_COLOR_TOKENS } from '../../../theme/themeEngine';

const VALID_COLOR_IDS = new Set<string>(NOTION_COLOR_TOKENS.map((t) => t.id));

function isValidColorId(val: unknown): val is NotionColorId {
  return typeof val === 'string' && VALID_COLOR_IDS.has(val) && val !== 'default';
}

export const BlockColor = Extension.create({
  name: 'blockColor',

  addGlobalAttributes() {
    return [
      {
        types: [
          'paragraph',
          'heading',
          'blockquote',
          'bulletList',
          'orderedList',
          'taskList',
          'toggleBlock',
        ],
        attributes: {
          textColor: {
            default: null,
            parseHTML: (element) =>
              element.getAttribute('data-block-text-color') || null,
            renderHTML: (attributes) => {
              if (!isValidColorId(attributes.textColor)) return {};
              return {
                'data-block-text-color': attributes.textColor,
                style: `color: var(--notion-text-${attributes.textColor});`,
              };
            },
          },
          backgroundColor: {
            default: null,
            parseHTML: (element) =>
              element.getAttribute('data-block-bg-color') || null,
            renderHTML: (attributes) => {
              if (!isValidColorId(attributes.backgroundColor)) return {};
              return {
                'data-block-bg-color': attributes.backgroundColor,
                style: `background-color: var(--notion-block-bg-${attributes.backgroundColor}); border-radius: 6px; padding: 2px 6px;`,
              };
            },
          },
        },
      },
    ];
  },
});
