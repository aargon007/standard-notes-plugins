import {
  DOMConversionMap,
  DOMExportOutput,
  EditorConfig,
  ElementNode,
  LexicalNode,
  NodeKey,
  SerializedElementNode,
  Spread,
} from 'lexical';

export type CalloutVariant = 'info' | 'tip' | 'warning' | 'danger';

export type SerializedCalloutNode = Spread<
  {
    variant: CalloutVariant;
  },
  SerializedElementNode
>;

const CALLOUT_LABELS: Record<CalloutVariant, string> = {
  info: 'Info',
  tip: 'Tip',
  warning: 'Warning',
  danger: 'Caution',
};

export class CalloutNode extends ElementNode {
  __variant: CalloutVariant;

  static getType(): string {
    return 'callout';
  }

  static clone(node: CalloutNode): CalloutNode {
    return new CalloutNode(node.__variant, node.__key);
  }

  constructor(variant: CalloutVariant = 'info', key?: NodeKey) {
    super(key);
    this.__variant = variant;
  }

  getVariant(): CalloutVariant {
    return this.getLatest().__variant;
  }

  setVariant(variant: CalloutVariant): this {
    const writable = this.getWritable();
    writable.__variant = variant;
    return writable;
  }

  createDOM(_config: EditorConfig): HTMLElement {
    const el = document.createElement('aside');
    el.className = `se-callout se-callout-${this.__variant}`;
    el.setAttribute('data-callout-variant', this.__variant);
    el.setAttribute('data-callout-label', CALLOUT_LABELS[this.__variant]);
    el.setAttribute('role', 'note');
    return el;
  }

  updateDOM(prevNode: CalloutNode, dom: HTMLElement): boolean {
    if (prevNode.__variant !== this.__variant) {
      dom.className = `se-callout se-callout-${this.__variant}`;
      dom.setAttribute('data-callout-variant', this.__variant);
      dom.setAttribute('data-callout-label', CALLOUT_LABELS[this.__variant]);
    }
    return false;
  }

  static importDOM(): DOMConversionMap | null {
    return {
      aside: (domNode: HTMLElement) => {
        if (!domNode.hasAttribute('data-callout-variant')) return null;
        return {
          conversion: (el: HTMLElement) => {
            const rawVariant = el.getAttribute('data-callout-variant');
            const variant: CalloutVariant =
              rawVariant === 'tip' || rawVariant === 'warning' || rawVariant === 'danger'
                ? rawVariant
                : 'info';
            return { node: $createCalloutNode(variant) };
          },
          priority: 2,
        };
      },
    };
  }

  exportDOM(): DOMExportOutput {
    const el = document.createElement('aside');
    el.setAttribute('data-callout-variant', this.__variant);
    el.className = `se-callout se-callout-${this.__variant}`;
    return { element: el };
  }

  static importJSON(json: SerializedCalloutNode): CalloutNode {
    const node = $createCalloutNode(json.variant);
    node.setFormat(json.format);
    node.setIndent(json.indent);
    node.setDirection(json.direction);
    return node;
  }

  exportJSON(): SerializedCalloutNode {
    return {
      ...super.exportJSON(),
      type: 'callout',
      variant: this.__variant,
      version: 1,
    };
  }

  canIndent(): boolean {
    return false;
  }

  isShadowRoot(): boolean {
    return true;
  }
}

export function $createCalloutNode(variant: CalloutVariant = 'info'): CalloutNode {
  return new CalloutNode(variant);
}

export function $isCalloutNode(node: LexicalNode | null | undefined): node is CalloutNode {
  return node instanceof CalloutNode;
}
