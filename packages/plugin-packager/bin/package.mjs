#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../../..');

function parseArgs(argv) {
  const result = {
    plugin: 'super-editor',
    baseUrl: process.env.SN_PLUGIN_BASE_URL || '',
    outDir: join(repoRoot, 'release'),
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--plugin' && argv[i + 1]) {
      result.plugin = argv[++i];
    } else if (arg === '--base-url' && argv[i + 1]) {
      result.baseUrl = argv[++i];
    } else if (arg === '--out-dir' && argv[i + 1]) {
      result.outDir = resolve(argv[++i]);
    }
  }
  return result;
}

const args = parseArgs(process.argv.slice(2));
if (!/^[a-z0-9][a-z0-9-]*$/i.test(args.plugin)) {
  throw new Error(`Invalid plugin name: "${args.plugin}". Expected alphanumeric characters and hyphens only.`);
}
const pluginDir = join(repoRoot, 'packages', args.plugin);
const manifestPath = join(pluginDir, 'plugin.manifest.json');
const pkgJsonPath = join(pluginDir, 'package.json');
const distDir = join(pluginDir, 'dist');

if (!existsSync(manifestPath)) {
  throw new Error(`Missing plugin manifest: ${manifestPath}`);
}
if (!existsSync(distDir)) {
  throw new Error(`Missing build output at ${distDir}. Run "pnpm build" first.`);
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const pkgJson = JSON.parse(readFileSync(pkgJsonPath, 'utf8'));
const version = manifest.version || pkgJson.version || '0.1.0';
const normalizedBase = args.baseUrl.replace(/\/+$/, '');
const pluginBaseUrl = normalizedBase
  ? `${normalizedBase}/${args.plugin}`
  : `https://<your-github-username>.github.io/<repo-name>/${args.plugin}`;

const pluginOutDir = join(args.outDir, args.plugin);
rmSync(pluginOutDir, { recursive: true, force: true });
mkdirSync(pluginOutDir, { recursive: true });

// Copy static built files for GitHub Pages / static hosting
cpSync(distDir, pluginOutDir, { recursive: true });

// Create offline-ready dist.zip for Standard Notes Desktop
const zipPath = join(pluginOutDir, 'dist.zip');
execFileSync('zip', ['-r', '-q', zipPath, '.'], { cwd: distDir, stdio: 'inherit' });

// Compute SHA-256 hash of zip for Standard Notes plugin manifest compatibility
const zipBuffer = readFileSync(zipPath);
const binaryHash = createHash('sha256').update(zipBuffer).digest('hex');

// Generate Standard Notes external component descriptor (ext.json)
const extJson = {
  identifier: manifest.identifier,
  name: manifest.name,
  description: manifest.description,
  content_type: manifest.content_type || 'SN|Component',
  area: manifest.area || 'editor-editor',
  main: manifest.main || 'index.html',
  file_type: manifest.file_type || 'json',
  spellcheckControl: manifest.spellcheckControl ?? true,
  showInGallery: manifest.showInGallery ?? true,
  version,
  marketing_url: manifest.marketing_url || undefined,
  url: `${pluginBaseUrl}/index.html`,
  download_url: `${pluginBaseUrl}/dist.zip`,
  latest_url: `${pluginBaseUrl}/ext.json`,
  binaryHash,
  flags: manifest.flags || [],
  dock_icon: manifest.dock_icon || undefined,
  layerable: false,
  interchangeable: true,
};

writeFileSync(join(pluginOutDir, 'ext.json'), `${JSON.stringify(extJson, null, 2)}\n`);

// Also emit a standardnotes/plugins-compatible entry descriptor
const entriesDir = join(args.outDir, 'entries');
mkdirSync(entriesDir, { recursive: true });
writeFileSync(
  join(entriesDir, `${manifest.identifier}.json`),
  `${JSON.stringify(extJson, null, 2)}\n`,
);

console.log(`Packaged ${manifest.name} v${version}`);
console.log(`  Output: ${pluginOutDir}`);
console.log(`  ext.json: ${join(pluginOutDir, 'ext.json')}`);
console.log(`  dist.zip: ${zipPath}`);
console.log(`  Entry JSON: ${join(entriesDir, `${manifest.identifier}.json`)}`);
