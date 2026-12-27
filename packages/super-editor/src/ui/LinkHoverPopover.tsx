import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $isAutoLinkNode, $isLinkNode } from '@lexical/link';
import {
  $createParagraphNode,
  $getNearestNodeFromDOMNode,
  $getNodeByKey,
  type NodeKey,
} from 'lexical';
import { Bookmark, Check, Copy, ExternalLink, Globe, Pencil, Unlink } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  $createLinkBookmarkNode,
  $createLinkMentionNode,
} from '../editor/nodes/LinkCardNodes.tsx';
import { sanitizeLinkUrl } from '../editor/sanitize.ts';
import type { LinkDialogTarget } from './LinkDialog.tsx';

interface HoveredLink {
  nodeKey: NodeKey;
  url: string;
  text: string;
  isAutoLink: boolean;
  top: number;
  left: number;
}

export function LinkHoverPopover({
  disabled,
  onEdit,
}: {
  disabled: boolean;
  onEdit: (target: LinkDialogTarget) => void;
}) {
  const [editor] = useLexicalComposerContext();
  const [hovered, setHovered] = useState<HoveredLink | null>(null);
  const [copied, setCopied] = useState(false);
  const hideTimerRef = useRef<number | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const cancelHide = () => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  };

  const scheduleHide = () => {
    cancelHide();
    hideTimerRef.current = window.setTimeout(() => {
      setHovered(null);
      setCopied(false);
    }, 220);
  };

  useEffect(() => {
    const rootEl = editor.getRootElement();
    if (!rootEl) return;

    const showForAnchor = (anchor: HTMLAnchorElement) => {
      // Skip links that belong to LinkMention / LinkBookmark cards (they have their own inline actions)
      if (anchor.closest('.se-link-mention-wrap, .se-link-card')) return;
      cancelHide();
      let found: HoveredLink | null = null;
      editor.getEditorState().read(() => {
        const node = $getNearestNodeFromDOMNode(anchor);
        const linkNode = $isLinkNode(node) || $isAutoLinkNode(node)
          ? node
          : node?.getParent() && ($isLinkNode(node.getParent()) || $isAutoLinkNode(node.getParent()))
            ? node.getParent()
            : null;
        if (!linkNode || (!$isLinkNode(linkNode) && !$isAutoLinkNode(linkNode))) return;
        const safeUrl = sanitizeLinkUrl(linkNode.getURL());
        if (!safeUrl) return;
        const rect = anchor.getBoundingClientRect();
        const top =
          rect.bottom + 54 <= window.innerHeight
            ? rect.bottom + 6
            : Math.max(8, rect.top - 44);
        const left = Math.max(8, Math.min(rect.left, window.innerWidth - 360));
        found = {
          nodeKey: linkNode.getKey(),
          url: safeUrl,
          text: linkNode.getTextContent(),
          isAutoLink: $isAutoLinkNode(linkNode),
          top,
          left,
        };
      });
      if (found) {
        setHovered(found);
        setCopied(false);
      }
    };

    const onMouseOver = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest('a') as HTMLAnchorElement | null;
      if (anchor && rootEl.contains(anchor)) {
        showForAnchor(anchor);
      }
    };

    const onMouseOut = (e: MouseEvent) => {
      const related = e.relatedTarget as Node | null;
      if (related && popoverRef.current?.contains(related)) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('a')) {
        scheduleHide();
      }
    };

    const onScroll = () => setHovered(null);

    rootEl.addEventListener('mouseover', onMouseOver);
    rootEl.addEventListener('mouseout', onMouseOut);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      cancelHide();
      rootEl.removeEventListener('mouseover', onMouseOver);
      rootEl.removeEventListener('mouseout', onMouseOut);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [editor]);

  if (!hovered) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(hovered.url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const convertToMention = () => {
    const { nodeKey, url, text } = hovered;
    editor.update(() => {
      const node = $getNodeByKey(nodeKey);
      if (node && ($isLinkNode(node) || $isAutoLinkNode(node))) {
        const mention = $createLinkMentionNode({ url, title: text });
        node.replace(mention);
        mention.selectNext();
      }
    });
    setHovered(null);
  };

  const convertToPreview = () => {
    const { nodeKey, url, text } = hovered;
    editor.update(() => {
      const node = $getNodeByKey(nodeKey);
      if (!node || (!$isLinkNode(node) && !$isAutoLinkNode(node))) return;
      const card = $createLinkBookmarkNode({ url, title: text, description: '' });
      const parent = node.getParent();
      if (parent && parent.getType() === 'paragraph' && parent.getChildrenSize() === 1) {
        parent.replace(card);
      } else {
        const top = node.getTopLevelElement();
        if (top && top.getType() !== 'root') {
          top.insertAfter(card);
          node.remove();
        } else {
          node.replace(card);
        }
      }
      const after = $createParagraphNode();
      card.insertAfter(after);
      after.selectStart();
    });
    setHovered(null);
  };

  const handleUnlink = () => {
    const key = hovered.nodeKey;
    editor.update(() => {
      const node = $getNodeByKey(key);
      if (node && ($isLinkNode(node) || $isAutoLinkNode(node))) {
        for (const child of node.getChildren()) {
          node.insertBefore(child);
        }
        node.remove();
      }
    });
    setHovered(null);
  };

  const displayUrl =
    hovered.url.length > 32 ? `${hovered.url.slice(0, 31)}…` : hovered.url;

  return (
    <div
      ref={popoverRef}
      className="se-link-popover"
      style={{ top: `${hovered.top}px`, left: `${hovered.left}px` }}
      onMouseEnter={cancelHide}
      onMouseLeave={scheduleHide}
      role="tooltip"
    >
      <a
        href={hovered.url}
        target="_blank"
        rel="noopener noreferrer"
        className="se-link-popover-url"
        title={`Open ${hovered.url}`}
      >
        <ExternalLink size={13} />
        <span>{displayUrl}</span>
      </a>
      <span className="se-tb-sep" />
      <button type="button" onClick={() => void handleCopy()} title="Copy link">
        {copied ? <Check size={13} /> : <Copy size={13} />}
      </button>
      {!disabled && (
        <>
          <button type="button" onClick={convertToMention} title="Show as mention chip">
            <Globe size={13} />
          </button>
          <button type="button" onClick={convertToPreview} title="Show as preview card">
            <Bookmark size={13} />
          </button>
          <button
            type="button"
            onClick={() => {
              onEdit({
                nodeKey: hovered.nodeKey,
                initialUrl: hovered.url,
                initialText: hovered.text,
                initialMode: 'plain',
              });
              setHovered(null);
            }}
            title="Edit link"
          >
            <Pencil size={13} />
          </button>
          {!hovered.isAutoLink && (
            <button type="button" onClick={handleUnlink} title="Remove link">
              <Unlink size={13} />
            </button>
          )}
        </>
      )}
    </div>
  );
}
