import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $isCodeNode, CodeNode } from '@lexical/code';
import { $isLinkNode, TOGGLE_LINK_COMMAND } from '@lexical/link';
import {
  INSERT_CHECK_LIST_COMMAND,
  INSERT_ORDERED_LIST_COMMAND,
  INSERT_UNORDERED_LIST_COMMAND,
  $isListNode,
  ListNode,
} from '@lexical/list';
import { $isHeadingNode } from '@lexical/rich-text';
import {
  $deleteTableColumn__EXPERIMENTAL,
  $deleteTableRow__EXPERIMENTAL,
  $getTableCellNodeFromLexicalNode,
  $insertTableColumn__EXPERIMENTAL,
  $insertTableRow__EXPERIMENTAL,
  $isTableNode,
} from '@lexical/table';
import { $findMatchingParent, $getNearestNodeOfType, mergeRegister } from '@lexical/utils';
import {
  $getSelection,
  $isRangeSelection,
  CAN_REDO_COMMAND,
  CAN_UNDO_COMMAND,
  COMMAND_PRIORITY_CRITICAL,
  FORMAT_TEXT_COMMAND,
  REDO_COMMAND,
  SELECTION_CHANGE_COMMAND,
  UNDO_COMMAND,
} from 'lexical';
import {
  AlertTriangle,
  Bold,
  Calendar,
  CheckSquare,
  ChevronDown,
  ChevronRightSquare,
  Clock,
  Code,
  Columns2,
  Copy,
  Download,
  FileCode2,
  FileText,
  Heading1,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Info,
  Italic,
  Lightbulb,
  Link as LinkIcon,
  List,
  ListOrdered,
  Minus,
  Plus,
  Printer,
  Quote,
  Redo2,
  Rows2,
  Search,
  ShieldAlert,
  Strikethrough,
  Table as TableIcon,
  Trash2,
  Underline,
  Undo2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  formatCodeBlock,
  formatHeading,
  formatParagraph,
  formatQuote,
  insertCallout,
  insertCollapsible,
  insertDateText,
  insertDivider,
  insertSimpleTable,
} from '../editor/editorCommands.ts';
import {
  downloadFile,
  exportNoteAsHtml,
  exportNoteAsMarkdown,
  importMarkdownIntoEditor,
} from '../editor/exporters.ts';
import { CODE_LANGUAGES } from '../editor/plugins/CodeHighlightPlugin.tsx';

type BlockType = 'paragraph' | 'h1' | 'h2' | 'h3' | 'quote' | 'code' | 'bullet' | 'number' | 'check';

export function Toolbar({
  disabled,
  onOpenImageDialog,
  onToggleFind,
  onStatus,
}: {
  disabled: boolean;
  onOpenImageDialog: () => void;
  onToggleFind: () => void;
  onStatus: (msg: { text: string; tone: 'info' | 'warning' | 'error' } | null) => void;
}) {
  const [editor] = useLexicalComposerContext();
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [blockType, setBlockType] = useState<BlockType>('paragraph');
  const [codeLanguage, setCodeLanguage] = useState<string>('typescript');
  const [isBold, setIsBold] = useState(false);
  const [isItalic, setIsItalic] = useState(false);
  const [isUnderline, setIsUnderline] = useState(false);
  const [isStrike, setIsStrike] = useState(false);
  const [isCode, setIsCode] = useState(false);
  const [isLink, setIsLink] = useState(false);
  const [inTable, setInTable] = useState(false);
  const [showInsertMenu, setShowInsertMenu] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showBlockMenu, setShowBlockMenu] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left?: number; right?: number }>({ top: 0 });

  const openMenuAt = (
    el: HTMLButtonElement,
    which: 'block' | 'insert' | 'more',
    alignRight = false,
  ) => {
    const rect = el.getBoundingClientRect();
    setMenuPos(
      alignRight
        ? { top: rect.bottom + 4, right: Math.max(8, window.innerWidth - rect.right) }
        : { top: rect.bottom + 4, left: Math.max(8, Math.min(rect.left, window.innerWidth - 224)) },
    );
    setShowBlockMenu(which === 'block' ? (v) => !v : false);
    setShowInsertMenu(which === 'insert' ? (v) => !v : false);
    setShowMoreMenu(which === 'more' ? (v) => !v : false);
  };

  const importInputRef = useRef<HTMLInputElement | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);

  const updateToolbar = useCallback(() => {
    const selection = $getSelection();
    if (!$isRangeSelection(selection)) return;

    setIsBold(selection.hasFormat('bold'));
    setIsItalic(selection.hasFormat('italic'));
    setIsUnderline(selection.hasFormat('underline'));
    setIsStrike(selection.hasFormat('strikethrough'));
    setIsCode(selection.hasFormat('code'));

    const anchorNode = selection.anchor.getNode();
    const parent = anchorNode.getParent();
    setIsLink($isLinkNode(parent) || $isLinkNode(anchorNode));

    const tableCell = $getTableCellNodeFromLexicalNode(anchorNode);
    setInTable(tableCell !== null);

    let element =
      anchorNode.getKey() === 'root'
        ? anchorNode
        : $findMatchingParent(anchorNode, (e) => {
            const p = e.getParent();
            return p !== null && p.getKey() === 'root';
          });
    if (!element) {
      element = anchorNode.getTopLevelElementOrThrow();
    }

    if ($isListNode(element)) {
      const parentList = $getNearestNodeOfType<ListNode>(anchorNode, ListNode);
      const listType = parentList ? parentList.getListType() : element.getListType();
      setBlockType(listType === 'bullet' || listType === 'number' || listType === 'check' ? listType : 'bullet');
    } else if ($isHeadingNode(element)) {
      const tag = element.getTag();
      setBlockType(tag === 'h1' || tag === 'h2' || tag === 'h3' ? tag : 'h3');
    } else if ($isCodeNode(element)) {
      setBlockType('code');
      setCodeLanguage(element.getLanguage() || 'plaintext');
    } else if (element.getType() === 'quote') {
      setBlockType('quote');
    } else {
      setBlockType('paragraph');
    }
  }, []);

  useEffect(() => {
    return mergeRegister(
      editor.registerUpdateListener(({ editorState }) => {
        editorState.read(() => {
          updateToolbar();
        });
      }),
      editor.registerCommand(
        SELECTION_CHANGE_COMMAND,
        () => {
          updateToolbar();
          return false;
        },
        COMMAND_PRIORITY_CRITICAL,
      ),
      editor.registerCommand(
        CAN_UNDO_COMMAND,
        (payload) => {
          setCanUndo(payload);
          return false;
        },
        COMMAND_PRIORITY_CRITICAL,
      ),
      editor.registerCommand(
        CAN_REDO_COMMAND,
        (payload) => {
          setCanRedo(payload);
          return false;
        },
        COMMAND_PRIORITY_CRITICAL,
      ),
    );
  }, [editor, updateToolbar]);

  // Close popovers when clicking outside
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setShowInsertMenu(false);
        setShowMoreMenu(false);
        setShowBlockMenu(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  const handleToggleLink = () => {
    if (isLink) {
      editor.dispatchCommand(TOGGLE_LINK_COMMAND, null);
      return;
    }
    const url = window.prompt('Enter link URL (https://...)');
    if (!url) return;
    const normalized = /^https?:\/\/|^mailto:|^#/i.test(url.trim())
      ? url.trim()
      : `https://${url.trim()}`;
    editor.dispatchCommand(TOGGLE_LINK_COMMAND, normalized);
  };

  const handleCodeLanguageChange = (lang: string) => {
    setCodeLanguage(lang);
    editor.update(() => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection)) return;
      const anchorNode = selection.anchor.getNode();
      const codeNode = $getNearestNodeOfType(anchorNode, CodeNode) ?? anchorNode.getTopLevelElement();
      if (codeNode && $isCodeNode(codeNode)) {
        codeNode.setLanguage(lang);
      }
    });
  };

  const handleCopyCode = async () => {
    let text = '';
    editor.getEditorState().read(() => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection)) return;
      const top = selection.anchor.getNode().getTopLevelElement();
      if (top && $isCodeNode(top)) {
        text = top.getTextContent();
      }
    });
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      onStatus({ text: 'Copied code block to clipboard.', tone: 'info' });
      window.setTimeout(() => onStatus(null), 2200);
    } catch {
      onStatus({ text: 'Could not access clipboard.', tone: 'warning' });
    }
  };

  const handleTableOp = (op: 'addRow' | 'delRow' | 'addCol' | 'delCol' | 'deleteTable') => {
    editor.update(() => {
      if (op === 'addRow') {
        $insertTableRow__EXPERIMENTAL(true);
      } else if (op === 'delRow') {
        $deleteTableRow__EXPERIMENTAL();
      } else if (op === 'addCol') {
        $insertTableColumn__EXPERIMENTAL(true);
      } else if (op === 'delCol') {
        $deleteTableColumn__EXPERIMENTAL();
      } else if (op === 'deleteTable') {
        const selection = $getSelection();
        if ($isRangeSelection(selection)) {
          const table = $findMatchingParent(selection.anchor.getNode(), $isTableNode);
          if (table) table.remove();
        }
      }
    });
  };

  const handleImportMarkdownFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const content = await file.text();
    importMarkdownIntoEditor(editor, content);
    onStatus({ text: `Imported ${file.name}`, tone: 'info' });
    window.setTimeout(() => onStatus(null), 2500);
  };

  const blockLabels: Record<BlockType, string> = {
    paragraph: 'Text',
    h1: 'Heading 1',
    h2: 'Heading 2',
    h3: 'Heading 3',
    quote: 'Quote',
    code: 'Code',
    bullet: 'Bullet List',
    number: 'Numbered',
    check: 'Checklist',
  };

  return (
    <div className="se-toolbar" ref={toolbarRef} role="toolbar" aria-label="Formatting toolbar">
      <div className="se-toolbar-scroll">
        <button
          type="button"
          className="se-tb-btn"
          disabled={disabled || !canUndo}
          onClick={() => editor.dispatchCommand(UNDO_COMMAND, undefined)}
          title="Undo (Cmd/Ctrl+Z)"
        >
          <Undo2 size={16} />
        </button>
        <button
          type="button"
          className="se-tb-btn"
          disabled={disabled || !canRedo}
          onClick={() => editor.dispatchCommand(REDO_COMMAND, undefined)}
          title="Redo (Cmd/Ctrl+Shift+Z)"
        >
          <Redo2 size={16} />
        </button>

        <span className="se-tb-sep" />

        {/* Block type dropdown */}
        <div className="se-dropdown-wrap">
          <button
            type="button"
            className="se-tb-btn se-tb-select"
            disabled={disabled}
            onClick={(e) => openMenuAt(e.currentTarget, 'block')}
          >
            <span>{blockLabels[blockType]}</span>
            <ChevronDown size={14} />
          </button>
          {showBlockMenu && (
            <div className="se-menu" style={menuPos}>
              <button type="button" onClick={() => { formatParagraph(editor); setShowBlockMenu(false); }}>
                <FileText size={15} /> Paragraph
              </button>
              <button type="button" onClick={() => { formatHeading(editor, 'h1'); setShowBlockMenu(false); }}>
                <Heading1 size={15} /> Heading 1
              </button>
              <button type="button" onClick={() => { formatHeading(editor, 'h2'); setShowBlockMenu(false); }}>
                <Heading2 size={15} /> Heading 2
              </button>
              <button type="button" onClick={() => { formatHeading(editor, 'h3'); setShowBlockMenu(false); }}>
                <Heading3 size={15} /> Heading 3
              </button>
              <button type="button" onClick={() => { formatQuote(editor); setShowBlockMenu(false); }}>
                <Quote size={15} /> Quote
              </button>
              <button type="button" onClick={() => { formatCodeBlock(editor, 'typescript'); setShowBlockMenu(false); }}>
                <FileCode2 size={15} /> Code Block
              </button>
            </div>
          )}
        </div>

        <span className="se-tb-sep" />

        {/* Inline text formatting */}
        <button
          type="button"
          className={`se-tb-btn ${isBold ? 'active' : ''}`}
          disabled={disabled}
          onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'bold')}
          title="Bold (Cmd/Ctrl+B)"
        >
          <Bold size={16} />
        </button>
        <button
          type="button"
          className={`se-tb-btn ${isItalic ? 'active' : ''}`}
          disabled={disabled}
          onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'italic')}
          title="Italic (Cmd/Ctrl+I)"
        >
          <Italic size={16} />
        </button>
        <button
          type="button"
          className={`se-tb-btn ${isUnderline ? 'active' : ''}`}
          disabled={disabled}
          onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'underline')}
          title="Underline (Cmd/Ctrl+U)"
        >
          <Underline size={16} />
        </button>
        <button
          type="button"
          className={`se-tb-btn ${isStrike ? 'active' : ''}`}
          disabled={disabled}
          onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'strikethrough')}
          title="Strikethrough"
        >
          <Strikethrough size={16} />
        </button>
        <button
          type="button"
          className={`se-tb-btn ${isCode ? 'active' : ''}`}
          disabled={disabled}
          onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'code')}
          title="Inline Code"
        >
          <Code size={16} />
        </button>
        <button
          type="button"
          className={`se-tb-btn ${isLink ? 'active' : ''}`}
          disabled={disabled}
          onClick={handleToggleLink}
          title="Insert / Remove Link"
        >
          <LinkIcon size={16} />
        </button>

        <span className="se-tb-sep" />

        {/* Lists */}
        <button
          type="button"
          className={`se-tb-btn ${blockType === 'bullet' ? 'active' : ''}`}
          disabled={disabled}
          onClick={() => editor.dispatchCommand(INSERT_UNORDERED_LIST_COMMAND, undefined)}
          title="Bullet List"
        >
          <List size={16} />
        </button>
        <button
          type="button"
          className={`se-tb-btn ${blockType === 'number' ? 'active' : ''}`}
          disabled={disabled}
          onClick={() => editor.dispatchCommand(INSERT_ORDERED_LIST_COMMAND, undefined)}
          title="Numbered List"
        >
          <ListOrdered size={16} />
        </button>
        <button
          type="button"
          className={`se-tb-btn ${blockType === 'check' ? 'active' : ''}`}
          disabled={disabled}
          onClick={() => editor.dispatchCommand(INSERT_CHECK_LIST_COMMAND, undefined)}
          title="Checklist"
        >
          <CheckSquare size={16} />
        </button>

        <span className="se-tb-sep" />

        {/* Insert Super blocks menu */}
        <div className="se-dropdown-wrap">
          <button
            type="button"
            className="se-tb-btn se-tb-select"
            disabled={disabled}
            onClick={(e) => openMenuAt(e.currentTarget, 'insert')}
            title="Insert block"
          >
            <Plus size={15} />
            <span>Insert</span>
          </button>
          {showInsertMenu && (
            <div className="se-menu se-menu-wide" style={menuPos}>
              <button type="button" onClick={() => { insertSimpleTable(editor, 3, 3); setShowInsertMenu(false); }}>
                <TableIcon size={15} /> Table (3×3)
              </button>
              <button type="button" onClick={() => { insertCollapsible(editor); setShowInsertMenu(false); }}>
                <ChevronRightSquare size={15} /> Collapsible Toggle
              </button>
              <button type="button" onClick={() => { insertCallout(editor, 'info'); setShowInsertMenu(false); }}>
                <Info size={15} /> Callout: Info
              </button>
              <button type="button" onClick={() => { insertCallout(editor, 'tip'); setShowInsertMenu(false); }}>
                <Lightbulb size={15} /> Callout: Tip
              </button>
              <button type="button" onClick={() => { insertCallout(editor, 'warning'); setShowInsertMenu(false); }}>
                <AlertTriangle size={15} /> Callout: Warning
              </button>
              <button type="button" onClick={() => { insertCallout(editor, 'danger'); setShowInsertMenu(false); }}>
                <ShieldAlert size={15} /> Callout: Caution
              </button>
              <button type="button" onClick={() => { insertDivider(editor); setShowInsertMenu(false); }}>
                <Minus size={15} /> Horizontal Divider
              </button>
              <button type="button" onClick={() => { onOpenImageDialog(); setShowInsertMenu(false); }}>
                <ImageIcon size={15} /> Image (Upload or URL)
              </button>
              <button type="button" onClick={() => { insertDateText(editor, false); setShowInsertMenu(false); }}>
                <Calendar size={15} /> Today’s Date
              </button>
              <button type="button" onClick={() => { insertDateText(editor, true); setShowInsertMenu(false); }}>
                <Clock size={15} /> Date & Time
              </button>
            </div>
          )}
        </div>

        {/* Context: code block language & copy */}
        {blockType === 'code' && (
          <>
            <span className="se-tb-sep" />
            <select
              className="se-tb-lang-select"
              value={codeLanguage}
              disabled={disabled}
              onChange={(e) => handleCodeLanguageChange(e.target.value)}
              aria-label="Code language"
            >
              {CODE_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="se-tb-btn"
              onClick={() => void handleCopyCode()}
              title="Copy code block"
            >
              <Copy size={15} />
            </button>
          </>
        )}

        {/* Context: table actions */}
        {inTable && !disabled && (
          <>
            <span className="se-tb-sep" />
            <button type="button" className="se-tb-btn" onClick={() => handleTableOp('addRow')} title="Add row below">
              <Rows2 size={15} />
              <Plus size={11} />
            </button>
            <button type="button" className="se-tb-btn" onClick={() => handleTableOp('delRow')} title="Delete row">
              <Rows2 size={15} />
              <Minus size={11} />
            </button>
            <button type="button" className="se-tb-btn" onClick={() => handleTableOp('addCol')} title="Add column right">
              <Columns2 size={15} />
              <Plus size={11} />
            </button>
            <button type="button" className="se-tb-btn" onClick={() => handleTableOp('delCol')} title="Delete column">
              <Columns2 size={15} />
              <Minus size={11} />
            </button>
            <button type="button" className="se-tb-btn se-tb-danger" onClick={() => handleTableOp('deleteTable')} title="Delete table">
              <Trash2 size={15} />
            </button>
          </>
        )}

        <div className="se-toolbar-spacer" />

        <button
          type="button"
          className="se-tb-btn"
          onClick={onToggleFind}
          title="Find & Replace (Cmd/Ctrl+F)"
        >
          <Search size={16} />
        </button>

        {/* Export / Import menu */}
        <div className="se-dropdown-wrap">
          <button
            type="button"
            className="se-tb-btn"
            onClick={(e) => openMenuAt(e.currentTarget, 'more', true)}
            title="Import / Export"
          >
            <Download size={16} />
          </button>
          {showMoreMenu && (
            <div className="se-menu se-menu-right" style={menuPos}>
              <button
                type="button"
                onClick={() => {
                  const md = exportNoteAsMarkdown(editor);
                  downloadFile('note.md', md, 'text/markdown;charset=utf-8');
                  setShowMoreMenu(false);
                }}
              >
                <Download size={15} /> Export Markdown (.md)
              </button>
              <button
                type="button"
                onClick={() => {
                  const html = exportNoteAsHtml(editor);
                  downloadFile('note.html', html, 'text/html;charset=utf-8');
                  setShowMoreMenu(false);
                }}
              >
                <Download size={15} /> Export HTML (.html)
              </button>
              <button
                type="button"
                onClick={() => {
                  window.print();
                  setShowMoreMenu(false);
                }}
              >
                <Printer size={15} /> Print / Save as PDF
              </button>
              {!disabled && (
                <button
                  type="button"
                  onClick={() => {
                    importInputRef.current?.click();
                    setShowMoreMenu(false);
                  }}
                >
                  <Upload size={15} /> Import Markdown (.md)
                </button>
              )}
            </div>
          )}
        </div>

        <input
          ref={importInputRef}
          type="file"
          accept=".md,.markdown,.txt,text/markdown,text/plain"
          style={{ display: 'none' }}
          onChange={(e) => void handleImportMarkdownFile(e)}
        />
      </div>
    </div>
  );
}
