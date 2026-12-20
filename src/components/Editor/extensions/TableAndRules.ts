import { Extension, InputRule } from '@tiptap/core';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';

export const CustomTable = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      fitWidth: {
        default: false,
        parseHTML: (el) => el.getAttribute('data-fit-width') === 'true',
        renderHTML: (attrs) =>
          attrs.fitWidth ? { 'data-fit-width': 'true' } : {},
      },
    };
  },
}).configure({
  resizable: true,
  allowTableNodeSelection: true,
});

export const CustomTableRow = TableRow;

export const CustomTableHeader = TableHeader.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      textAlign: {
        default: 'left',
        parseHTML: (element) => element.style.textAlign || 'left',
        renderHTML: (attributes) => ({
          style: `text-align: ${attributes.textAlign || 'left'}`,
        }),
      },
    };
  },
});

export const CustomTableCell = TableCell.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      textAlign: {
        default: 'left',
        parseHTML: (element) => element.style.textAlign || 'left',
        renderHTML: (attributes) => ({
          style: `text-align: ${attributes.textAlign || 'left'}`,
        }),
      },
    };
  },
});

export const TypographyAndInputRules = Extension.create({
  name: 'noteforgeTypography',

  addInputRules() {
    return [
      new InputRule({
        find: /<->$/,
        handler: ({ state, range }) => {
          state.tr.insertText('↔', range.from, range.to);
        },
      }),
      new InputRule({
        find: /->$/,
        handler: ({ state, range }) => {
          state.tr.insertText('→', range.from, range.to);
        },
      }),
      new InputRule({
        find: /<-$/,
        handler: ({ state, range }) => {
          state.tr.insertText('←', range.from, range.to);
        },
      }),
      new InputRule({
        find: /=>$/,
        handler: ({ state, range }) => {
          state.tr.insertText('⇒', range.from, range.to);
        },
      }),
    ];
  },
});
