import { Extension } from '@tiptap/core';
import { AllSelection, TextSelection } from '@tiptap/pm/state';

const CONTAINER_TYPES = new Set([
  'listItem',
  'taskItem',
  'bulletList',
  'orderedList',
  'taskList',
  'blockquote',
  'calloutBlock',
  'toggleBlock',
  'tableCell',
  'tableHeader',
  'table',
  'columnItem',
  'tabPanel',
  'syncedBlock',
]);

/**
 * Progressive Notion-style Ctrl+A / Cmd+A across all block types:
 * 1. If cursor is inside a textblock (paragraph, heading, codeBlock, etc.) and its full content
 *    isn't selected yet -> select only that textblock's content.
 * 2. If already selected -> expand progressively to each enclosing container
 *    (list item -> list, callout, toggle, table cell -> table, column, tab panel, synced block).
 * 3. Finally -> select the entire document (AllSelection).
 */
export const SmartSelectAll = Extension.create({
  name: 'smartSelectAll',
  priority: 1000,

  addKeyboardShortcuts() {
    return {
      'Mod-a': ({ editor }) => {
        const { state, view } = editor;
        const { selection, doc } = state;

        if (selection instanceof AllSelection) {
          return true;
        }

        const { from, to, $from } = selection;

        // 1. If inside a textblock, try selecting just that block's full content first
        for (let d = $from.depth; d >= 1; d--) {
          const node = $from.node(d);
          if (node.isTextblock) {
            const start = $from.start(d);
            const end = $from.end(d);
            if (end > start && (from > start || to < end)) {
              view.dispatch(
                state.tr.setSelection(TextSelection.create(doc, start, end))
              );
              return true;
            }
            break;
          }
        }

        // 2. Otherwise walk upward through enclosing container nodes
        for (let d = $from.depth; d >= 1; d--) {
          const node = $from.node(d);
          if (!CONTAINER_TYPES.has(node.type.name)) continue;

          const cStart = $from.start(d);
          const cEnd = $from.end(d);
          // Find valid text selection boundaries inside this container
          try {
            const selStart = TextSelection.findFrom(doc.resolve(cStart), 1, true);
            const selEnd = TextSelection.findFrom(doc.resolve(cEnd), -1, true);
            if (!selStart || !selEnd) continue;
            const targetFrom = selStart.from;
            const targetTo = selEnd.to;
            if (
              targetTo > targetFrom &&
              (from > targetFrom || to < targetTo)
            ) {
              view.dispatch(
                state.tr.setSelection(
                  TextSelection.create(doc, targetFrom, targetTo)
                )
              );
              return true;
            }
          } catch {
            continue;
          }
        }

        // 3. Final step: select entire document
        view.dispatch(state.tr.setSelection(new AllSelection(doc)));
        return true;
      },
    };
  },
});
