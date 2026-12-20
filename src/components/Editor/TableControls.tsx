import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Editor } from '@tiptap/react';
import { TextSelection } from '@tiptap/pm/state';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Copy,
  GripHorizontal,
  GripVertical,
  Maximize2,
  MoreHorizontal,
  PanelLeft,
  PanelTop,
  Plus,
  Trash2,
} from 'lucide-react';

interface ActiveTableInfo {
  tablePos: number;
  tableEl: HTMLTableElement;
  wrapperRect: { top: number; left: number; width: number; height: number; right: number; bottom: number };
  tableRect: { top: number; left: number; width: number; height: number; right: number; bottom: number };
  rowCount: number;
  colCount: number;
  fitWidth: boolean;
}

interface HoveredCellMeta {
  rowIndex: number;
  colIndex: number;
  cellRect: { top: number; left: number; width: number; height: number; right: number; bottom: number };
  rowTop: number;
  rowHeight: number;
  colLeft: number;
  colWidth: number;
}

type OpenMenuState =
  | { kind: 'row'; rowIndex: number; top: number; left: number }
  | { kind: 'col'; colIndex: number; top: number; left: number }
  | { kind: 'table'; top: number; left: number }
  | null;

function findTableAtPos(
  editor: Editor,
  tableEl: HTMLTableElement
): { tablePos: number; nodeSize: number; rowCount: number; colCount: number; fitWidth: boolean } | null {
  try {
    const pos = editor.view.posAtDOM(tableEl, 0);
    const $pos = editor.state.doc.resolve(pos);
    for (let d = $pos.depth; d > 0; d--) {
      const node = $pos.node(d);
      if (node.type.name === 'table') {
        const firstRow = node.childCount > 0 ? node.child(0) : null;
        return {
          tablePos: $pos.before(d),
          nodeSize: node.nodeSize,
          rowCount: node.childCount,
          colCount: firstRow ? firstRow.childCount : 0,
          fitWidth: Boolean(node.attrs.fitWidth),
        };
      }
    }
  } catch {
    return null;
  }
  return null;
}

function selectCellInTable(
  editor: Editor,
  tablePos: number,
  rowIndex: number,
  colIndex: number
): boolean {
  const { state, view } = editor;
  const tableNode = state.doc.nodeAt(tablePos);
  if (!tableNode || tableNode.type.name !== 'table') return false;
  const safeRow = Math.max(0, Math.min(rowIndex, tableNode.childCount - 1));
  const rowNode = tableNode.child(safeRow);
  const safeCol = Math.max(0, Math.min(colIndex, rowNode.childCount - 1));

  let offset = tablePos + 1;
  for (let r = 0; r < safeRow; r++) {
    offset += tableNode.child(r).nodeSize;
  }
  offset += 1; // enter tableRow
  for (let c = 0; c < safeCol; c++) {
    offset += rowNode.child(c).nodeSize;
  }
  const innerPos = Math.min(offset + 2, state.doc.content.size);
  try {
    const sel = TextSelection.near(state.doc.resolve(innerPos));
    view.dispatch(state.tr.setSelection(sel));
    return true;
  } catch {
    return false;
  }
}

function duplicateRowInTable(editor: Editor, tablePos: number, rowIndex: number): void {
  const { state, view } = editor;
  const tableNode = state.doc.nodeAt(tablePos);
  if (!tableNode || rowIndex < 0 || rowIndex >= tableNode.childCount) return;

  let offset = tablePos + 1;
  for (let r = 0; r < rowIndex; r++) {
    offset += tableNode.child(r).nodeSize;
  }
  const rowNode = tableNode.child(rowIndex);
  const clone = rowNode.copy(rowNode.content);
  view.dispatch(state.tr.insert(offset + rowNode.nodeSize, clone));
}

function duplicateColumnInTable(editor: Editor, tablePos: number, colIndex: number): void {
  const { state, view } = editor;
  const tableNode = state.doc.nodeAt(tablePos);
  if (!tableNode || tableNode.childCount === 0) return;

  let tr = state.tr;
  for (let r = tableNode.childCount - 1; r >= 0; r--) {
    const rowNode = tableNode.child(r);
    if (colIndex >= rowNode.childCount) continue;

    let rowOffset = tablePos + 1;
    for (let pr = 0; pr < r; pr++) {
      rowOffset += tableNode.child(pr).nodeSize;
    }
    let cellOffset = rowOffset + 1;
    for (let c = 0; c < colIndex; c++) {
      cellOffset += rowNode.child(c).nodeSize;
    }
    const cellNode = rowNode.child(colIndex);
    const clone = cellNode.copy(cellNode.content);
    tr = tr.insert(cellOffset + cellNode.nodeSize, clone);
  }
  if (tr.docChanged) {
    view.dispatch(tr);
  }
}

function setColumnAlignment(
  editor: Editor,
  tablePos: number,
  colIndex: number,
  align: 'left' | 'center' | 'right'
): void {
  const { state, view } = editor;
  const tableNode = state.doc.nodeAt(tablePos);
  if (!tableNode) return;

  const tr = state.tr;
  let rowOffset = tablePos + 1;
  for (let r = 0; r < tableNode.childCount; r++) {
    const rowNode = tableNode.child(r);
    if (colIndex < rowNode.childCount) {
      let cellOffset = rowOffset + 1;
      for (let c = 0; c < colIndex; c++) {
        cellOffset += rowNode.child(c).nodeSize;
      }
      const cellNode = rowNode.child(colIndex);
      tr.setNodeMarkup(cellOffset, undefined, {
        ...cellNode.attrs,
        textAlign: align,
      });
    }
    rowOffset += rowNode.nodeSize;
  }
  if (tr.docChanged) {
    view.dispatch(tr);
  }
}

export const TableControls: React.FC<{
  editor: Editor;
  containerRef: React.RefObject<HTMLDivElement | null>;
}> = ({ editor, containerRef }) => {
  const [tableInfo, setTableInfo] = useState<ActiveTableInfo | null>(null);
  const [hoveredCell, setHoveredCell] = useState<HoveredCellMeta | null>(null);
  const [openMenu, setOpenMenu] = useState<OpenMenuState>(null);

  const controlsHoverRef = useRef(false);
  const activeTableElRef = useRef<HTMLTableElement | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const measureTable = useCallback(
    (tableEl: HTMLTableElement): ActiveTableInfo | null => {
      const container = containerRef.current;
      if (!container || !tableEl.isConnected) return null;
      const meta = findTableAtPos(editor, tableEl);
      if (!meta) return null;
      const containerRect = container.getBoundingClientRect();
      const wrapper = (tableEl.closest('.tableWrapper') as HTMLElement) || tableEl;
      const wRect = wrapper.getBoundingClientRect();
      const tRect = tableEl.getBoundingClientRect();

      return {
        tablePos: meta.tablePos,
        tableEl,
        rowCount: meta.rowCount,
        colCount: meta.colCount,
        fitWidth: meta.fitWidth,
        wrapperRect: {
          top: wRect.top - containerRect.top,
          left: wRect.left - containerRect.left,
          width: wRect.width,
          height: wRect.height,
          right: wRect.right - containerRect.left,
          bottom: wRect.bottom - containerRect.top,
        },
        tableRect: {
          top: tRect.top - containerRect.top,
          left: tRect.left - containerRect.left,
          width: tRect.width,
          height: tRect.height,
          right: tRect.right - containerRect.left,
          bottom: tRect.bottom - containerRect.top,
        },
      };
    },
    [containerRef, editor]
  );

  const measureCell = useCallback(
    (
      tableEl: HTMLTableElement,
      rowIndex: number,
      colIndex: number
    ): HoveredCellMeta | null => {
      const container = containerRef.current;
      if (!container) return null;
      const row = tableEl.rows[rowIndex];
      const cell = row?.cells[colIndex];
      if (!row || !cell) return null;

      const cRect = container.getBoundingClientRect();
      const rRect = row.getBoundingClientRect();
      const cellRect = cell.getBoundingClientRect();
      return {
        rowIndex,
        colIndex,
        rowTop: rRect.top - cRect.top,
        rowHeight: rRect.height,
        colLeft: cellRect.left - cRect.left,
        colWidth: cellRect.width,
        cellRect: {
          top: cellRect.top - cRect.top,
          left: cellRect.left - cRect.left,
          width: cellRect.width,
          height: cellRect.height,
          right: cellRect.right - cRect.left,
          bottom: cellRect.bottom - cRect.top,
        },
      };
    },
    [containerRef]
  );

  // Track mouse hover over tables, rows, and columns
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const onMouseMove = (e: MouseEvent) => {
      if (openMenu || controlsHoverRef.current) return;
      const target = e.target as HTMLElement | null;
      const tableEl = target?.closest('table') as HTMLTableElement | null;

      if (tableEl && container.contains(tableEl)) {
        activeTableElRef.current = tableEl;
        const info = measureTable(tableEl);
        setTableInfo(info);

        const cellEl = target?.closest('td, th') as HTMLTableCellElement | null;
        if (cellEl && tableEl.contains(cellEl)) {
          const tr = cellEl.parentElement as HTMLTableRowElement | null;
          if (tr) {
            setHoveredCell(measureCell(tableEl, tr.rowIndex, cellEl.cellIndex));
          }
        }
        return;
      }

      // Give a small buffer around the active table so hovering edge '+' / handles works seamlessly
      if (activeTableElRef.current && activeTableElRef.current.isConnected) {
        const tRect = activeTableElRef.current.getBoundingClientRect();
        const withinBuffer =
          e.clientX >= tRect.left - 28 &&
          e.clientX <= tRect.right + 28 &&
          e.clientY >= tRect.top - 28 &&
          e.clientY <= tRect.bottom + 28;
        if (withinBuffer) {
          setTableInfo(measureTable(activeTableElRef.current));
          return;
        }
      }

      activeTableElRef.current = null;
      setTableInfo(null);
      setHoveredCell(null);
    };

    const onRefresh = () => {
      if (activeTableElRef.current && activeTableElRef.current.isConnected) {
        const info = measureTable(activeTableElRef.current);
        setTableInfo(info);
        if (hoveredCell) {
          setHoveredCell(
            measureCell(
              activeTableElRef.current,
              hoveredCell.rowIndex,
              hoveredCell.colIndex
            )
          );
        }
      } else {
        setTableInfo(null);
        setHoveredCell(null);
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('resize', onRefresh);
    editor.on('update', onRefresh);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('resize', onRefresh);
      editor.off('update', onRefresh);
    };
  }, [containerRef, editor, measureTable, measureCell, openMenu, hoveredCell]);

  // Close menus on outside click / Escape
  useEffect(() => {
    if (!openMenu) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [openMenu]);

  if (!tableInfo || !editor.isEditable) return null;

  const { tablePos, tableRect, rowCount, colCount, fitWidth } = tableInfo;

  const openPortalMenu = (
    kind: 'row' | 'col' | 'table',
    e: React.MouseEvent,
    extra?: { rowIndex?: number; colIndex?: number }
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 188;
    const menuHeight = 230;
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - menuWidth - 12));
    const top =
      window.innerHeight - rect.bottom < menuHeight
        ? Math.max(12, rect.top - menuHeight - 4)
        : rect.bottom + 4;

    if (kind === 'row') {
      setOpenMenu({ kind: 'row', rowIndex: extra?.rowIndex ?? 0, top, left });
    } else if (kind === 'col') {
      setOpenMenu({ kind: 'col', colIndex: extra?.colIndex ?? 0, top, left });
    } else {
      setOpenMenu({ kind: 'table', top, left });
    }
  };

  const handleAppendRow = () => {
    if (selectCellInTable(editor, tablePos, Math.max(0, rowCount - 1), 0)) {
      editor.chain().focus().addRowAfter().run();
    }
  };

  const handleAppendColumn = () => {
    if (selectCellInTable(editor, tablePos, 0, Math.max(0, colCount - 1))) {
      editor.chain().focus().addColumnAfter().run();
    }
  };

  const handleToggleFitWidth = () => {
    const { state, view } = editor;
    const node = state.doc.nodeAt(tablePos);
    if (!node) return;
    view.dispatch(
      state.tr.setNodeMarkup(tablePos, undefined, {
        ...node.attrs,
        fitWidth: !fitWidth,
      })
    );
    setOpenMenu(null);
  };

  return (
    <>
      {/* Bottom '+' bar to append row */}
      <button
        type="button"
        title="Add row"
        onMouseEnter={() => (controlsHoverRef.current = true)}
        onMouseLeave={() => (controlsHoverRef.current = false)}
        onClick={handleAppendRow}
        style={{
          top: tableRect.bottom + 3,
          left: tableRect.left,
          width: tableRect.width,
        }}
        className="no-print absolute z-20 h-4 rounded-sm bg-hover/50 hover:bg-hover border border-transparent hover:border-borderSubtle flex items-center justify-center text-textMuted hover:text-textPrimary transition select-none"
      >
        <Plus className="w-3 h-3" />
      </button>

      {/* Right '+' bar to append column */}
      <button
        type="button"
        title="Add column"
        onMouseEnter={() => (controlsHoverRef.current = true)}
        onMouseLeave={() => (controlsHoverRef.current = false)}
        onClick={handleAppendColumn}
        style={{
          top: tableRect.top,
          left: tableRect.right + 3,
          height: tableRect.height,
        }}
        className="no-print absolute z-20 w-4 rounded-sm bg-hover/50 hover:bg-hover border border-transparent hover:border-borderSubtle flex items-center justify-center text-textMuted hover:text-textPrimary transition select-none"
      >
        <Plus className="w-3 h-3" />
      </button>

      {/* Tiny subtle '•••' table menu in top-right corner outside the table */}
      <button
        type="button"
        title="Table options"
        onMouseEnter={() => (controlsHoverRef.current = true)}
        onMouseLeave={() => (controlsHoverRef.current = false)}
        onClick={(e) => openPortalMenu('table', e)}
        style={{
          top: tableRect.top - 22,
          left: Math.max(tableRect.left, tableRect.right - 22),
        }}
        className="no-print absolute z-20 w-[22px] h-[18px] rounded bg-elevated/90 hover:bg-hover border border-borderSubtle flex items-center justify-center text-textMuted hover:text-textPrimary transition select-none"
      >
        <MoreHorizontal className="w-3.5 h-3.5" />
      </button>

      {/* Minimal hover handle on the active Row */}
      {hoveredCell && (
        <button
          type="button"
          title="Row options"
          onMouseEnter={() => (controlsHoverRef.current = true)}
          onMouseLeave={() => (controlsHoverRef.current = false)}
          onClick={(e) =>
            openPortalMenu('row', e, { rowIndex: hoveredCell.rowIndex })
          }
          style={{
            top: hoveredCell.rowTop + Math.max(0, (hoveredCell.rowHeight - 20) / 2),
            left: tableRect.left - 18,
          }}
          className="no-print absolute z-20 w-3.5 h-5 rounded-sm bg-elevated/90 hover:bg-accent hover:text-white border border-borderSubtle flex items-center justify-center text-textMuted transition select-none"
        >
          <GripVertical className="w-3 h-3" />
        </button>
      )}

      {/* Minimal hover handle on the active Column */}
      {hoveredCell && (
        <button
          type="button"
          title="Column options"
          onMouseEnter={() => (controlsHoverRef.current = true)}
          onMouseLeave={() => (controlsHoverRef.current = false)}
          onClick={(e) =>
            openPortalMenu('col', e, { colIndex: hoveredCell.colIndex })
          }
          style={{
            top: tableRect.top - 16,
            left: hoveredCell.colLeft + Math.max(0, (hoveredCell.colWidth - 22) / 2),
          }}
          className="no-print absolute z-20 w-[22px] h-3.5 rounded-sm bg-elevated/90 hover:bg-accent hover:text-white border border-borderSubtle flex items-center justify-center text-textMuted transition select-none"
        >
          <GripHorizontal className="w-3 h-3" />
        </button>
      )}

      {/* Compact Portal Menus */}
      {openMenu &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              top: openMenu.top,
              left: openMenu.left,
              zIndex: 9999,
            }}
            className="no-print w-48 rounded-lg notion-popover p-1 text-xs text-textPrimary select-none"
          >
            {openMenu.kind === 'row' && (
              <>
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-textMuted">
                  Row {openMenu.rowIndex + 1}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    selectCellInTable(editor, tablePos, openMenu.rowIndex, 0);
                    editor.chain().focus().addRowBefore().run();
                    setOpenMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-hover transition"
                >
                  <ArrowUp className="w-3.5 h-3.5 text-textMuted" />
                  <span>Insert above</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    selectCellInTable(editor, tablePos, openMenu.rowIndex, 0);
                    editor.chain().focus().addRowAfter().run();
                    setOpenMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-hover transition"
                >
                  <ArrowDown className="w-3.5 h-3.5 text-textMuted" />
                  <span>Insert below</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    duplicateRowInTable(editor, tablePos, openMenu.rowIndex);
                    setOpenMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-hover transition"
                >
                  <Copy className="w-3.5 h-3.5 text-textMuted" />
                  <span>Duplicate row</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    selectCellInTable(editor, tablePos, openMenu.rowIndex, 0);
                    editor.chain().focus().toggleHeaderRow().run();
                    setOpenMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-hover transition"
                >
                  <PanelTop className="w-3.5 h-3.5 text-textMuted" />
                  <span>Toggle header row</span>
                </button>
                <div className="my-1 border-t border-borderSubtle" />
                <button
                  type="button"
                  onClick={() => {
                    selectCellInTable(editor, tablePos, openMenu.rowIndex, 0);
                    editor.chain().focus().deleteRow().run();
                    setOpenMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-[var(--notion-text-red)] hover:bg-hover transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete row</span>
                </button>
              </>
            )}

            {openMenu.kind === 'col' && (
              <>
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-textMuted">
                  Column {openMenu.colIndex + 1}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    selectCellInTable(editor, tablePos, 0, openMenu.colIndex);
                    editor.chain().focus().addColumnBefore().run();
                    setOpenMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-hover transition"
                >
                  <ArrowLeft className="w-3.5 h-3.5 text-textMuted" />
                  <span>Insert left</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    selectCellInTable(editor, tablePos, 0, openMenu.colIndex);
                    editor.chain().focus().addColumnAfter().run();
                    setOpenMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-hover transition"
                >
                  <ArrowRight className="w-3.5 h-3.5 text-textMuted" />
                  <span>Insert right</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    duplicateColumnInTable(editor, tablePos, openMenu.colIndex);
                    setOpenMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-hover transition"
                >
                  <Copy className="w-3.5 h-3.5 text-textMuted" />
                  <span>Duplicate column</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    selectCellInTable(editor, tablePos, 0, openMenu.colIndex);
                    editor.chain().focus().toggleHeaderColumn().run();
                    setOpenMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-hover transition"
                >
                  <PanelLeft className="w-3.5 h-3.5 text-textMuted" />
                  <span>Toggle header column</span>
                </button>
                <div className="my-1 border-t border-borderSubtle" />
                <div className="flex items-center gap-0.5 px-1.5 py-0.5">
                  <button
                    type="button"
                    title="Align left"
                    onClick={() => {
                      setColumnAlignment(editor, tablePos, openMenu.colIndex, 'left');
                      setOpenMenu(null);
                    }}
                    className="flex-1 p-1 rounded hover:bg-hover flex justify-center text-textSecondary hover:text-textPrimary"
                  >
                    <AlignLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Align center"
                    onClick={() => {
                      setColumnAlignment(editor, tablePos, openMenu.colIndex, 'center');
                      setOpenMenu(null);
                    }}
                    className="flex-1 p-1 rounded hover:bg-hover flex justify-center text-textSecondary hover:text-textPrimary"
                  >
                    <AlignCenter className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Align right"
                    onClick={() => {
                      setColumnAlignment(editor, tablePos, openMenu.colIndex, 'right');
                      setOpenMenu(null);
                    }}
                    className="flex-1 p-1 rounded hover:bg-hover flex justify-center text-textSecondary hover:text-textPrimary"
                  >
                    <AlignRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="my-1 border-t border-borderSubtle" />
                <button
                  type="button"
                  onClick={() => {
                    selectCellInTable(editor, tablePos, 0, openMenu.colIndex);
                    editor.chain().focus().deleteColumn().run();
                    setOpenMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-[var(--notion-text-red)] hover:bg-hover transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete column</span>
                </button>
              </>
            )}

            {openMenu.kind === 'table' && (
              <>
                <button
                  type="button"
                  onClick={handleToggleFitWidth}
                  className="w-full flex items-center justify-between px-2 py-1.5 rounded-md hover:bg-hover transition"
                >
                  <span className="inline-flex items-center gap-2">
                    <Maximize2 className="w-3.5 h-3.5 text-textMuted" />
                    <span>Fit to width</span>
                  </span>
                  {fitWidth && (
                    <span className="text-[10px] text-accent font-medium">On</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    selectCellInTable(editor, tablePos, 0, 0);
                    editor.chain().focus().toggleHeaderRow().run();
                    setOpenMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-hover transition"
                >
                  <PanelTop className="w-3.5 h-3.5 text-textMuted" />
                  <span>Header row</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    selectCellInTable(editor, tablePos, 0, 0);
                    editor.chain().focus().toggleHeaderColumn().run();
                    setOpenMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-hover transition"
                >
                  <PanelLeft className="w-3.5 h-3.5 text-textMuted" />
                  <span>Header column</span>
                </button>
                <div className="my-1 border-t border-borderSubtle" />
                <button
                  type="button"
                  onClick={() => {
                    selectCellInTable(editor, tablePos, 0, 0);
                    editor.chain().focus().deleteTable().run();
                    setOpenMenu(null);
                    setTableInfo(null);
                    setHoveredCell(null);
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-[var(--notion-text-red)] hover:bg-hover transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete table</span>
                </button>
              </>
            )}
          </div>,
          document.body
        )}
    </>
  );
};
