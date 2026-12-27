import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $createLinkNode, $isAutoLinkNode, $isLinkNode } from '@lexical/link';
import {
  $createParagraphNode,
  $createTextNode,
  $getNodeByKey,
  $getRoot,
  $getSelection,
  $isRangeSelection,
  type NodeKey,
} from 'lexical';
import { Bookmark, Globe, Link as LinkIcon, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  $createLinkBookmarkNode,
  $createLinkMentionNode,
  $isLinkBookmarkNode,
  $isLinkMentionNode,
  type LinkDisplayMode,
} from '../editor/nodes/LinkCardNodes.tsx';
import { deriveLinkMeta, normalizePromptLinkUrl } from '../editor/sanitize.ts';

export interface LinkDialogTarget {
  nodeKey: NodeKey | null;
  initialUrl: string;
  initialText: string;
  initialDescription?: string;
  initialMode?: LinkDisplayMode;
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
  const [description, setDescription] = useState('');
  const [mode, setMode] = useState<LinkDisplayMode>('plain');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setUrl(target?.initialUrl ?? '');
    setText(target?.initialText ?? '');
    setDescription(target?.initialDescription ?? '');
    setMode(target?.initialMode ?? 'plain');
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

    const meta = deriveLinkMeta(safeUrl);
    const displayText = text.trim();
    const displayDesc = description.trim();

    editor.update(() => {
      const existing = target?.nodeKey ? $getNodeByKey(target.nodeKey) : null;
      const selection = $getSelection();

      const fallbackText =
        displayText ||
        (existing ? existing.getTextContent() : '') ||
        ($isRangeSelection(selection) && !selection.isCollapsed()
          ? selection.getTextContent()
          : '') ||
        (mode === 'plain' ? safeUrl : meta.title);

      if (mode === 'preview') {
        const card = $createLinkBookmarkNode({
          url: safeUrl,
          title: fallbackText,
          description: displayDesc,
        });

        if (existing) {
          if ($isLinkBookmarkNode(existing)) {
            existing.replace(card);
          } else {
            const parent = existing.getParent();
            if (parent && parent.getType() === 'paragraph' && parent.getChildrenSize() === 1) {
              parent.replace(card);
            } else {
              const top = existing.getTopLevelElement();
              if (top && top.getType() !== 'root') {
                top.insertAfter(card);
                existing.remove();
              } else {
                existing.replace(card);
              }
            }
          }
          const next = card.getNextSibling();
          if (!next) {
            const after = $createParagraphNode();
            card.insertAfter(after);
            after.selectStart();
          } else {
            next.selectStart();
          }
          return;
        }

        if ($isRangeSelection(selection)) {
          const top = selection.anchor.getNode().getTopLevelElement();
          if (top && top.getType() === 'paragraph' && top.getTextContent().trim() === '') {
            top.replace(card);
          } else if (top && top.getType() !== 'root') {
            top.insertAfter(card);
          } else {
            $getRoot().append(card);
          }
        } else {
          $getRoot().append(card);
        }
        const after = $createParagraphNode();
        card.insertAfter(after);
        after.selectStart();
        return;
      }

      const inlineNode =
        mode === 'mention'
          ? $createLinkMentionNode({ url: safeUrl, title: displayText || '' })
          : (() => {
              const linkNode = $createLinkNode(safeUrl, {
                target: '_blank',
                rel: 'noopener noreferrer',
              });
              linkNode.append($createTextNode(fallbackText));
              return linkNode;
            })();

      if (existing) {
        if ($isLinkBookmarkNode(existing)) {
          const p = $createParagraphNode();
          p.append(inlineNode);
          existing.replace(p);
          p.selectEnd();
        } else {
          existing.replace(inlineNode);
          if ($isLinkNode(inlineNode)) {
            inlineNode.selectEnd();
          } else {
            inlineNode.selectNext();
          }
        }
        return;
      }

      if ($isRangeSelection(selection)) {
        selection.insertNodes([inlineNode]);
        if ($isLinkNode(inlineNode)) {
          inlineNode.selectEnd();
        } else {
          inlineNode.selectNext();
        }
      } else {
        const last = $getRoot().getLastChild();
        if (last && 'append' in last && typeof last.append === 'function') {
          last.append(inlineNode);
          if ($isLinkNode(inlineNode)) {
            inlineNode.selectEnd();
          } else {
            inlineNode.selectNext();
          }
        } else {
          const p = $createParagraphNode();
          p.append(inlineNode);
          $getRoot().append(p);
          p.selectEnd();
        }
      }
    });

    onClose();
  };

  const handleUnlink = () => {
    if (target?.nodeKey) {
      editor.update(() => {
        const node = $getNodeByKey(target.nodeKey!);
        if (!node) return;
        if ($isLinkNode(node) || $isAutoLinkNode(node)) {
          for (const child of node.getChildren()) {
            node.insertBefore(child);
          }
          node.remove();
        } else if ($isLinkMentionNode(node)) {
          node.remove();
        } else if ($isLinkBookmarkNode(node)) {
          const p = $createParagraphNode();
          node.replace(p);
          p.selectStart();
        }
      });
    }
    onClose();
  };

  return (
    <div className="se-modal-backdrop" onClick={onClose}>
      <form
        className="se-modal se-modal-sm se-link-modal"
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

        <div className="se-modal-tabs se-link-mode-tabs" role="tablist" aria-label="Link display style">
          <button
            type="button"
            className={mode === 'plain' ? 'active' : ''}
            onClick={() => setMode('plain')}
          >
            <LinkIcon size={13} /> URL
          </button>
          <button
            type="button"
            className={mode === 'mention' ? 'active' : ''}
            onClick={() => setMode('mention')}
          >
            <Globe size={13} /> Mention
          </button>
          <button
            type="button"
            className={mode === 'preview' ? 'active' : ''}
            onClick={() => setMode('preview')}
          >
            <Bookmark size={13} /> Preview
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
            <span>{mode === 'preview' ? 'Card title (optional)' : 'Display text (optional)'}</span>
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={mode === 'mention' ? 'Short label (defaults to domain/path)' : 'Link label'}
              onKeyDown={(e) => {
                if (e.key === 'Escape') onClose();
              }}
            />
          </label>
          {mode === 'preview' && (
            <label className="se-field">
              <span>Description (optional)</span>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short note shown inside the card"
                onKeyDown={(e) => {
                  if (e.key === 'Escape') onClose();
                }}
              />
            </label>
          )}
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
