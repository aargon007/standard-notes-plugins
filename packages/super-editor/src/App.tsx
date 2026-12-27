import { AutoFocusPlugin } from '@lexical/react/LexicalAutoFocusPlugin';
import { CheckListPlugin } from '@lexical/react/LexicalCheckListPlugin';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { HorizontalRulePlugin } from '@lexical/react/LexicalHorizontalRulePlugin';
import { LinkPlugin } from '@lexical/react/LexicalLinkPlugin';
import { ListPlugin } from '@lexical/react/LexicalListPlugin';
import { MarkdownShortcutPlugin } from '@lexical/react/LexicalMarkdownShortcutPlugin';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { TablePlugin } from '@lexical/react/LexicalTablePlugin';
import { TabIndentationPlugin } from '@lexical/react/LexicalTabIndentationPlugin';
import { createSnBridge, type SnBridgeSnapshot } from '@sn-custom/sn-bridge';
import { Lock } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { EDITOR_NODES } from './editor/editorCommands.ts';
import { editorTheme } from './editor/editorTheme.ts';
import { formatBytes } from './editor/imageCompression.ts';
import { SUPER_MARKDOWN_TRANSFORMERS } from './editor/markdownTransformers.ts';
import { isSafeLinkUrl } from './editor/sanitize.ts';
import { registerLinkEditHandler } from './editor/nodes/LinkCardNodes.tsx';
import { CodeHighlightPlugin } from './editor/plugins/CodeHighlightPlugin.tsx';
import { AutoLinkPlugin } from './editor/plugins/AutoLinkPlugin.tsx';
import { CollapsiblePlugin } from './editor/plugins/CollapsiblePlugin.tsx';
import { ImagePasteDropPlugin } from './editor/plugins/ImagePasteDropPlugin.tsx';
import { StandardNotesSyncPlugin } from './editor/plugins/StandardNotesSyncPlugin.tsx';
import { DevHostBar } from './ui/DevHostBar.tsx';
import { FindReplaceBar } from './ui/FindReplaceBar.tsx';
import { FloatingToolbar } from './ui/FloatingToolbar.tsx';
import { ImageDialog } from './ui/ImageDialog.tsx';
import { LinkDialog, type LinkDialogTarget } from './ui/LinkDialog.tsx';
import { LinkHoverPopover } from './ui/LinkHoverPopover.tsx';
import { OutlineSidebar } from './ui/OutlineSidebar.tsx';
import { SlashCommandMenu } from './ui/SlashCommandMenu.tsx';
import { TableActionMenu } from './ui/TableActionMenu.tsx';
import { Toolbar } from './ui/Toolbar.tsx';

const LINK_ATTRIBUTES = { rel: 'noopener noreferrer', target: '_blank' } as const;

export function App() {
  const bridge = useMemo(() => createSnBridge(), []);
  const [snapshot, setSnapshot] = useState<SnBridgeSnapshot>(() => bridge.getSnapshot());
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
  );
  const [mobilePreview, setMobilePreview] = useState(false);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [imageDialogOpen, setImageDialogOpen] = useState(false);
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [linkDialogTarget, setLinkDialogTarget] = useState<LinkDialogTarget | null>(null);
  const [status, setStatus] = useState<{ text: string; tone: 'info' | 'warning' | 'error' } | null>(
    null,
  );
  const [stats, setStats] = useState({ words: 0, chars: 0, bytes: 0 });

  useEffect(() => {
    bridge.initialize({ debounceSave: 250 });
    return bridge.subscribe(setSnapshot);
  }, [bridge]);

  // Always apply our own theme matching system color scheme so styles are identical in SN App, Web, and standalone.
  useEffect(() => {
    document.documentElement.setAttribute('data-sn-theme', theme);
  }, [theme]);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const onChange = (event: MediaQueryListEvent) => {
      setTheme(event.matches ? 'dark' : 'light');
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Global Cmd/Ctrl+F shortcut for inline Find & Replace
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        setFindOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const openLinkDialog = useCallback((target: LinkDialogTarget | null = null) => {
    setLinkDialogTarget(target);
    setLinkDialogOpen(true);
  }, []);

  useEffect(() => {
    registerLinkEditHandler((payload) => {
      openLinkDialog(payload);
    });
    return () => registerLinkEditHandler(null);
  }, [openLinkDialog]);

  const openNewLinkDialog = useCallback(() => {
    setLinkDialogTarget(null);
    setLinkDialogOpen(true);
  }, []);

  const openImageDialog = useCallback(() => {
    setImageDialogOpen(true);
  }, []);

  const handleStatsChange = useCallback((next: { words: number; chars: number; bytes: number }) => {
    setStats((prev) =>
      prev.words === next.words && prev.chars === next.chars && prev.bytes === next.bytes
        ? prev
        : next,
    );
  }, []);

  const initialConfig = useMemo(
    () => ({
      namespace: 'StandardNotesSuperEditor',
      theme: editorTheme,
      nodes: EDITOR_NODES,
      onError(error: Error) {
        console.error('Lexical error:', error);
      },
    }),
    [],
  );

  return (
    <div className={`se-app ${mobilePreview ? 'se-mobile-preview' : ''}`}>
      <DevHostBar
        bridge={bridge}
        snapshot={snapshot}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
        mobilePreview={mobilePreview}
        onToggleMobilePreview={() => setMobilePreview((v) => !v)}
      />

      <LexicalComposer initialConfig={initialConfig}>
        <div className="se-shell">
          <Toolbar
            disabled={snapshot.locked}
            theme={theme}
            outlineOpen={outlineOpen}
            onToggleOutline={() => setOutlineOpen((v) => !v)}
            onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
            onOpenImageDialog={() => setImageDialogOpen(true)}
            onOpenLinkDialog={openLinkDialog}
            onToggleFind={() => setFindOpen((v) => !v)}
            onStatus={setStatus}
          />

          <FindReplaceBar
            open={findOpen}
            disabled={snapshot.locked}
            onClose={() => setFindOpen(false)}
          />

          {snapshot.locked && (
            <div className="se-banner se-banner-locked">
              <Lock size={14} /> Note is locked (read-only). Click chevron toggles to inspect sections.
            </div>
          )}

          {status && (
            <div className={`se-banner se-banner-${status.tone}`}>
              <span>{status.text}</span>
              <button type="button" onClick={() => setStatus(null)}>
                Dismiss
              </button>
            </div>
          )}

          <div className="se-body-layout">
            <OutlineSidebar open={outlineOpen} onClose={() => setOutlineOpen(false)} />
            <main className="se-editor-scroll">
              <div className="se-editor-surface">
                <RichTextPlugin
                  contentEditable={
                    <ContentEditable
                      className="se-content-editable"
                      spellCheck={snapshot.spellcheck}
                      aria-label="Note content"
                    />
                  }
                  placeholder={
                    <div className="se-placeholder">
                      Start typing, or press <strong>/</strong> for blocks…
                    </div>
                  }
                  ErrorBoundary={LexicalErrorBoundary}
                />
              </div>
            </main>
          </div>

          <footer className="se-footer">
            <span>
              {stats.words} {stats.words === 1 ? 'word' : 'words'} · {stats.chars} chars
            </span>
            <span>{formatBytes(stats.bytes)} payload</span>
          </footer>

          <HistoryPlugin />
          <AutoFocusPlugin />
          <ListPlugin />
          <CheckListPlugin />
          <TabIndentationPlugin />
          <LinkPlugin validateUrl={isSafeLinkUrl} attributes={LINK_ATTRIBUTES} />
          <AutoLinkPlugin />
          <HorizontalRulePlugin />
          <TablePlugin
            hasCellMerge={false}
            hasCellBackgroundColor={true}
            hasHorizontalScroll={true}
          />
          <TableActionMenu disabled={snapshot.locked} />
          <MarkdownShortcutPlugin transformers={SUPER_MARKDOWN_TRANSFORMERS} />
          <CodeHighlightPlugin />
          <CollapsiblePlugin />
          <ImagePasteDropPlugin onStatus={setStatus} />
          <SlashCommandMenu
            onOpenImageDialog={openImageDialog}
            onOpenLinkDialog={openNewLinkDialog}
          />
          <FloatingToolbar onOpenLinkDialog={openLinkDialog} />
          <LinkHoverPopover disabled={snapshot.locked} onEdit={openLinkDialog} />
          <LinkDialog
            open={linkDialogOpen}
            target={linkDialogTarget}
            onClose={() => setLinkDialogOpen(false)}
          />
          <ImageDialog
            open={imageDialogOpen}
            onClose={() => setImageDialogOpen(false)}
            onStatus={setStatus}
          />
          <StandardNotesSyncPlugin
            bridge={bridge}
            snapshot={snapshot}
            onStatsChange={handleStatsChange}
          />
        </div>
      </LexicalComposer>
    </div>
  );
}
