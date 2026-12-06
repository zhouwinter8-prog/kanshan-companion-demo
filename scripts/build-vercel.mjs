import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = join(root, 'dist');
const browserFiles = [
  'ambient-stars.js', 'chat-modes.js', 'chest-light-tracker.js', 'companion.css', 'companion.js', 'exploration-progress.js',
  'kanshan-speech.js', 'knowledge-map.css', 'knowledge-map.js', 'mood.js', 'night-theme.css',
  'night-theme.js', 'opinion-ui.js', 'rail-collapse.css', 'rail-collapse.js', 'recommendation-client.js',
  'reminder-audio.js', 'tech-theme.css', 'ui-refresh.css', 'ui-refresh.js'
];
await rm(out, { recursive: true, force: true });
await mkdir(out);
await Promise.all(browserFiles.map(file => cp(join(root, file), join(out, file))));
for (const dir of ['assets/brand', 'assets/kanshan', 'assets/vendor', 'public/models', 'public/vendor', 'public/assets/kanshan']) {
  await cp(join(root, dir), join(out, dir.replace(/^public\//, '')), { recursive: true, force: false });
}
await writeFile(join(out, 'vendor/three.module.js'), 'export * from "https://cdn.jsdelivr.net/npm/three@0.176.0/build/three.module.js";\n');
await writeFile(join(out, 'vendor/GLTFLoader.js'), 'export { GLTFLoader } from "https://cdn.jsdelivr.net/npm/three@0.176.0/examples/jsm/loaders/GLTFLoader.js";\n');
const html = await readFile(join(root, 'index.html'), 'utf8');
await writeFile(join(out, 'index.html'), html.replace('<head>', '<head><meta name="kanshan-hosted" content="true">'));
