import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  $deleteTableColumn__EXPERIMENTAL,
  $deleteTableRow__EXPERIMENTAL,
  $getTableCellNodeFromLexicalNode,
  $getTableNodeFromLexicalNodeOrThrow,
  $insertTableColumn__EXPERIMENTAL,
  $insertTableRow__EXPERIMENTAL,
  $isTableCellNode,
  $isTableNode,
  $isTableRowNode,
  TableCellHeaderStates,
  TableCellNode,
  TableNode,
} from '@lexical/table';
import {
  $createParagraphNode,
  $getNodeByKey,
  $getSelection,
  $isRangeSelection,
  COMMAND_PRIORITY_LOW,
  KEY_TAB_COMMAND,
  type NodeKey,
} from 'lexical';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  Columns2,
  Eraser,
  Plus,
  Rows2,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

const CELL_COLORS = [
  { label: 'Default', value: null, swatch: 'transparent' },
  { label: 'Gray', value: 'rgba(148, 143, 168, 0.16)', swatch: '#8b85a1' },
  { label: 'Purple', value: 'rgba(139, 102, 255, 0.22)', swatch: '#8b66ff' },
  { label: 'Blue', value: 'rgba(72, 149, 255, 0.20)', swatch: '#4895ff' },
  { label: 'Green', value: 'rgba(56, 189, 132, 0.20)', swatch: '#38bd84' },
  { label: 'Amber', value: 'rgba(240, 180, 76, 0.22)', swatch: '#f0b44c' },
  { label: 'Red', value: 'rgba(242, 116, 124, 0.22)', swatch: '#f2747c' },
] as const;

const MIN_COL_WIDTH = 64;

interface ActiveTableRect {
  tableKey: NodeKey;
  cellKey: NodeKey;
  tableTop: number;
  tableLeft: number;
  tableWidth: number;
  tableHeight: number;
  cellTop: number;
  cellRight: number;
  rowCount: number;
  colCount: number;
  dividerXs: number[];
}

export function TableActionMenu({ disabled }: { disabled: boolean }) {
  const [editor] = useLexicalComposerContext();
  const [active, setActive] = useState<ActiveTableRect | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [dragGuideX, setDragGuideX] = useState<number | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    tableKey: NodeKey;
    tableEl: HTMLTableElement;
    tableRect: DOMRect;
    colIndex: number;
    startX: number;
    startWidths: number[];
    currentWidths: number[];
  } | null>(null);

  const measureActive = useCallback(() => {
    if (disabled) {
      setActive(null);
      return;
    }

    editor.getEditorState().read(() => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection)) {
        setActive(null);
        return;
      }

      const cellNode = $getTableCellNodeFromLexicalNode(selection.anchor.getNode());
      if (!cellNode) {
        setActive(null);
        return;
      }

      const tableNode = $getTableNodeFromLexicalNodeOrThrow(cellNode);
      const rawTableEl = editor.getElementByKey(tableNode.getKey());
      const tableEl = (rawTableEl?.querySelector('table') ?? rawTableEl) as HTMLTableElement | null;
      const cellEl = editor.getElementByKey(cellNode.getKey());
      if (!tableEl || !cellEl) {
        setActive(null);
        return;
      }

      const tableRect = tableEl.getBoundingClientRect();
      const cellRect = cellEl.getBoundingClientRect();
      const rows = tableNode.getChildren().filter($isTableRowNode);
      const firstDomRow = tableEl.rows?.[0];
      const dividerXs: number[] = [];
      if (firstDomRow && firstDomRow.cells.length > 1) {
        for (let i = 0; i < firstDomRow.cells.length - 1; i += 1) {
          dividerXs.push(Math.round(firstDomRow.cells[i].getBoundingClientRect().right));
        }
      }
      const firstRow = rows[0];
      const colCount = firstRow ? firstRow.getChildren().filter($isTableCellNode).length : 0;

      const nextActive: ActiveTableRect = {
        tableKey: tableNode.getKey(),
        cellKey: cellNode.getKey(),
        tableTop: Math.round(tableRect.top),
        tableLeft: Math.round(tableRect.left),
        tableWidth: Math.round(tableRect.width),
        tableHeight: Math.round(tableRect.height),
        cellTop: Math.round(cellRect.top),
        cellRight: Math.round(cellRect.right),
        rowCount: rows.length,
        colCount,
        dividerXs,
      };

      setActive((prev) =>
        prev &&
        prev.tableKey === nextActive.tableKey &&
        prev.cellKey === nextActive.cellKey &&
        prev.tableTop === nextActive.tableTop &&
        prev.tableLeft === nextActive.tableLeft &&
        prev.tableWidth === nextActive.tableWidth &&
        prev.tableHeight === nextActive.tableHeight &&
        prev.cellTop === nextActive.cellTop &&
        prev.cellRight === nextActive.cellRight &&
        prev.rowCount === nextActive.rowCount &&
        prev.colCount === nextActive.colCount &&
        prev.dividerXs.length === nextActive.dividerXs.length &&
        prev.dividerXs.every((x, i) => x === nextActive.dividerXs[i])
          ? prev
          : nextActive,
      );
    });
  }, [disabled, editor]);

  // Keep handles aligned on editor updates, scroll, and resize
  useEffect(() => {
    if (disabled) return;
    const unregister = editor.registerUpdateListener(() => {
      if (!dragRef.current) measureActive();
    });
    const onScrollOrResize = () => {
      if (!dragRef.current) measureActive();
      setMenuOpen(false);
    };
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      unregister();
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [disabled, editor, measureActive]);

  // Close cell menu when clicking outside
  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [menuOpen]);

  // Notion-like: pressing Tab in the very last cell appends a new row automatically
  useEffect(() => {
    if (disabled) return;
    return editor.registerCommand(
      KEY_TAB_COMMAND,
      (event: KeyboardEvent) => {
        if (event.shiftKey) return false;
        const selection = $getSelection();
        if (!$isRangeSelection(selection)) return false;
        const cell = $getTableCellNodeFromLexicalNode(selection.anchor.getNode());
        if (!cell) return false;
        const row = cell.getParent();
        if (!$isTableRowNode(row)) return false;
        const table = row.getParent();
        if (!$isTableNode(table)) return false;

        if (cell.getNextSibling() === null && row.getNextSibling() === null) {
          event.preventDefault();
          $insertTableRow__EXPERIMENTAL(true);
          const newLastRow = table.getLastChild();
          if ($isTableRowNode(newLastRow)) {
            const firstCell = newLastRow.getFirstChild();
            if ($isTableCellNode(firstCell)) {
              firstCell.getFirstChild()?.selectStart();
            }
          }
          return true;
        }
        return false;
      },
      COMMAND_PRIORITY_LOW,
    );
  }, [disabled, editor]);

  // Real DOM pointer-captured drag handlers for every interior column divider
  const applyPreviewWidths = (tableEl: HTMLTableElement, widths: number[]) => {
    let colGroup = tableEl.querySelector(':scope > colgroup');
    if (!colGroup) {
      colGroup = document.createElement('colgroup');
      for (let i = 0; i < widths.length; i += 1) {
        colGroup.appendChild(document.createElement('col'));
      }
      tableEl.insertBefore(colGroup, tableEl.firstChild);
    }
    const cols = colGroup.querySelectorAll('col');
    const total = widths.reduce((sum, w) => sum + w, 0);
    for (let i = 0; i < widths.length; i += 1) {
      const col = cols[i] as HTMLElement | undefined;
      if (col && total > 0) {
        col.style.width = `${widths[i]}px`;
      }
    }
  };

  const startColumnDrag = (e: React.PointerEvent<HTMLDivElement>, colIndex: number) => {
    if (!active) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();

    const rawTableEl = editor.getElementByKey(active.tableKey);
    const tableEl = (rawTableEl?.querySelector('table') ?? rawTableEl) as HTMLTableElement | null;
    const firstRow = tableEl?.rows?.[0];
    if (!tableEl || !firstRow || firstRow.cells.length < 2) return;

    const startWidths = Array.from(firstRow.cells).map((cell) =>
      Math.max(MIN_COL_WIDTH, Math.round(cell.getBoundingClientRect().width)),
    );
    const tableRect = tableEl.getBoundingClientRect();

    dragRef.current = {
      tableKey: active.tableKey,
      tableEl,
      tableRect,
      colIndex,
      startX: e.clientX,
      startWidths,
      currentWidths: [...startWidths],
    };

    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingIdx(colIndex);
    setDragGuideX(Math.round(tableRect.left + startWidths.slice(0, colIndex + 1).reduce((a, b) => a + b, 0)));
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  };

  const moveColumnDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    e.preventDefault();

    const rawDelta = e.clientX - drag.startX;
    const leftStart = drag.startWidths[drag.colIndex];
    const rightStart = drag.startWidths[drag.colIndex + 1];
    const minDelta = MIN_COL_WIDTH - leftStart;
    const maxDelta = rightStart - MIN_COL_WIDTH;
    const clamped = Math.max(minDelta, Math.min(maxDelta, rawDelta));

    const nextWidths = [...drag.startWidths];
    nextWidths[drag.colIndex] = Math.round(leftStart + clamped);
    nextWidths[drag.colIndex + 1] = Math.round(rightStart - clamped);
    drag.currentWidths = nextWidths;

    applyPreviewWidths(drag.tableEl, nextWidths);
    const edgeX = drag.tableRect.left + nextWidths.slice(0, drag.colIndex + 1).reduce((a, b) => a + b, 0);
    setDragGuideX(Math.round(edgeX));
  };

  const endColumnDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const { tableKey, currentWidths } = drag;
    dragRef.current = null;
    setDraggingIdx(null);
    setDragGuideX(null);
    document.body.style.cursor = '';
    document.body.style.userSelect = '';

    editor.update(() => {
      const tableNode = $getNodeByKey(tableKey);
      if ($isTableNode(tableNode)) {
        tableNode.setColWidths(currentWidths);
      }
    });
    window.setTimeout(measureActive, 30);
  };

  const resetColumnWidths = () => {
    if (!active) return;
    const rawTableEl = editor.getElementByKey(active.tableKey);
    const tableEl = (rawTableEl?.querySelector('table') ?? rawTableEl) as HTMLTableElement | null;
    tableEl?.querySelector(':scope > colgroup')?.remove();
    editor.update(() => {
      const tableNode = $getNodeByKey(active.tableKey);
      if ($isTableNode(tableNode)) {
        tableNode.setColWidths(undefined);
      }
    });
    window.setTimeout(measureActive, 30);
  };

  const runOnActiveCell = (fn: (cell: TableCellNode, table: TableNode) => void) => {
    if (!active) return;
    editor.update(() => {
      const cell = $getNodeByKey(active.cellKey);
      const table = $getNodeByKey(active.tableKey);
      if ($isTableCellNode(cell) && $isTableNode(table)) {
        cell.selectStart();
        fn(cell, table);
      }
    });
    setMenuOpen(false);
    window.setTimeout(measureActive, 40);
  };

  const appendBottomRow = () => {
    if (!active) return;
    editor.update(() => {
      const table = $getNodeByKey(active.tableKey);
      if (!$isTableNode(table)) return;
      const lastRow = table.getLastChild();
      if (!$isTableRowNode(lastRow)) return;
      const lastCell = lastRow.getLastChild();
      if (!$isTableCellNode(lastCell)) return;
      lastCell.selectStart();
      $insertTableRow__EXPERIMENTAL(true);
      const appendedRow = table.getLastChild();
      if ($isTableRowNode(appendedRow)) {
        appendedRow.getFirstChild()?.selectStart();
      }
    });
    window.setTimeout(measureActive, 40);
  };

  const appendRightColumn = () => {
    if (!active) return;
    editor.update(() => {
      const table = $getNodeByKey(active.tableKey);
      if (!$isTableNode(table)) return;
      const firstRow = table.getFirstChild();
      if (!$isTableRowNode(firstRow)) return;
      const lastCell = firstRow.getLastChild();
      if (!$isTableCellNode(lastCell)) return;
      lastCell.selectStart();
      table.setColWidths(undefined);
      $insertTableColumn__EXPERIMENTAL(true);
    });
    window.setTimeout(measureActive, 40);
  };

  const toggleHeaderRow = () => {
    runOnActiveCell((_cell, table) => {
      const firstRow = table.getFirstChild();
      if (!$isTableRowNode(firstRow)) return;
      for (const c of firstRow.getChildren()) {
        if ($isTableCellNode(c)) {
          c.toggleHeaderStyle(TableCellHeaderStates.ROW);
        }
      }
    });
  };

  const toggleHeaderColumn = () => {
    runOnActiveCell((_cell, table) => {
      for (const r of table.getChildren()) {
        if (!$isTableRowNode(r)) continue;
        const firstCell = r.getFirstChild();
        if ($isTableCellNode(firstCell)) {
          firstCell.toggleHeaderStyle(TableCellHeaderStates.COLUMN);
        }
      }
    });
  };

  const clearCell = () => {
    runOnActiveCell((cell) => {
      cell.clear();
      const p = $createParagraphNode();
      cell.append(p);
      p.selectStart();
    });
  };

  const setCellBackground = (color: string | null) => {
    runOnActiveCell((cell) => {
      cell.setBackgroundColor(color);
    });
  };

  const openCellMenu = (btn: HTMLButtonElement) => {
    const rect = btn.getBoundingClientRect();
    const estHeight = 410;
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const top =
      spaceBelow >= estHeight
        ? rect.bottom + 4
        : Math.max(8, Math.min(rect.top - estHeight - 4, window.innerHeight - estHeight - 12));
    setMenuPos({
      top: Math.max(8, top),
      left: Math.max(8, Math.min(rect.left - 190, window.innerWidth - 228)),
    });
    setMenuOpen((v) => !v);
  };

  if (disabled) return null;

  return (
    <>
      {active && (
        <>
          {/* Real interactive column resize handles (zero conflict with TableObserver) */}
          {active.dividerXs.map((x, idx) => (
            <div
              key={`${active.tableKey}-div-${idx}`}
              className={`se-table-col-handle ${draggingIdx === idx ? 'dragging' : ''}`}
              style={{
                left: `${(draggingIdx === idx && dragGuideX !== null ? dragGuideX : x) - 6}px`,
                top: `${active.tableTop}px`,
                height: `${active.tableHeight}px`,
              }}
              onPointerDown={(e) => startColumnDrag(e, idx)}
              onPointerMove={moveColumnDrag}
              onPointerUp={endColumnDrag}
              onPointerCancel={endColumnDrag}
              onDoubleClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                resetColumnWidths();
              }}
              title="Drag to resize column (double-click to reset)"
              aria-label={`Resize column ${idx + 1}`}
            />
          ))}

          {/* Notion-style bottom edge "+ New row" bar */}
          <button
            type="button"
            className="se-table-edge-btn se-table-add-row-bar"
            style={{
              top: `${active.tableTop + active.tableHeight + 4}px`,
              left: `${active.tableLeft}px`,
              width: `${active.tableWidth}px`,
            }}
            onMouseDown={(e) => {
              e.preventDefault();
              appendBottomRow();
            }}
            title="Add row below"
          >
            <Plus size={13} /> New row
          </button>

          {/* Notion-style right edge "+" column bar */}
          <button
            type="button"
            className="se-table-edge-btn se-table-add-col-bar"
            style={{
              top: `${active.tableTop}px`,
              left: `${active.tableLeft + active.tableWidth + 4}px`,
              height: `${active.tableHeight}px`,
            }}
            onMouseDown={(e) => {
              e.preventDefault();
              appendRightColumn();
            }}
            title="Add column right"
          >
            <Plus size={13} />
          </button>

          {/* Active cell action trigger */}
          <button
            type="button"
            className="se-table-cell-trigger"
            style={{
              top: `${active.cellTop + 5}px`,
              left: `${Math.min(active.cellRight - 24, window.innerWidth - 32)}px`,
            }}
            onMouseDown={(e) => {
              e.preventDefault();
              openCellMenu(e.currentTarget);
            }}
            title="Table cell options"
            aria-label="Table cell options"
          >
            <ChevronDown size={13} />
          </button>
        </>
      )}

      {menuOpen && active && (
        <div
          ref={menuRef}
          className="se-menu se-table-menu"
          style={{ top: `${menuPos.top}px`, left: `${menuPos.left}px` }}
        >
          <button type="button" onClick={() => runOnActiveCell(() => $insertTableRow__EXPERIMENTAL(false))}>
            <ArrowUp size={14} /> Insert row above
          </button>
          <button type="button" onClick={() => runOnActiveCell(() => $insertTableRow__EXPERIMENTAL(true))}>
            <ArrowDown size={14} /> Insert row below
          </button>
          <button
            type="button"
            onClick={() =>
              runOnActiveCell((_cell, table) => {
                table.setColWidths(undefined);
                $insertTableColumn__EXPERIMENTAL(false);
              })
            }
          >
            <ArrowLeft size={14} /> Insert column left
          </button>
          <button
            type="button"
            onClick={() =>
              runOnActiveCell((_cell, table) => {
                table.setColWidths(undefined);
                $insertTableColumn__EXPERIMENTAL(true);
              })
            }
          >
            <ArrowRight size={14} /> Insert column right
          </button>

          <div className="se-menu-divider" />

          <button type="button" onClick={toggleHeaderRow}>
            <Rows2 size={14} /> Toggle header row
          </button>
          <button type="button" onClick={toggleHeaderColumn}>
            <Columns2 size={14} /> Toggle header column
          </button>

          <div className="se-menu-divider" />

          <div className="se-menu-section-label">Cell color</div>
          <div className="se-color-row">
            {CELL_COLORS.map((c) => (
              <button
                key={c.label}
                type="button"
                className="se-swatch-btn"
                title={c.label}
                onClick={() => setCellBackground(c.value)}
              >
                <span
                  className={`se-swatch ${c.value === null ? 'se-swatch-none' : ''}`}
                  style={{ backgroundColor: c.swatch }}
                />
              </button>
            ))}
          </div>

          <div className="se-menu-divider" />

          <button type="button" onClick={clearCell}>
            <Eraser size={14} /> Clear cell
          </button>
          {active.rowCount > 1 && (
            <button
              type="button"
              className="se-menu-danger"
              onClick={() => runOnActiveCell(() => $deleteTableRow__EXPERIMENTAL())}
            >
              <Trash2 size={14} /> Delete row
            </button>
          )}
          {active.colCount > 1 && (
            <button
              type="button"
              className="se-menu-danger"
              onClick={() =>
                runOnActiveCell((_cell, table) => {
                  table.setColWidths(undefined);
                  $deleteTableColumn__EXPERIMENTAL();
                })
              }
            >
              <Trash2 size={14} /> Delete column
            </button>
          )}
          <button
            type="button"
            className="se-menu-danger"
            onClick={() =>
              runOnActiveCell((_cell, table) => {
                table.remove();
              })
            }
          >
            <Trash2 size={14} /> Delete table
          </button>
        </div>
      )}
    </>
  );
}
