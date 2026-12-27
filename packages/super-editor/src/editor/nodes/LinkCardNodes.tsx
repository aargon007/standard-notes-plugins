import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $createLinkNode } from '@lexical/link';
import {
  $createParagraphNode,
  $createTextNode,
  $getNodeByKey,
  DecoratorNode,
  type DOMExportOutput,
  type LexicalEditor,
  type LexicalNode,
  type NodeKey,
  type SerializedLexicalNode,
  type Spread,
} from 'lexical';
import {
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Link2,
  Pencil,
  Trash2,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { deriveLinkMeta, sanitizeLinkUrl } from '../sanitize.ts';

export type LinkDisplayMode = 'plain' | 'mention' | 'preview';

export type SerializedLinkMentionNode = Spread<
  {
    url: string;
    title: string;
  },
  SerializedLexicalNode
>;

export type SerializedLinkBookmarkNode = Spread<
  {
    url: string;
    title: string;
    description: string;
  },
  SerializedLexicalNode
>;

// Global lightweight edit callback so LinkMention/LinkBookmark cards can open LinkDialog
type LinkEditPayload = {
  nodeKey: NodeKey;
  initialUrl: string;
  initialText: string;
  initialDescription?: string;
  initialMode: LinkDisplayMode;
};

let onRequestEditLink: ((payload: LinkEditPayload) => void) | null = null;
export function registerLinkEditHandler(handler: ((payload: LinkEditPayload) => void) | null) {
  onRequestEditLink = handler;
}

function MentionChipComponent({
  nodeKey,
  url,
  title,
}: {
  nodeKey: NodeKey;
  url: string;
  title: string;
}) {
  const [editor] = useLexicalComposerContext();
  const [showMenu, setShowMenu] = useState(false);
  const [copied, setCopied] = useState(false);
  const safeUrl = sanitizeLinkUrl(url);
  const meta = deriveLinkMeta(url);
  const label = title.trim() || meta.title || meta.domain;

  const convertToPlain = () => {
    editor.update(() => {
      const node = $getNodeByKey(nodeKey);
      if (!node || !safeUrl) return;
      const link = $createLinkNode(safeUrl, { target: '_blank', rel: 'noopener noreferrer' });
      link.append($createTextNode(label));
      node.replace(link);
      link.selectEnd();
    });
    setShowMenu(false);
  };

  const convertToPreview = () => {
    editor.update(() => {
      const node = $getNodeByKey(nodeKey);
      if (!node || !safeUrl) return;
      const card = $createLinkBookmarkNode({ url: safeUrl, title: label, description: '' });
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
    setShowMenu(false);
  };

  const removeMention = () => {
    editor.update(() => {
      const node = $getNodeByKey(nodeKey);
      if (node) {
        const parent = node.getParent();
        node.remove();
        if (parent && parent.getType() !== 'root') {
          parent.selectEnd();
        }
      }
    });
  };

  const handleCopy = async () => {
    if (!safeUrl) return;
    try {
      await navigator.clipboard.writeText(safeUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // Ignore clipboard failures
    }
  };

  if (!safeUrl) {
    return <span className="se-link-mention se-link-invalid">{label}</span>;
  }

  return (
    <span
      className="se-link-mention-wrap"
      contentEditable={false}
      onMouseEnter={() => setShowMenu(true)}
      onMouseLeave={() => setShowMenu(false)}
    >
      <a
        href={safeUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="se-link-mention"
        title={safeUrl}
      >
        <Globe size={12} className="se-link-mention-icon" />
        <span className="se-link-mention-domain">{meta.domain}</span>
        {label !== meta.domain && (
          <>
            <span className="se-link-mention-sep">/</span>
            <span className="se-link-mention-title">{label}</span>
          </>
        )}
      </a>

      {showMenu && (
        <span className="se-mention-actions">
          <button type="button" onClick={() => void handleCopy()} title="Copy URL">
            {copied ? <Check size={12} /> : <Copy size={12} />}
          </button>
          {editor.isEditable() && (
            <>
              <button type="button" onClick={convertToPlain} title="Show as plain URL">
                <Link2 size={12} />
              </button>
              <button type="button" onClick={convertToPreview} title="Show as preview card">
                <Bookmark size={12} />
              </button>
              <button
                type="button"
                onClick={() =>
                  onRequestEditLink?.({
                    nodeKey,
                    initialUrl: safeUrl,
                    initialText: title,
                    initialMode: 'mention',
                  })
                }
                title="Edit link"
              >
                <Pencil size={12} />
              </button>
              <button type="button" onClick={removeMention} title="Remove">
                <Trash2 size={12} />
              </button>
            </>
          )}
        </span>
      )}
    </span>
  );
}

export class LinkMentionNode extends DecoratorNode<ReactNode> {
  __url: string;
  __title: string;

  static getType(): string {
    return 'link-mention';
  }

  static clone(node: LinkMentionNode): LinkMentionNode {
    return new LinkMentionNode(node.__url, node.__title, node.__key);
  }

  constructor(url: string, title = '', key?: NodeKey) {
    super(key);
    this.__url = sanitizeLinkUrl(url) ?? '';
    this.__title = title;
  }

  createDOM(): HTMLElement {
    const span = document.createElement('span');
    span.className = 'se-link-mention-host';
    return span;
  }

  updateDOM(): boolean {
    return false;
  }

  isInline(): boolean {
    return true;
  }

  exportDOM(): DOMExportOutput {
    const a = document.createElement('a');
    const safeUrl = sanitizeLinkUrl(this.__url);
    if (safeUrl) a.href = safeUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = this.__title || deriveLinkMeta(this.__url).title;
    return { element: a };
  }

  static importJSON(json: SerializedLinkMentionNode): LinkMentionNode {
    return $createLinkMentionNode({
      url: sanitizeLinkUrl(json.url) ?? '',
      title: typeof json.title === 'string' ? json.title : '',
    });
  }

  exportJSON(): SerializedLinkMentionNode {
    return {
      type: 'link-mention',
      version: 1,
      url: this.__url,
      title: this.__title,
    };
  }

  getTextContent(): string {
    return this.__title || deriveLinkMeta(this.__url).title || this.__url;
  }

  decorate(_editor: LexicalEditor): ReactNode {
    return <MentionChipComponent nodeKey={this.__key} url={this.__url} title={this.__title} />;
  }
}

export function $createLinkMentionNode({ url, title = '' }: { url: string; title?: string }) {
  return new LinkMentionNode(url, title);
}

export function $isLinkMentionNode(node: LexicalNode | null | undefined): node is LinkMentionNode {
  return node instanceof LinkMentionNode;
}

function BookmarkCardComponent({
  nodeKey,
  url,
  title,
  description,
}: {
  nodeKey: NodeKey;
  url: string;
  title: string;
  description: string;
}) {
  const [editor] = useLexicalComposerContext();
  const [copied, setCopied] = useState(false);
  const safeUrl = sanitizeLinkUrl(url);
  const meta = deriveLinkMeta(url);
  const displayTitle = title.trim() || meta.title || meta.domain;

  const convertToPlain = () => {
    editor.update(() => {
      const node = $getNodeByKey(nodeKey);
      if (!node || !safeUrl) return;
      const p = $createParagraphNode();
      const link = $createLinkNode(safeUrl, { target: '_blank', rel: 'noopener noreferrer' });
      link.append($createTextNode(displayTitle));
      p.append(link);
      node.replace(p);
      link.selectEnd();
    });
  };

  const convertToMention = () => {
    editor.update(() => {
      const node = $getNodeByKey(nodeKey);
      if (!node || !safeUrl) return;
      const p = $createParagraphNode();
      const mention = $createLinkMentionNode({ url: safeUrl, title: displayTitle });
      p.append(mention);
      node.replace(p);
      p.selectEnd();
    });
  };

  const removeCard = () => {
    editor.update(() => {
      const node = $getNodeByKey(nodeKey);
      if (!node) return;
      const p = $createParagraphNode();
      node.replace(p);
      p.selectStart();
    });
  };

  const handleCopy = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!safeUrl) return;
    try {
      await navigator.clipboard.writeText(safeUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // Ignore clipboard failures
    }
  };

  if (!safeUrl) {
    return <div className="se-link-card se-link-invalid">Blocked unsafe URL</div>;
  }

  return (
    <div className="se-link-card" contentEditable={false}>
      <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="se-link-card-main">
        <div className="se-link-card-body">
          <div className="se-link-card-title">{displayTitle}</div>
          {description.trim() && (
            <div className="se-link-card-desc">{description.trim()}</div>
          )}
          <div className="se-link-card-meta">
            <Globe size={12} />
            <span className="se-link-card-domain">{meta.domain}</span>
            <span className="se-link-card-url">{safeUrl}</span>
          </div>
        </div>
        <div className="se-link-card-badge" aria-hidden="true">
          <ExternalLink size={20} />
        </div>
      </a>

      <div className="se-link-card-actions">
        <button type="button" onClick={handleCopy} title="Copy URL">
          {copied ? <Check size={13} /> : <Copy size={13} />}
        </button>
        {editor.isEditable() && (
          <>
            <button type="button" onClick={convertToPlain} title="Convert to plain link">
              <Link2 size={13} />
            </button>
            <button type="button" onClick={convertToMention} title="Convert to mention">
              <Globe size={13} />
            </button>
            <button
              type="button"
              onClick={() =>
                onRequestEditLink?.({
                  nodeKey,
                  initialUrl: safeUrl,
                  initialText: title,
                  initialDescription: description,
                  initialMode: 'preview',
                })
              }
              title="Edit preview card"
            >
              <Pencil size={13} />
            </button>
            <button type="button" onClick={removeCard} title="Remove card">
              <Trash2 size={13} />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export class LinkBookmarkNode extends DecoratorNode<ReactNode> {
  __url: string;
  __title: string;
  __description: string;

  static getType(): string {
    return 'link-bookmark';
  }

  static clone(node: LinkBookmarkNode): LinkBookmarkNode {
    return new LinkBookmarkNode(node.__url, node.__title, node.__description, node.__key);
  }

  constructor(url: string, title = '', description = '', key?: NodeKey) {
    super(key);
    this.__url = sanitizeLinkUrl(url) ?? '';
    this.__title = title;
    this.__description = description;
  }

  createDOM(): HTMLElement {
    const div = document.createElement('div');
    div.className = 'se-link-card-host';
    return div;
  }

  updateDOM(): boolean {
    return false;
  }

  exportDOM(): DOMExportOutput {
    const div = document.createElement('div');
    div.className = 'se-link-card-export';
    const a = document.createElement('a');
    const safeUrl = sanitizeLinkUrl(this.__url);
    if (safeUrl) a.href = safeUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = this.__title || deriveLinkMeta(this.__url).title || this.__url;
    div.appendChild(a);
    if (this.__description) {
      const p = document.createElement('p');
      p.textContent = this.__description;
      div.appendChild(p);
    }
    return { element: div };
  }

  static importJSON(json: SerializedLinkBookmarkNode): LinkBookmarkNode {
    return $createLinkBookmarkNode({
      url: sanitizeLinkUrl(json.url) ?? '',
      title: typeof json.title === 'string' ? json.title : '',
      description: typeof json.description === 'string' ? json.description : '',
    });
  }

  exportJSON(): SerializedLinkBookmarkNode {
    return {
      type: 'link-bookmark',
      version: 1,
      url: this.__url,
      title: this.__title,
      description: this.__description,
    };
  }

  getTextContent(): string {
    return this.__title || deriveLinkMeta(this.__url).title || this.__url;
  }

  decorate(_editor: LexicalEditor): ReactNode {
    return (
      <BookmarkCardComponent
        nodeKey={this.__key}
        url={this.__url}
        title={this.__title}
        description={this.__description}
      />
    );
  }
}

export function $createLinkBookmarkNode({
  url,
  title = '',
  description = '',
}: {
  url: string;
  title?: string;
  description?: string;
}) {
  return new LinkBookmarkNode(url, title, description);
}

export function $isLinkBookmarkNode(
  node: LexicalNode | null | undefined,
): node is LinkBookmarkNode {
  return node instanceof LinkBookmarkNode;
}
