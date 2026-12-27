import snApi from 'sn-extension-api';
import type { SnBridge, SnBridgeListener, SnBridgeOptions, SnBridgeSnapshot } from './types.ts';

type RawSnApi = {
  initialize: (options?: { debounceSave?: number }) => void;
  subscribe: (callback: (note: string, meta: Record<string, unknown>) => void) => () => void;
  text: string;
  preview: string;
  locked: boolean;
  meta: Record<string, unknown>;
  extensionMeta: Record<string, unknown>;
  isRunningInMobileApplication: boolean;
};

const api = snApi as unknown as RawSnApi;

function detectEmbedded(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function createSnBridge(): SnBridge {
  const embedded = detectEmbedded();
  const listeners = new Set<SnBridgeListener>();
  let initialized = false;
  let debounceMs = 250;
  let saveTimer: number | null = null;
  let pendingWrite: { text: string; preview?: string } | null = null;

  let snapshot: SnBridgeSnapshot = {
    text: '',
    preview: '',
    locked: false,
    spellcheck: true,
    isMobile: typeof window !== 'undefined' ? window.innerWidth < 680 : false,
    noteId: 'mock-note-1',
    isEmbedded: embedded,
    extensionMeta: {},
  };

  const emit = () => {
    const copy = { ...snapshot };
    for (const listener of listeners) {
      listener(copy);
    }
  };

  const readFromHost = (noteText?: string, noteMeta?: Record<string, unknown>): SnBridgeSnapshot => {
    let safeMeta: Record<string, unknown> = noteMeta ?? {};
    if (!noteMeta) {
      try {
        safeMeta = api.meta ?? {};
      } catch {
        safeMeta = {};
      }
    }

    let safeLocked = false;
    try {
      safeLocked = Boolean(api.locked);
    } catch {
      safeLocked = false;
    }

    let safeText = typeof noteText === 'string' ? noteText : '';
    if (typeof noteText !== 'string') {
      try {
        safeText = typeof api.text === 'string' ? api.text : '';
      } catch {
        safeText = '';
      }
    }

    let safePreview = '';
    try {
      safePreview = typeof api.preview === 'string' ? api.preview : '';
    } catch {
      safePreview = '';
    }

    let safeExtMeta: Record<string, unknown> = {};
    try {
      safeExtMeta = api.extensionMeta ?? {};
    } catch {
      safeExtMeta = {};
    }

    const noteId =
      typeof safeMeta.uuid === 'string'
        ? safeMeta.uuid
        : typeof (safeMeta as { item?: { uuid?: string } }).item?.uuid === 'string'
          ? (safeMeta as { item: { uuid: string } }).item.uuid
          : snapshot.noteId;
    const spellcheck =
      typeof (safeMeta as { spellcheck?: boolean }).spellcheck === 'boolean'
        ? (safeMeta as { spellcheck: boolean }).spellcheck
        : true;

    return {
      text: safeText,
      preview: safePreview,
      locked: safeLocked,
      spellcheck,
      isMobile: Boolean(api.isRunningInMobileApplication),
      noteId,
      isEmbedded: true,
      extensionMeta: safeExtMeta,
    };
  };

  const commitWrite = () => {
    if (!pendingWrite) return;
    const { text, preview } = pendingWrite;
    pendingWrite = null;

    if (embedded) {
      if (typeof preview === 'string') {
        api.preview = preview;
      }
      api.text = text;
    }

    snapshot = {
      ...snapshot,
      text,
      preview: typeof preview === 'string' ? preview : snapshot.preview,
    };
  };

  const flush = () => {
    if (saveTimer !== null) {
      window.clearTimeout(saveTimer);
      saveTimer = null;
    }
    commitWrite();
  };

  const initialize = (options?: SnBridgeOptions) => {
    if (initialized) return;
    initialized = true;
    debounceMs = options?.debounceSave ?? 250;

    if (embedded) {
      // Keep the plugin's own consistent stylesheet instead of letting host themes override colors/fonts.
      const internalApi = api as unknown as { component?: { acceptsThemes?: boolean } };
      if (internalApi.component) {
        internalApi.component.acceptsThemes = false;
      }
      api.initialize({ debounceSave: debounceMs });
      api.subscribe((noteText, noteMeta) => {
        // Ignore stale host echo while we have an un-flushed local edit for the same note.
        const next = readFromHost(noteText, noteMeta);
        const switchingNote = next.noteId !== snapshot.noteId;
        if (switchingNote && pendingWrite) {
          flush();
        }
        if (pendingWrite && !switchingNote) {
          snapshot = {
            ...snapshot,
            locked: next.locked,
            spellcheck: next.spellcheck,
            isMobile: next.isMobile,
            extensionMeta: next.extensionMeta,
          };
          emit();
          return;
        }
        snapshot = next;
        emit();
      });
    } else if (typeof options?.defaultNoteText === 'string') {
      snapshot = {
        ...snapshot,
        text: options.defaultNoteText,
      };
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', flush);
    }
  };

  const subscribe = (listener: SnBridgeListener) => {
    listeners.add(listener);
    listener({ ...snapshot });
    return () => {
      listeners.delete(listener);
    };
  };

  const setText = (nextText: string, preview?: string) => {
    pendingWrite = { text: nextText, preview };
    snapshot = {
      ...snapshot,
      text: nextText,
      preview: typeof preview === 'string' ? preview : snapshot.preview,
    };

    if (embedded) {
      // sn-extension-api already debounces saves, and we also coalesce rapid updates.
      if (saveTimer !== null) {
        window.clearTimeout(saveTimer);
      }
      saveTimer = window.setTimeout(() => {
        saveTimer = null;
        commitWrite();
      }, Math.max(0, Math.min(debounceMs, 200)));
    } else {
      commitWrite();
      emit();
    }
  };

  const setPreview = (preview: string) => {
    if (embedded) {
      api.preview = preview;
    }
    snapshot = { ...snapshot, preview };
    if (!embedded) emit();
  };

  const updateMockHost = (
    patch: Partial<Pick<SnBridgeSnapshot, 'text' | 'locked' | 'spellcheck' | 'isMobile' | 'noteId'>>,
  ) => {
    if (embedded) return;
    snapshot = {
      ...snapshot,
      ...patch,
    };
    emit();
  };

  return {
    initialize,
    subscribe,
    getSnapshot: () => ({ ...snapshot }),
    setText,
    setPreview,
    flush,
    isEmbedded: () => embedded,
    updateMockHost,
  };
}
