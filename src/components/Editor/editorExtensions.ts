import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextStyle from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import type { Extensions } from '@tiptap/core';

import { ToggleBlock, ToggleSummary } from './extensions/ToggleBlock';
import { CustomCodeBlock } from './extensions/CodeBlock';
import { InlineMath } from './extensions/InlineMath';
import { MathBlock } from './extensions/MathBlock';
import { ImageBlock } from './extensions/ImageBlock';
import { FileChip } from './extensions/FileChip';
import { CalloutBlock } from './extensions/CalloutBlock';
import { PageLinkNode } from './extensions/PageLinkNode';
import { DateMentionNode } from './extensions/DateMentionNode';
import { BlockColor } from './extensions/BlockColor';
import { ColumnItem, ColumnList } from './extensions/ColumnsBlock';
import { TabPanel, TabsBlock } from './extensions/TabsBlock';
import { TableOfContentsBlock } from './extensions/TableOfContentsBlock';
import { SyncedBlock } from './extensions/SyncedBlock';
import { EmbedBlock } from './extensions/EmbedBlock';
import { LinkedDatabaseBlock } from './extensions/LinkedDatabaseBlock';
import { SmartSelectAll } from './extensions/SmartSelectAll';
import { PowerShortcuts } from './extensions/PowerShortcuts';
import {
  CustomTable,
  CustomTableCell,
  CustomTableHeader,
  CustomTableRow,
  TypographyAndInputRules,
} from './extensions/TableAndRules';

export function createNoteForgeExtensions(options?: {
  isPrintMode?: boolean;
}): Extensions {
  const isPrintMode = Boolean(options?.isPrintMode);

  const extensions: Extensions = [
    StarterKit.configure({
      codeBlock: false,
      heading: {
        levels: [1, 2, 3],
      },
    }),
    Underline,
    TextStyle,
    Color,
    Highlight.configure({
      multicolor: true,
    }),
    Link.configure({
      openOnClick: true,
      autolink: true,
      HTMLAttributes: {
        rel: 'noopener noreferrer',
        target: '_blank',
      },
    }),
    TaskList,
    TaskItem.configure({
      nested: true,
    }),
    ToggleSummary,
    ToggleBlock,
    CustomCodeBlock,
    InlineMath,
    MathBlock,
    ImageBlock,
    FileChip,
    CalloutBlock,
    PageLinkNode,
    DateMentionNode,
    CustomTable,
    CustomTableRow,
    CustomTableHeader,
    CustomTableCell,
    ColumnItem,
    ColumnList,
    TabPanel,
    TabsBlock,
    TableOfContentsBlock,
    SyncedBlock,
    EmbedBlock,
    LinkedDatabaseBlock,
    BlockColor,
    SmartSelectAll,
    PowerShortcuts,
    TypographyAndInputRules,
  ];

  if (!isPrintMode) {
    extensions.push(
      Placeholder.configure({
        placeholder: ({ node }) => {
          if (node.type.name === 'heading') {
            return `Heading ${node.attrs.level}`;
          }
          if (node.type.name === 'toggleSummary') {
            return 'Toggle title...';
          }
          return "Press '/' for commands...";
        },
        includeChildren: true,
      })
    );
  }

  return extensions;
}
