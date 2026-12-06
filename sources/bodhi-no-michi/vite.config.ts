import { defineConfig } from 'vite';
import { resolve, join } from 'node:path';
import { readdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
// @ts-expect-error 素の JS の道具
import { packModel, packReady } from './tools/pack-model.mjs';
const outDir = resolve(__dirname, '../../games/bodhi-no-michi');
// 公開物の造形データは圧縮形式（.binz）だけにする（Netlify は .bin を圧縮して配らないため）
const packModels = () => ({ name: 'pack-models', apply: 'build' as const, async closeBundle() {
  await packReady;
  const dir = join(outDir, 'models');
  for (const f of readdirSync(dir)) if (f.endsWith('.bin')) { writeFileSync(join(dir, f + 'z'), packModel(readFileSync(join(dir, f)))); unlinkSync(join(dir, f)); }
} });
export default defineConfig({
  base: './',
  plugins: [packModels()],
  build: {
    outDir,
    emptyOutDir: true,
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    rollupOptions: { input: { index: resolve(__dirname, 'index.html'), gallery: resolve(__dirname, 'gallery.html') } },
  },
});
