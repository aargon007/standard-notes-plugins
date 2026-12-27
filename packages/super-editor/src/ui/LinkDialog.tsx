import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $isLinkNode, TOGGLE_LINK_COMMAND } from '@lexical/link';
import {
  $createTextNode,
  $getNodeByKey,
  $getSelection,
  $isRangeSelection,
  type NodeKey,
} from 'lexical';
import { Link as LinkIcon, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { normalizePromptLinkUrl } from '../editor/sanitize.ts';

export interface LinkDialogTarget {
  nodeKey: NodeKey | null;
  initialUrl: string;
  initialText: string;
}

export function LinkDialog({
  open,
  target,
  onClose,
}: {
  open: boolean;
  target: LinkDialogTarget | null;
  onClose: () => void;
}) {
  const [editor] = useLexicalComposerContext();
  const [url, setUrl] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setUrl(target?.initialUrl ?? '');
    setText(target?.initialText ?? '');
    setError(null);
  }, [open, target]);

  if (!open) return null;

  const isEditing = Boolean(target?.nodeKey);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const safeUrl = normalizePromptLinkUrl(url);
    if (!safeUrl) {
      setError('Enter a valid https://, http://, mailto:, or # link.');
      return;
    }

    const displayText = text.trim();

    editor.update(() => {
      if (target?.nodeKey) {
        const node = $getNodeByKey(target.nodeKey);
        if ($isLinkNode(node)) {
          node.setURL(safeUrl);
          node.setTarget('_blank');
          node.setRel('noopener noreferrer');
          if (displayText && displayText !== node.getTextContent()) {
            node.clear();
            node.append($createTextNode(displayText));
          }
          node.selectEnd();
          return;
        }
      }

      const selection = $getSelection();
      if ($isRangeSelection(selection)) {
        if (!selection.isCollapsed()) {
          if (displayText && displayText !== selection.getTextContent()) {
            selection.insertText(displayText);
          }
          editor.dispatchCommand(TOGGLE_LINK_COMMAND, {
            url: safeUrl,
            target: '_blank',
            rel: 'noopener noreferrer',
          });
          return;
        }

        const label = displayText || safeUrl;
        const textNode = $createTextNode(label);
        selection.insertNodes([textNode]);
        textNode.select(0, label.length);
        editor.dispatchCommand(TOGGLE_LINK_COMMAND, {
          url: safeUrl,
          target: '_blank',
          rel: 'noopener noreferrer',
        });
      }
    });

    onClose();
  };

  const handleUnlink = () => {
    if (target?.nodeKey) {
      editor.update(() => {
        const node = $getNodeByKey(target.nodeKey!);
        if ($isLinkNode(node)) {
          const children = node.getChildren();
          for (const child of children) {
            node.insertBefore(child);
          }
          node.remove();
        }
      });
    } else {
      editor.dispatchCommand(TOGGLE_LINK_COMMAND, null);
    }
    onClose();
  };

  return (
    <div className="se-modal-backdrop" onClick={onClose}>
      <form
        className="se-modal se-modal-sm"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        role="dialog"
        aria-label={isEditing ? 'Edit link' : 'Insert link'}
      >
        <div className="se-modal-header">
          <h3>
            <LinkIcon size={16} /> {isEditing ? 'Edit Link' : 'Insert Link'}
          </h3>
          <button type="button" className="se-tb-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="se-modal-body se-modal-meta-fields">
          <label className="se-field">
            <span>URL</span>
            <input
              type="text"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                if (error) setError(null);
              }}
              placeholder="https://example.com"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Escape') onClose();
              }}
            />
          </label>
          <label className="se-field">
            <span>Display text (optional)</span>
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Link label"
              onKeyDown={(e) => {
                if (e.key === 'Escape') onClose();
              }}
            />
          </label>
          {error && <p className="se-error-text">{error}</p>}
        </div>

        <div className="se-modal-footer se-modal-footer-split">
          <div>
            {isEditing && (
              <button type="button" className="se-btn-danger-ghost" onClick={handleUnlink}>
                <Trash2 size={14} /> Remove
              </button>
            )}
          </div>
          <div className="se-modal-footer-actions">
            <button type="button" className="se-btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="se-btn-primary" disabled={!url.trim()}>
              {isEditing ? 'Save Link' : 'Insert Link'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
