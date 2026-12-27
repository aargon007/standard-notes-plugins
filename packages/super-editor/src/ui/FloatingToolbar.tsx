import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $isLinkNode } from '@lexical/link';
import { $getSelection, $isRangeSelection, FORMAT_TEXT_COMMAND } from 'lexical';
import { Bold, Code, Italic, Link as LinkIcon, Strikethrough, Underline } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { LinkDialogTarget } from './LinkDialog.tsx';

export function FloatingToolbar({
  onOpenLinkDialog,
}: {
  onOpenLinkDialog: (target: LinkDialogTarget | null) => void;
}) {
  const [editor] = useLexicalComposerContext();
  const [visible, setVisible] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const [formats, setFormats] = useState({
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    code: false,
    link: false,
  });

  useEffect(() => {
    const update = () => {
      if (!editor.isEditable()) {
        setVisible(false);
        return;
      }
      const selection = $getSelection();
      if (!$isRangeSelection(selection) || selection.isCollapsed()) {
        setVisible(false);
        return;
      }
      const text = selection.getTextContent();
      if (!text.trim()) {
        setVisible(false);
        return;
      }

      const nativeSel = window.getSelection();
      if (!nativeSel || nativeSel.rangeCount === 0) {
        setVisible(false);
        return;
      }
      const rect = nativeSel.getRangeAt(0).getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        setVisible(false);
        return;
      }

      const anchor = selection.anchor.getNode();
      const parent = anchor.getParent();
      setFormats({
        bold: selection.hasFormat('bold'),
        italic: selection.hasFormat('italic'),
        underline: selection.hasFormat('underline'),
        strike: selection.hasFormat('strikethrough'),
        code: selection.hasFormat('code'),
        link: $isLinkNode(parent) || $isLinkNode(anchor),
      });

      const left = Math.max(12, Math.min(rect.left + rect.width / 2, window.innerWidth - 130));
      const top = Math.max(8, rect.top - 46);
      setCoords({ top, left });
      setVisible(true);
    };

    return editor.registerUpdateListener(({ editorState }) => {
      editorState.read(update);
    });
  }, [editor]);

  if (!visible) return null;

  const toggleLink = () => {
    let target: LinkDialogTarget | null = null;
    editor.getEditorState().read(() => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection)) return;
      const anchor = selection.anchor.getNode();
      const parent = anchor.getParent();
      const existing = $isLinkNode(anchor) ? anchor : $isLinkNode(parent) ? parent : null;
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
          initialText: selection.getTextContent(),
        };
      }
    });
    onOpenLinkDialog(target);
  };

  return (
    <div
      className="se-floating-bar"
      style={{ top: `${coords.top}px`, left: `${coords.left}px` }}
      onMouseDown={(e) => e.preventDefault()}
    >
      <button
        type="button"
        className={formats.bold ? 'active' : ''}
        onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'bold')}
        title="Bold"
      >
        <Bold size={14} />
      </button>
      <button
        type="button"
        className={formats.italic ? 'active' : ''}
        onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'italic')}
        title="Italic"
      >
        <Italic size={14} />
      </button>
      <button
        type="button"
        className={formats.underline ? 'active' : ''}
        onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'underline')}
        title="Underline"
      >
        <Underline size={14} />
      </button>
      <button
        type="button"
        className={formats.strike ? 'active' : ''}
        onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'strikethrough')}
        title="Strikethrough"
      >
        <Strikethrough size={14} />
      </button>
      <button
        type="button"
        className={formats.code ? 'active' : ''}
        onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'code')}
        title="Inline code"
      >
        <Code size={14} />
      </button>
      <button
        type="button"
        className={formats.link ? 'active' : ''}
        onClick={toggleLink}
        title="Link"
      >
        <LinkIcon size={14} />
      </button>
    </div>
  );
}
