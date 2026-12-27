export interface SnBridgeSnapshot {
  text: string;
  preview: string;
  locked: boolean;
  spellcheck: boolean;
  isMobile: boolean;
  noteId: string;
  isEmbedded: boolean;
  extensionMeta: Record<string, unknown>;
}

export interface SnBridgeOptions {
  debounceSave?: number;
  defaultNoteText?: string;
}

export type SnBridgeListener = (snapshot: SnBridgeSnapshot) => void;

export interface SnBridge {
  initialize(options?: SnBridgeOptions): void;
  subscribe(listener: SnBridgeListener): () => void;
  getSnapshot(): SnBridgeSnapshot;
  setText(nextText: string, preview?: string): void;
  setPreview(preview: string): void;
  flush(): void;
  isEmbedded(): boolean;
  /** Only active in standalone mock dev mode */
  updateMockHost(patch: Partial<Pick<SnBridgeSnapshot, 'text' | 'locked' | 'spellcheck' | 'isMobile' | 'noteId'>>): void;
}
