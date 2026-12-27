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
  $getNearestNodeFromDOMNode,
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
}

interface ResizeHandleState {
  x: number;
  top: number;
  height: number;
  dragging: boolean;
}

const MIN_COL_WIDTH = 64;

export function TableActionMenu({ disabled }: { disabled: boolean }) {
  const [editor] = useLexicalComposerContext();
  const [active, setActive] = useState<ActiveTableRect | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [resizeHandle, setResizeHandle] = useState<ResizeHandleState | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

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
      const tableEl = rawTableEl?.querySelector('table') ?? rawTableEl;
      const cellEl = editor.getElementByKey(cellNode.getKey());
      if (!tableEl || !cellEl) {
        setActive(null);
        return;
      }

      const tableRect = tableEl.getBoundingClientRect();
      const cellRect = cellEl.getBoundingClientRect();
      const rows = tableNode.getChildren().filter($isTableRowNode);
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
        prev.colCount === nextActive.colCount
          ? prev
          : nextActive,
      );
    });
  }, [disabled, editor]);

  // Update floating handle positions on editor updates, scroll, and resize
  useEffect(() => {
    if (disabled) return;
    const unregister = editor.registerUpdateListener(() => {
      measureActive();
    });
    const onScrollOrResize = () => {
      measureActive();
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

  // Close menu when clicking outside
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

  // Notion-like behavior: pressing Tab in the very last cell appends a new row automatically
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

        const isLastCellInRow = cell.getNextSibling() === null;
        const isLastRow = row.getNextSibling() === null;
        if (isLastCellInRow && isLastRow) {
          event.preventDefault();
          $insertTableRow__EXPERIMENTAL(true);
          const newLastRow = table.getLastChild();
          if ($isTableRowNode(newLastRow)) {
            const firstCell = newLastRow.getFirstChild();
            if ($isTableCellNode(firstCell)) {
              const p = firstCell.getFirstChild();
              p?.selectStart();
            }
          }
          return true;
        }
        return false;
      },
      COMMAND_PRIORITY_LOW,
    );
  }, [disabled, editor]);

  // Notion-style column width resizing:
  // - Hovering near any interior column border highlights a full-height purple divider
  // - Dragging adjusts adjacent columns proportionally (outer table width stays fixed at 100%)
  // - Double-clicking a divider resets all columns to equal width
  useEffect(() => {
    if (disabled) return;
    const rootEl = editor.getRootElement();
    if (!rootEl) return;

    let drag: {
      tableKey: NodeKey;
      tableEl: HTMLTableElement;
      tableRect: DOMRect;
      colIndex: number;
      startX: number;
      startWidths: number[];
      currentWidths: number[];
    } | null = null;

    const findDividerHit = (clientX: number, clientY: number) => {
      const target = document.elementFromPoint(clientX, clientY) as HTMLElement | null;
      const cellEl = target?.closest('td, th') as HTMLTableCellElement | null;
      if (!cellEl || !rootEl.contains(cellEl)) return null;
      const tableEl = cellEl.closest('table') as HTMLTableElement | null;
      if (!tableEl) return null;

      const row = tableEl.rows[0];
      if (!row || row.cells.length < 2) return null;

      const tableRect = tableEl.getBoundingClientRect();
      if (clientY < tableRect.top - 4 || clientY > tableRect.bottom + 4) return null;

      // Check every interior column divider (between col i and col i+1)
      for (let i = 0; i < row.cells.length - 1; i += 1) {
        const edgeX = row.cells[i].getBoundingClientRect().right;
        if (Math.abs(clientX - edgeX) <= 8) {
          return { tableEl, tableRect, colIndex: i, edgeX };
        }
      }
      return null;
    };

    const readColWidths = (tableEl: HTMLTableElement): number[] => {
      const row = tableEl.rows[0];
      if (!row) return [];
      return Array.from(row.cells).map((cell) =>
        Math.max(MIN_COL_WIDTH, Math.round(cell.getBoundingClientRect().width)),
      );
    };

    const applyPreviewWidths = (tableEl: HTMLTableElement, widths: number[]) => {
      let colGroup = tableEl.querySelector('colgroup');
      if (!colGroup) {
        colGroup = document.createElement('colgroup');
        for (let i = 0; i < widths.length; i += 1) {
          colGroup.appendChild(document.createElement('col'));
        }
        tableEl.insertBefore(colGroup, tableEl.firstChild);
      }
      const cols = colGroup.querySelectorAll('col');
      for (let i = 0; i < widths.length; i += 1) {
        if (cols[i]) {
          cols[i].style.width = `${widths[i]}px`;
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (drag) {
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
        setResizeHandle({
          x: edgeX,
          top: drag.tableRect.top,
          height: drag.tableRect.height,
          dragging: true,
        });
        return;
      }

      const hit = findDividerHit(e.clientX, e.clientY);
      if (hit) {
        rootEl.style.cursor = 'col-resize';
        const nextX = Math.round(hit.edgeX);
        const nextTop = Math.round(hit.tableRect.top);
        const nextHeight = Math.round(hit.tableRect.height);
        setResizeHandle((prev) =>
          prev &&
          !prev.dragging &&
          prev.x === nextX &&
          prev.top === nextTop &&
          prev.height === nextHeight
            ? prev
            : { x: nextX, top: nextTop, height: nextHeight, dragging: false },
        );
      } else {
        if (rootEl.style.cursor === 'col-resize') {
          rootEl.style.cursor = '';
        }
        setResizeHandle((prev) => (prev ? null : prev));
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const hit = findDividerHit(e.clientX, e.clientY);
      if (!hit) return;

      e.preventDefault();
      e.stopPropagation();

      let tableKey: NodeKey | null = null;
      editor.getEditorState().read(() => {
        const node = $getNearestNodeFromDOMNode(hit.tableEl);
        if ($isTableNode(node)) {
          tableKey = node.getKey();
        }
      });
      if (!tableKey) return;

      const startWidths = readColWidths(hit.tableEl);
      if (startWidths.length < 2) return;

      drag = {
        tableKey,
        tableEl: hit.tableEl,
        tableRect: hit.tableRect,
        colIndex: hit.colIndex,
        startX: e.clientX,
        startWidths,
        currentWidths: [...startWidths],
      };

      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
      setResizeHandle({
        x: hit.edgeX,
        top: hit.tableRect.top,
        height: hit.tableRect.height,
        dragging: true,
      });
    };

    const finishDrag = () => {
      if (!drag) return;
      const { tableKey, currentWidths } = drag;
      drag = null;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      rootEl.style.cursor = '';
      setResizeHandle(null);

      editor.update(() => {
        const tableNode = $getNodeByKey(tableKey);
        if ($isTableNode(tableNode)) {
          tableNode.setColWidths(currentWidths);
        }
      });
      window.setTimeout(measureActive, 30);
    };

    const onDoubleClick = (e: MouseEvent) => {
      const hit = findDividerHit(e.clientX, e.clientY);
      if (!hit) return;
      e.preventDefault();
      e.stopPropagation();

      editor.update(() => {
        const node = $getNearestNodeFromDOMNode(hit.tableEl);
        if ($isTableNode(node)) {
          node.setColWidths(undefined);
        }
      });
      const cols = hit.tableEl.querySelectorAll('col');
      cols.forEach((col) => {
        col.style.width = '';
      });
      setResizeHandle(null);
      window.setTimeout(measureActive, 30);
    };

    window.addEventListener('pointermove', onPointerMove);
    rootEl.addEventListener('pointerdown', onPointerDown, true);
    rootEl.addEventListener('dblclick', onDoubleClick);
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      rootEl.removeEventListener('pointerdown', onPointerDown, true);
      rootEl.removeEventListener('dblclick', onDoubleClick);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [disabled, editor, measureActive]);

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
      {resizeHandle && (
        <div
          className={`se-table-resize-guide ${resizeHandle.dragging ? 'dragging' : ''}`}
          style={{
            left: `${resizeHandle.x - 1.5}px`,
            top: `${resizeHandle.top}px`,
            height: `${resizeHandle.height}px`,
          }}
        />
      )}

      {active && (
        <>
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
