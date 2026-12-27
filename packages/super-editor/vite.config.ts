import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/**
 * Inlines CSS and classic JS bundle into index.html so the plugin loads reliably
 * inside Standard Notes Desktop (file://), Web iframes, and Mobile WebViews
 * without CORS/type="module" blocking.
 */
function singleFilePlugin(): Plugin {
  return {
    name: 'sn-single-file',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const htmlAsset = bundle['index.html'];
      if (!htmlAsset || htmlAsset.type !== 'asset') return;

      let html =
        typeof htmlAsset.source === 'string'
          ? htmlAsset.source
          : Buffer.from(htmlAsset.source).toString('utf8');

      // Remove module script tags & stylesheet links, inline their contents cleanly
      for (const [fileName, item] of Object.entries(bundle)) {
        if (item.type === 'asset' && fileName.endsWith('.css')) {
          const css =
            typeof item.source === 'string'
              ? item.source
              : Buffer.from(item.source).toString('utf8');
          const safeCss = css.replace(/<\/style/gi, '<\\/style');
          const linkRegex = new RegExp(
            `<link[^>]*href=["'][^"']*${fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'][^>]*>`,
            'gi',
          );
          html = html.replace(linkRegex, '');
          html = html.replace('</head>', () => `<style>${safeCss}</style>\n</head>`);
          delete bundle[fileName];
        } else if (item.type === 'chunk' && fileName.endsWith('.js') && item.isEntry) {
          const safeJs = item.code.replace(/<\/script/gi, '<\\/script');
          const scriptRegex = new RegExp(
            `<script[^>]*src=["'][^"']*${fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'][^>]*><\\/script>`,
            'gi',
          );
          html = html.replace(scriptRegex, '');
          // Place classic inline script at end of body so #root is guaranteed to exist
          html = html.replace('</body>', () => `<script>${safeJs}</script>\n</body>`);
          delete bundle[fileName];
        }
      }

      // Also strip any lingering crossorigin attributes on remaining tags
      html = html.replace(/\s+crossorigin(?:=["'][^"']*["'])?/gi, '');

      // Inject strict CSP into production single-file HTML (dev server keeps HMR working)
      const cspMeta =
        `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src https: http: data:; font-src data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none';" />`;
      html = html.replace('<head>', () => `<head>\n    ${cspMeta}`);

      htmlAsset.source = html;
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), singleFilePlugin()],
  server: {
    port: 5173,
    strictPort: false,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    target: 'es2020',
    assetsInlineLimit: 100000000,
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        format: 'iife',
        inlineDynamicImports: true,
        entryFileNames: 'assets/index.js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
});

