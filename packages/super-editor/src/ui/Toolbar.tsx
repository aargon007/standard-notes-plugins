import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $isCodeNode, CodeNode } from '@lexical/code';
import { $isLinkNode } from '@lexical/link';
import {
  INSERT_CHECK_LIST_COMMAND,
  INSERT_ORDERED_LIST_COMMAND,
  INSERT_UNORDERED_LIST_COMMAND,
  $isListNode,
  ListNode,
} from '@lexical/list';
import { $isHeadingNode } from '@lexical/rich-text';
import { $patchStyleText } from '@lexical/selection';
import { $findMatchingParent, $getNearestNodeOfType, mergeRegister } from '@lexical/utils';
import {
  $getSelection,
  $isRangeSelection,
  CAN_REDO_COMMAND,
  CAN_UNDO_COMMAND,
  COMMAND_PRIORITY_CRITICAL,
  FORMAT_ELEMENT_COMMAND,
  FORMAT_TEXT_COMMAND,
  INDENT_CONTENT_COMMAND,
  OUTDENT_CONTENT_COMMAND,
  REDO_COMMAND,
  SELECTION_CHANGE_COMMAND,
  UNDO_COMMAND,
  type ElementFormatType,
} from 'lexical';
import {
  AlertTriangle,
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Baseline,
  Bold,
  Calendar,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRightSquare,
  Clock,
  Code,
  Copy,
  Download,
  FileCode2,
  Heading1,
  Heading2,
  Heading3,
  Image as ImageIcon,
  IndentDecrease,
  IndentIncrease,
  Info,
  Italic,
  Lightbulb,
  Link as LinkIcon,
  List,
  ListOrdered,
  Minus,
  Moon,
  PanelLeft,
  Plus,
  Printer,
  Quote,
  Redo2,
  Search,
  ShieldAlert,
  Strikethrough,
  Sun,
  Table as TableIcon,
  Type,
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
import type { LinkDialogTarget } from './LinkDialog.tsx';

type BlockType = 'paragraph' | 'h1' | 'h2' | 'h3' | 'quote' | 'code' | 'bullet' | 'number' | 'check';

const TEXT_COLORS = [
  { label: 'Default', value: '' },
  { label: 'Muted', value: '#9e99b0' },
  { label: 'Purple', value: '#a483ff' },
  { label: 'Blue', value: '#60a5fa' },
  { label: 'Green', value: '#4ade80' },
  { label: 'Amber', value: '#fbbf24' },
  { label: 'Orange', value: '#fb923c' },
  { label: 'Red', value: '#f87171' },
];

const HIGHLIGHT_COLORS = [
  { label: 'None', value: '' },
  { label: 'Purple', value: 'rgba(139, 102, 255, 0.28)' },
  { label: 'Blue', value: 'rgba(96, 165, 250, 0.24)' },
  { label: 'Green', value: 'rgba(74, 222, 128, 0.22)' },
  { label: 'Yellow', value: 'rgba(250, 204, 21, 0.26)' },
  { label: 'Orange', value: 'rgba(251, 146, 60, 0.26)' },
  { label: 'Red', value: 'rgba(248, 113, 113, 0.24)' },
];

type MenuKey = 'block' | 'color' | 'align' | 'insert' | 'lang' | 'more' | null;

export function Toolbar({
  disabled,
  theme,
  outlineOpen,
  onToggleOutline,
  onToggleTheme,
  onOpenImageDialog,
  onOpenLinkDialog,
  onToggleFind,
  onStatus,
}: {
  disabled: boolean;
  theme: 'light' | 'dark';
  outlineOpen: boolean;
  onToggleOutline: () => void;
  onToggleTheme: () => void;
  onOpenImageDialog: () => void;
  onOpenLinkDialog: (target: LinkDialogTarget | null) => void;
  onToggleFind: () => void;
  onStatus: (msg: { text: string; tone: 'info' | 'warning' | 'error' } | null) => void;
}) {
  const [editor] = useLexicalComposerContext();
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [blockType, setBlockType] = useState<BlockType>('paragraph');
  const [codeLanguage, setCodeLanguage] = useState<string>('typescript');
  const [elementFormat, setElementFormat] = useState<ElementFormatType>('left');
  const [isBold, setIsBold] = useState(false);
  const [isItalic, setIsItalic] = useState(false);
  const [isUnderline, setIsUnderline] = useState(false);
  const [isStrike, setIsStrike] = useState(false);
  const [isCode, setIsCode] = useState(false);
  const [isLink, setIsLink] = useState(false);
  const [openMenu, setOpenMenu] = useState<MenuKey>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; left?: number; right?: number }>({ top: 0 });
  const [gridHover, setGridHover] = useState<{ rows: number; cols: number }>({ rows: 3, cols: 3 });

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

    if ('getFormatType' in element && typeof element.getFormatType === 'function') {
      const fmt = element.getFormatType() as ElementFormatType;
      setElementFormat(fmt || 'left');
    }

    if ($isListNode(element)) {
      const parentList = $getNearestNodeOfType<ListNode>(anchorNode, ListNode);
      const listType = parentList ? parentList.getListType() : element.getListType();
      setBlockType(
        listType === 'bullet' || listType === 'number' || listType === 'check' ? listType : 'bullet',
      );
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

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  const toggleMenu = (el: HTMLButtonElement, key: Exclude<MenuKey, null>, alignRight = false) => {
    if (openMenu === key) {
      setOpenMenu(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    setMenuPos(
      alignRight
        ? { top: rect.bottom + 6, right: Math.max(8, window.innerWidth - rect.right) }
        : { top: rect.bottom + 6, left: Math.max(8, Math.min(rect.left, window.innerWidth - 250)) },
    );
    setOpenMenu(key);
  };

  const handleToggleLink = useCallback(() => {
    if (disabled) return;
    let target: LinkDialogTarget | null = null;
    editor.getEditorState().read(() => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection)) return;
      const anchorNode = selection.anchor.getNode();
      const parent = anchorNode.getParent();
      const existing = $isLinkNode(anchorNode)
        ? anchorNode
        : $isLinkNode(parent)
          ? parent
          : null;
      if (existing) {
        target = {
          nodeKey: existing.getKey(),
          initialUrl: existing.getURL(),
          initialText: existing.getTextContent(),
        };
      } else {
        target = {
          nodeKey: null,
          initialUrl: '',
          initialText: selection.isCollapsed() ? '' : selection.getTextContent(),
        };
      }
    });
    onOpenLinkDialog(target);
  }, [disabled, editor, onOpenLinkDialog]);

  // Cmd/Ctrl+K shortcut opens Link dialog (just like Notion)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        handleToggleLink();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleToggleLink]);

  const applyTextStyle = (styles: Record<string, string>) => {
    editor.update(() => {
      const selection = $getSelection();
      if ($isRangeSelection(selection)) {
        $patchStyleText(selection, styles);
      }
    });
    setOpenMenu(null);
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
    paragraph: 'Normal',
    h1: 'Heading 1',
    h2: 'Heading 2',
    h3: 'Heading 3',
    quote: 'Quote',
    code: 'Code',
    bullet: 'Bulleted List',
    number: 'Numbered List',
    check: 'Checklist',
  };

  const AlignIcon =
    elementFormat === 'center'
      ? AlignCenter
      : elementFormat === 'right'
        ? AlignRight
        : elementFormat === 'justify'
          ? AlignJustify
          : AlignLeft;

  return (
    <div className="se-toolbar" ref={toolbarRef} role="toolbar" aria-label="Formatting toolbar">
      <div className="se-toolbar-scroll">
        <button
          type="button"
          className={`se-tb-btn ${outlineOpen ? 'active' : ''}`}
          onClick={onToggleOutline}
          title="Toggle Outline / Table of Contents"
        >
          <PanelLeft size={16} />
        </button>

        <button
          type="button"
          className="se-tb-btn"
          onClick={onToggleFind}
          title="Find & Replace (Cmd/Ctrl+F)"
        >
          <Search size={15} />
        </button>

        <span className="se-tb-sep" />

        <button
          type="button"
          className="se-tb-btn"
          disabled={disabled || !canUndo}
          onClick={() => editor.dispatchCommand(UNDO_COMMAND, undefined)}
          title="Undo (Cmd/Ctrl+Z)"
        >
          <Undo2 size={15} />
        </button>
        <button
          type="button"
          className="se-tb-btn"
          disabled={disabled || !canRedo}
          onClick={() => editor.dispatchCommand(REDO_COMMAND, undefined)}
          title="Redo (Cmd/Ctrl+Shift+Z)"
        >
          <Redo2 size={15} />
        </button>

        <span className="se-tb-sep" />

        {/* Block type dropdown (inspired by SN Super Editor) */}
        <div className="se-dropdown-wrap">
          <button
            type="button"
            className="se-tb-btn se-tb-select"
            disabled={disabled}
            onClick={(e) => toggleMenu(e.currentTarget, 'block')}
          >
            <span>{blockLabels[blockType]}</span>
            <ChevronDown size={13} />
          </button>
          {openMenu === 'block' && (
            <div className="se-menu se-menu-block" style={menuPos}>
              {(
                [
                  { id: 'paragraph', label: 'Normal', icon: <Type size={15} />, run: () => formatParagraph(editor) },
                  { id: 'h1', label: 'Heading 1', icon: <Heading1 size={15} />, run: () => formatHeading(editor, 'h1') },
                  { id: 'h2', label: 'Heading 2', icon: <Heading2 size={15} />, run: () => formatHeading(editor, 'h2') },
                  { id: 'h3', label: 'Heading 3', icon: <Heading3 size={15} />, run: () => formatHeading(editor, 'h3') },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={blockType === item.id ? 'se-menu-active' : ''}
                  onClick={() => {
                    item.run();
                    setOpenMenu(null);
                  }}
                >
                  <span className="se-menu-item-left">
                    {item.icon} {item.label}
                  </span>
                  {blockType === item.id && <Check size={14} />}
                </button>
              ))}

              <div className="se-menu-divider" />

              {(
                [
                  {
                    id: 'bullet',
                    label: 'Bulleted List',
                    icon: <List size={15} />,
                    run: () => editor.dispatchCommand(INSERT_UNORDERED_LIST_COMMAND, undefined),
                  },
                  {
                    id: 'number',
                    label: 'Numbered List',
                    icon: <ListOrdered size={15} />,
                    run: () => editor.dispatchCommand(INSERT_ORDERED_LIST_COMMAND, undefined),
                  },
                  {
                    id: 'check',
                    label: 'Checklist',
                    icon: <CheckSquare size={15} />,
                    run: () => editor.dispatchCommand(INSERT_CHECK_LIST_COMMAND, undefined),
                  },
                  { id: 'quote', label: 'Quote', icon: <Quote size={15} />, run: () => formatQuote(editor) },
                  { id: 'code', label: 'Code Block', icon: <FileCode2 size={15} />, run: () => formatCodeBlock(editor, 'typescript') },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={blockType === item.id ? 'se-menu-active' : ''}
                  onClick={() => {
                    item.run();
                    setOpenMenu(null);
                  }}
                >
                  <span className="se-menu-item-left">
                    {item.icon} {item.label}
                  </span>
                  {blockType === item.id && <Check size={14} />}
                </button>
              ))}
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
          <Bold size={15} />
        </button>
        <button
          type="button"
          className={`se-tb-btn ${isItalic ? 'active' : ''}`}
          disabled={disabled}
          onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'italic')}
          title="Italic (Cmd/Ctrl+I)"
        >
          <Italic size={15} />
        </button>
        <button
          type="button"
          className={`se-tb-btn ${isUnderline ? 'active' : ''}`}
          disabled={disabled}
          onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'underline')}
          title="Underline (Cmd/Ctrl+U)"
        >
          <Underline size={15} />
        </button>
        <button
          type="button"
          className={`se-tb-btn ${isStrike ? 'active' : ''}`}
          disabled={disabled}
          onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'strikethrough')}
          title="Strikethrough"
        >
          <Strikethrough size={15} />
        </button>
        <button
          type="button"
          className={`se-tb-btn ${isCode ? 'active' : ''}`}
          disabled={disabled}
          onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'code')}
          title="Inline Code"
        >
          <Code size={15} />
        </button>
        <button
          type="button"
          className={`se-tb-btn ${isLink ? 'active' : ''}`}
          disabled={disabled}
          onClick={handleToggleLink}
          title="Insert / Edit Link (Cmd/Ctrl+K)"
        >
          <LinkIcon size={15} />
        </button>

        {/* Text & Highlight Color Picker */}
        <div className="se-dropdown-wrap">
          <button
            type="button"
            className="se-tb-btn se-tb-select"
            disabled={disabled}
            onClick={(e) => toggleMenu(e.currentTarget, 'color')}
            title="Text & highlight color"
          >
            <Baseline size={15} />
            <ChevronDown size={12} />
          </button>
          {openMenu === 'color' && (
            <div className="se-menu se-menu-colors" style={menuPos}>
              <div className="se-menu-section-label">Text color</div>
              <div className="se-color-row">
                {TEXT_COLORS.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    className="se-swatch-btn"
                    title={c.label}
                    onClick={() => applyTextStyle({ color: c.value })}
                  >
                    <span
                      className="se-swatch-letter"
                      style={{ color: c.value || 'var(--sn-stylekit-foreground-color)' }}
                    >
                      A
                    </span>
                  </button>
                ))}
              </div>
              <div className="se-menu-section-label">Highlight</div>
              <div className="se-color-row">
                {HIGHLIGHT_COLORS.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    className="se-swatch-btn"
                    title={c.label}
                    onClick={() => applyTextStyle({ 'background-color': c.value })}
                  >
                    <span
                      className={`se-swatch ${!c.value ? 'se-swatch-none' : ''}`}
                      style={{ backgroundColor: c.value || 'transparent' }}
                    />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <span className="se-tb-sep" />

        {/* Alignment dropdown */}
        <div className="se-dropdown-wrap">
          <button
            type="button"
            className="se-tb-btn se-tb-select"
            disabled={disabled}
            onClick={(e) => toggleMenu(e.currentTarget, 'align')}
            title="Alignment"
          >
            <AlignIcon size={15} />
            <ChevronDown size={12} />
          </button>
          {openMenu === 'align' && (
            <div className="se-menu se-menu-checkable" style={menuPos}>
              {(
                [
                  { id: 'left', label: 'Left Align', icon: <AlignLeft size={15} /> },
                  { id: 'center', label: 'Center Align', icon: <AlignCenter size={15} /> },
                  { id: 'right', label: 'Right Align', icon: <AlignRight size={15} /> },
                  { id: 'justify', label: 'Justify', icon: <AlignJustify size={15} /> },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={elementFormat === item.id ? 'se-menu-active' : ''}
                  onClick={() => {
                    editor.dispatchCommand(FORMAT_ELEMENT_COMMAND, item.id);
                    setOpenMenu(null);
                  }}
                >
                  <span className="se-menu-item-left">
                    {item.icon} {item.label}
                  </span>
                  {elementFormat === item.id && <Check size={14} />}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Indent / Outdent */}
        <button
          type="button"
          className="se-tb-btn"
          disabled={disabled}
          onClick={() => editor.dispatchCommand(OUTDENT_CONTENT_COMMAND, undefined)}
          title="Outdent"
        >
          <IndentDecrease size={15} />
        </button>
        <button
          type="button"
          className="se-tb-btn"
          disabled={disabled}
          onClick={() => editor.dispatchCommand(INDENT_CONTENT_COMMAND, undefined)}
          title="Indent"
        >
          <IndentIncrease size={15} />
        </button>

        <span className="se-tb-sep" />

        {/* Insert menu with visual Notion-style table size picker */}
        <div className="se-dropdown-wrap">
          <button
            type="button"
            className="se-tb-btn se-tb-select"
            disabled={disabled}
            onClick={(e) => toggleMenu(e.currentTarget, 'insert')}
            title="Insert block"
          >
            <Plus size={15} />
            <ChevronDown size={12} />
          </button>
          {openMenu === 'insert' && (
            <div className="se-menu se-menu-wide" style={menuPos}>
              <div className="se-menu-section-label">
                <TableIcon size={12} /> Table ({gridHover.rows}×{gridHover.cols})
              </div>
              <div className="se-table-grid-picker" onMouseLeave={() => setGridHover({ rows: 3, cols: 3 })}>
                {Array.from({ length: 6 }, (_, r) => (
                  <div className="se-table-grid-row" key={r}>
                    {Array.from({ length: 6 }, (_, c) => {
                      const activeCell = r < gridHover.rows && c < gridHover.cols;
                      return (
                        <button
                          key={c}
                          type="button"
                          className={`se-table-grid-cell ${activeCell ? 'active' : ''}`}
                          onMouseEnter={() => setGridHover({ rows: r + 1, cols: c + 1 })}
                          onClick={() => {
                            insertSimpleTable(editor, r + 1, c + 1);
                            setOpenMenu(null);
                          }}
                          aria-label={`Insert ${r + 1} by ${c + 1} table`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>

              <div className="se-menu-divider" />

              <button type="button" onClick={() => { insertCollapsible(editor); setOpenMenu(null); }}>
                <ChevronRightSquare size={15} /> Collapsible Toggle
              </button>
              <button type="button" onClick={() => { insertCallout(editor, 'info'); setOpenMenu(null); }}>
                <Info size={15} /> Callout: Info
              </button>
              <button type="button" onClick={() => { insertCallout(editor, 'tip'); setOpenMenu(null); }}>
                <Lightbulb size={15} /> Callout: Tip
              </button>
              <button type="button" onClick={() => { insertCallout(editor, 'warning'); setOpenMenu(null); }}>
                <AlertTriangle size={15} /> Callout: Warning
              </button>
              <button type="button" onClick={() => { insertCallout(editor, 'danger'); setOpenMenu(null); }}>
                <ShieldAlert size={15} /> Callout: Caution
              </button>
              <button type="button" onClick={() => { insertDivider(editor); setOpenMenu(null); }}>
                <Minus size={15} /> Horizontal Divider
              </button>
              <button type="button" onClick={() => { onOpenImageDialog(); setOpenMenu(null); }}>
                <ImageIcon size={15} /> Image (Upload or URL)
              </button>
              <button type="button" onClick={() => { insertDateText(editor, false); setOpenMenu(null); }}>
                <Calendar size={15} /> Today’s Date
              </button>
              <button type="button" onClick={() => { insertDateText(editor, true); setOpenMenu(null); }}>
                <Clock size={15} /> Date & Time
              </button>
            </div>
          )}
        </div>

        {/* Context: code block language & copy (custom menu, single caret everywhere) */}
        {blockType === 'code' && (
          <>
            <span className="se-tb-sep" />
            <div className="se-dropdown-wrap">
              <button
                type="button"
                className="se-tb-btn se-tb-select"
                disabled={disabled}
                onClick={(e) => toggleMenu(e.currentTarget, 'lang')}
                aria-label="Code language"
              >
                <span>{codeLanguage}</span>
                <ChevronDown size={12} />
              </button>
              {openMenu === 'lang' && (
                <div className="se-menu se-menu-lang" style={menuPos}>
                  {CODE_LANGUAGES.map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      className={codeLanguage === lang ? 'se-menu-active' : ''}
                      onClick={() => {
                        handleCodeLanguageChange(lang);
                        setOpenMenu(null);
                      }}
                    >
                      <span>{lang}</span>
                      {codeLanguage === lang && <Check size={14} />}
                    </button>
                  ))}
                </div>
              )}
            </div>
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

        <div className="se-toolbar-spacer" />

        <button
          type="button"
          className="se-tb-btn"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        >
          {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
        </button>

        {/* Export / Import menu */}
        <div className="se-dropdown-wrap">
          <button
            type="button"
            className="se-tb-btn"
            onClick={(e) => toggleMenu(e.currentTarget, 'more', true)}
            title="Import / Export"
          >
            <Download size={15} />
          </button>
          {openMenu === 'more' && (
            <div className="se-menu se-menu-right" style={menuPos}>
              <button
                type="button"
                onClick={() => {
                  const md = exportNoteAsMarkdown(editor);
                  downloadFile('note.md', md, 'text/markdown;charset=utf-8');
                  setOpenMenu(null);
                }}
              >
                <Download size={15} /> Export Markdown (.md)
              </button>
              <button
                type="button"
                onClick={() => {
                  const html = exportNoteAsHtml(editor);
                  downloadFile('note.html', html, 'text/html;charset=utf-8');
                  setOpenMenu(null);
                }}
              >
                <Download size={15} /> Export HTML (.html)
              </button>
              <button
                type="button"
                onClick={() => {
                  window.print();
                  setOpenMenu(null);
                }}
              >
                <Printer size={15} /> Print / Save as PDF
              </button>
              {!disabled && (
                <button
                  type="button"
                  onClick={() => {
                    importInputRef.current?.click();
                    setOpenMenu(null);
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
