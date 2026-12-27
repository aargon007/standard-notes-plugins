import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  INSERT_CHECK_LIST_COMMAND,
  INSERT_ORDERED_LIST_COMMAND,
  INSERT_UNORDERED_LIST_COMMAND,
} from '@lexical/list';
import {
  $getSelection,
  $isRangeSelection,
  COMMAND_PRIORITY_LOW,
  KEY_ARROW_DOWN_COMMAND,
  KEY_ARROW_UP_COMMAND,
  KEY_ENTER_COMMAND,
  KEY_ESCAPE_COMMAND,
  KEY_TAB_COMMAND,
} from 'lexical';
import {
  AlertTriangle,
  Calendar,
  CheckSquare,
  ChevronRightSquare,
  Clock,
  FileCode2,
  Heading1,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Info,
  Lightbulb,
  Link as LinkIcon,
  List,
  ListOrdered,
  Minus,
  Quote,
  ShieldAlert,
  Table as TableIcon,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  formatCodeBlock,
  formatHeading,
  formatQuote,
  insertCallout,
  insertCollapsible,
  insertDateText,
  insertDivider,
  insertSimpleTable,
} from '../editor/editorCommands.ts';

interface SlashItem {
  id: string;
  label: string;
  description: string;
  keywords: string[];
  icon: ReactNode;
  run: () => void;
}

export function SlashCommandMenu({
  onOpenImageDialog,
  onOpenLinkDialog,
}: {
  onOpenImageDialog: () => void;
  onOpenLinkDialog: () => void;
}) {
  const [editor] = useLexicalComposerContext();
  const [query, setQuery] = useState<string | null>(null);
  const [position, setPosition] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [activeIndex, setActiveIndex] = useState(0);

  const items = useMemo<SlashItem[]>(
    () => [
      {
        id: 'h1',
        label: 'Heading 1',
        description: 'Large section title',
        keywords: ['title', 'heading', 'h1'],
        icon: <Heading1 size={16} />,
        run: () => formatHeading(editor, 'h1'),
      },
      {
        id: 'h2',
        label: 'Heading 2',
        description: 'Medium section heading',
        keywords: ['heading', 'h2', 'subtitle'],
        icon: <Heading2 size={16} />,
        run: () => formatHeading(editor, 'h2'),
      },
      {
        id: 'h3',
        label: 'Heading 3',
        description: 'Small heading',
        keywords: ['heading', 'h3'],
        icon: <Heading3 size={16} />,
        run: () => formatHeading(editor, 'h3'),
      },
      {
        id: 'check',
        label: 'Checklist',
        description: 'Interactive task list',
        keywords: ['todo', 'task', 'checkbox', 'check'],
        icon: <CheckSquare size={16} />,
        run: () => editor.dispatchCommand(INSERT_CHECK_LIST_COMMAND, undefined),
      },
      {
        id: 'bullet',
        label: 'Bullet List',
        description: 'Simple unordered list',
        keywords: ['list', 'ul', 'bullet'],
        icon: <List size={16} />,
        run: () => editor.dispatchCommand(INSERT_UNORDERED_LIST_COMMAND, undefined),
      },
      {
        id: 'number',
        label: 'Numbered List',
        description: 'Ordered list',
        keywords: ['list', 'ol', 'number'],
        icon: <ListOrdered size={16} />,
        run: () => editor.dispatchCommand(INSERT_ORDERED_LIST_COMMAND, undefined),
      },
      {
        id: 'toggle',
        label: 'Collapsible Toggle',
        description: 'Expandable nested section',
        keywords: ['toggle', 'collapse', 'accordion', 'details'],
        icon: <ChevronRightSquare size={16} />,
        run: () => insertCollapsible(editor),
      },
      {
        id: 'table',
        label: 'Table',
        description: 'Insert a 3×3 table',
        keywords: ['grid', 'rows', 'columns', 'table'],
        icon: <TableIcon size={16} />,
        run: () => insertSimpleTable(editor, 3, 3),
      },
      {
        id: 'code',
        label: 'Code Block',
        description: 'Syntax-highlighted snippet',
        keywords: ['code', 'snippet', 'pre'],
        icon: <FileCode2 size={16} />,
        run: () => formatCodeBlock(editor, 'typescript'),
      },
      {
        id: 'quote',
        label: 'Quote',
        description: 'Highlighted blockquote',
        keywords: ['blockquote', 'cite', 'quote'],
        icon: <Quote size={16} />,
        run: () => formatQuote(editor),
      },
      {
        id: 'callout-info',
        label: 'Callout: Info',
        description: 'Blue info note box',
        keywords: ['callout', 'info', 'note'],
        icon: <Info size={16} />,
        run: () => insertCallout(editor, 'info'),
      },
      {
        id: 'callout-tip',
        label: 'Callout: Tip',
        description: 'Green tip box',
        keywords: ['callout', 'tip', 'idea'],
        icon: <Lightbulb size={16} />,
        run: () => insertCallout(editor, 'tip'),
      },
      {
        id: 'callout-warning',
        label: 'Callout: Warning',
        description: 'Amber warning box',
        keywords: ['callout', 'warn', 'warning'],
        icon: <AlertTriangle size={16} />,
        run: () => insertCallout(editor, 'warning'),
      },
      {
        id: 'callout-danger',
        label: 'Callout: Caution',
        description: 'Red caution box',
        keywords: ['callout', 'danger', 'caution', 'alert'],
        icon: <ShieldAlert size={16} />,
        run: () => insertCallout(editor, 'danger'),
      },
      {
        id: 'divider',
        label: 'Divider',
        description: 'Horizontal separator line',
        keywords: ['hr', 'line', 'separator', 'divider'],
        icon: <Minus size={16} />,
        run: () => insertDivider(editor),
      },
      {
        id: 'link',
        label: 'Link',
        description: 'Insert a hyperlink (Cmd/Ctrl+K)',
        keywords: ['url', 'href', 'link', 'web'],
        icon: <LinkIcon size={16} />,
        run: () => onOpenLinkDialog(),
      },
      {
        id: 'image',
        label: 'Image',
        description: 'Upload (compressed) or URL',
        keywords: ['img', 'photo', 'picture', 'image', 'upload'],
        icon: <ImageIcon size={16} />,
        run: () => onOpenImageDialog(),
      },
      {
        id: 'date',
        label: 'Today’s Date',
        description: 'Insert formatted date',
        keywords: ['date', 'today'],
        icon: <Calendar size={16} />,
        run: () => insertDateText(editor, false),
      },
      {
        id: 'now',
        label: 'Date & Time',
        description: 'Insert timestamp',
        keywords: ['time', 'now', 'timestamp'],
        icon: <Clock size={16} />,
        run: () => insertDateText(editor, true),
      },
    ],
    [editor, onOpenImageDialog, onOpenLinkDialog],
  );

  const filtered = useMemo(() => {
    if (query === null) return [];
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.keywords.some((kw) => kw.includes(q)),
    );
  }, [items, query]);

  const executeItem = useCallback(
    (item: SlashItem) => {
      editor.update(() => {
        const selection = $getSelection();
        if (!$isRangeSelection(selection) || !selection.isCollapsed()) return;
        const anchorNode = selection.anchor.getNode();
        const text = anchorNode.getTextContent();
        const offset = selection.anchor.offset;
        const before = text.slice(0, offset);
        const match = /(^|\s)\/([a-zA-Z0-9-]*)$/.exec(before);
        if (match) {
          const slashStart = offset - match[2].length - 1;
          if ('spliceText' in anchorNode && typeof anchorNode.spliceText === 'function') {
            anchorNode.spliceText(slashStart, offset - slashStart, '', true);
          }
        }
      });
      setQuery(null);
      item.run();
    },
    [editor],
  );

  useEffect(() => {
    return editor.registerUpdateListener(({ editorState }) => {
      if (!editor.isEditable()) {
        setQuery(null);
        return;
      }
      editorState.read(() => {
        const selection = $getSelection();
        if (!$isRangeSelection(selection) || !selection.isCollapsed()) {
          setQuery(null);
          return;
        }
        const anchorNode = selection.anchor.getNode();
        if (anchorNode.getType() !== 'text') {
          setQuery(null);
          return;
        }
        const textBefore = anchorNode.getTextContent().slice(0, selection.anchor.offset);
        const match = /(?:^|\s)\/([a-zA-Z0-9-]*)$/.exec(textBefore);
        if (!match) {
          setQuery(null);
          return;
        }

        const nativeSel = window.getSelection();
        if (!nativeSel || nativeSel.rangeCount === 0) return;
        const rect = nativeSel.getRangeAt(0).getBoundingClientRect();
        const top = Math.min(rect.bottom + 8, window.innerHeight - 280);
        const left = Math.max(12, Math.min(rect.left, window.innerWidth - 290));
        setPosition({ top, left });
        setQuery(match[1]);
        setActiveIndex(0);
      });
    });
  }, [editor]);

  useEffect(() => {
    if (query === null || filtered.length === 0) return;

    const onDown = editor.registerCommand(
      KEY_ARROW_DOWN_COMMAND,
      (event) => {
        event.preventDefault();
        setActiveIndex((prev) => (prev + 1) % filtered.length);
        return true;
      },
      COMMAND_PRIORITY_LOW,
    );
    const onUp = editor.registerCommand(
      KEY_ARROW_UP_COMMAND,
      (event) => {
        event.preventDefault();
        setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
        return true;
      },
      COMMAND_PRIORITY_LOW,
    );
    const onEnter = editor.registerCommand(
      KEY_ENTER_COMMAND,
      (event) => {
        event?.preventDefault();
        executeItem(filtered[activeIndex]);
        return true;
      },
      COMMAND_PRIORITY_LOW,
    );
    const onTab = editor.registerCommand(
      KEY_TAB_COMMAND,
      (event) => {
        event.preventDefault();
        executeItem(filtered[activeIndex]);
        return true;
      },
      COMMAND_PRIORITY_LOW,
    );
    const onEscape = editor.registerCommand(
      KEY_ESCAPE_COMMAND,
      () => {
        setQuery(null);
        return true;
      },
      COMMAND_PRIORITY_LOW,
    );

    return () => {
      onDown();
      onUp();
      onEnter();
      onTab();
      onEscape();
    };
  }, [activeIndex, editor, executeItem, filtered, query]);

  if (query === null || filtered.length === 0) return null;

  return (
    <div
      className="se-slash-menu"
      style={{ top: `${position.top}px`, left: `${position.left}px` }}
      role="listbox"
      aria-label="Insert block commands"
    >
      {filtered.map((item, idx) => (
        <button
          key={item.id}
          type="button"
          className={`se-slash-item ${idx === activeIndex ? 'active' : ''}`}
          onMouseEnter={() => setActiveIndex(idx)}
          onMouseDown={(e) => {
            e.preventDefault();
            executeItem(item);
          }}
        >
          <span className="se-slash-icon">{item.icon}</span>
          <span className="se-slash-meta">
            <span className="se-slash-label">{item.label}</span>
            <span className="se-slash-desc">{item.description}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
