import {
  $getNodeByKey,
  DecoratorNode,
  DOMExportOutput,
  LexicalEditor,
  LexicalNode,
  NodeKey,
  SerializedLexicalNode,
  Spread,
} from 'lexical';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { estimateDataUrlBytes, formatBytes } from '../imageCompression.ts';
import { sanitizeImageSrc } from '../sanitize.ts';

export type SerializedImageNode = Spread<
  {
    src: string;
    alt: string;
    caption: string;
    width: number | null;
  },
  SerializedLexicalNode
>;

function ImageComponent({
  nodeKey,
  src,
  alt,
  caption,
  width,
}: {
  nodeKey: NodeKey;
  src: string;
  alt: string;
  caption: string;
  width: number | null;
}) {
  const [editor] = useLexicalComposerContext();
  const [editingCaption, setEditingCaption] = useState(false);
  const [captionDraft, setCaptionDraft] = useState(caption);
  const [selected, setSelected] = useState(false);
  const safeSrc = sanitizeImageSrc(src);
  const isInline = Boolean(safeSrc && safeSrc.startsWith('data:image/'));
  const inlineSizeLabel = isInline && safeSrc ? formatBytes(estimateDataUrlBytes(safeSrc)) : null;

  const commitCaption = () => {
    setEditingCaption(false);
    editor.update(() => {
      const node = $getNodeByKey(nodeKey);
      if ($isImageNode(node)) {
        node.setCaption(captionDraft.trim());
      }
    });
  };

  const setNodeWidth = (nextWidth: number | null) => {
    editor.update(() => {
      const node = $getNodeByKey(nodeKey);
      if ($isImageNode(node)) {
        node.setWidth(nextWidth);
      }
    });
  };

  const removeNode = () => {
    editor.update(() => {
      const node = $getNodeByKey(nodeKey);
      if (node) {
        node.remove();
      }
    });
  };

  return (
    <figure
      className={`se-image-figure ${selected ? 'se-image-selected' : ''}`}
      onClick={() => setSelected((prev) => !prev)}
      contentEditable={false}
    >
      <div className="se-image-frame" style={width ? { maxWidth: `${width}px` } : undefined}>
        {safeSrc ? (
          <img src={safeSrc} alt={alt || caption || 'Note image'} loading="lazy" />
        ) : (
          <div className="se-image-blocked">Blocked unsafe image URL</div>
        )}
        {editor.isEditable() && selected && (
          <div
            className="se-image-controls"
            onClick={(e) => e.stopPropagation()}
          >
            <button type="button" onClick={() => setNodeWidth(360)} title="Small">
              S
            </button>
            <button type="button" onClick={() => setNodeWidth(640)} title="Medium">
              M
            </button>
            <button type="button" onClick={() => setNodeWidth(null)} title="Full width">
              Full
            </button>
            {inlineSizeLabel && (
              <span className="se-image-size-badge" title="Inline compressed size">
                {inlineSizeLabel}
              </span>
            )}
            <button
              type="button"
              className="se-image-delete"
              onClick={removeNode}
              title="Remove image"
            >
              <Trash2 size={14} />
            </button>
          </div>
        )}
      </div>

      {editingCaption && editor.isEditable() ? (
        <input
          className="se-image-caption-input"
          value={captionDraft}
          placeholder="Add a caption..."
          autoFocus
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => setCaptionDraft(e.target.value)}
          onBlur={commitCaption}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitCaption();
            if (e.key === 'Escape') {
              setCaptionDraft(caption);
              setEditingCaption(false);
            }
          }}
        />
      ) : (
        (caption || (editor.isEditable() && selected)) && (
          <figcaption
            className="se-image-caption"
            onClick={(e) => {
              if (!editor.isEditable()) return;
              e.stopPropagation();
              setCaptionDraft(caption);
              setEditingCaption(true);
            }}
          >
            {caption || 'Click to add caption'}
          </figcaption>
        )
      )}
    </figure>
  );
}

export class ImageNode extends DecoratorNode<ReactNode> {
  __src: string;
  __alt: string;
  __caption: string;
  __width: number | null;

  static getType(): string {
    return 'image';
  }

  static clone(node: ImageNode): ImageNode {
    return new ImageNode(node.__src, node.__alt, node.__caption, node.__width, node.__key);
  }

  constructor(
    src: string,
    alt = '',
    caption = '',
    width: number | null = null,
    key?: NodeKey,
  ) {
    super(key);
    this.__src = sanitizeImageSrc(src) ?? '';
    this.__alt = alt;
    this.__caption = caption;
    this.__width = width;
  }

  setCaption(caption: string): void {
    const writable = this.getWritable();
    writable.__caption = caption;
  }

  setWidth(width: number | null): void {
    const writable = this.getWritable();
    writable.__width = width;
  }

  createDOM(): HTMLElement {
    const span = document.createElement('div');
    span.className = 'se-image-wrapper';
    return span;
  }

  updateDOM(): boolean {
    return false;
  }

  exportDOM(): DOMExportOutput {
    const figure = document.createElement('figure');
    const safeSrc = sanitizeImageSrc(this.__src);
    if (safeSrc) {
      const img = document.createElement('img');
      img.src = safeSrc;
      img.alt = this.__alt || this.__caption || '';
      if (this.__width) {
        img.style.maxWidth = `${this.__width}px`;
      }
      figure.appendChild(img);
    }
    if (this.__caption) {
      const cap = document.createElement('figcaption');
      cap.textContent = this.__caption;
      figure.appendChild(cap);
    }
    return { element: figure };
  }

  static importJSON(json: SerializedImageNode): ImageNode {
    return $createImageNode({
      src: sanitizeImageSrc(json.src) ?? '',
      alt: typeof json.alt === 'string' ? json.alt : '',
      caption: typeof json.caption === 'string' ? json.caption : '',
      width: typeof json.width === 'number' && Number.isFinite(json.width) ? json.width : null,
    });
  }

  exportJSON(): SerializedImageNode {
    return {
      type: 'image',
      version: 1,
      src: this.__src,
      alt: this.__alt,
      caption: this.__caption,
      width: this.__width,
    };
  }

  decorate(_editor: LexicalEditor): ReactNode {
    return (
      <ImageComponent
        nodeKey={this.__key}
        src={this.__src}
        alt={this.__alt}
        caption={this.__caption}
        width={this.__width}
      />
    );
  }
}

export function $createImageNode({
  src,
  alt = '',
  caption = '',
  width = null,
}: {
  src: string;
  alt?: string;
  caption?: string;
  width?: number | null;
}): ImageNode {
  return new ImageNode(src, alt, caption, width);
}

export function $isImageNode(node: LexicalNode | null | undefined): node is ImageNode {
  return node instanceof ImageNode;
}
