// PAL 아카데미 편집기 번들: palacademy/src/index.jsx → palacademy/js/editors.js
// 실행: npm run build:academy (저장소 루트)
import * as esbuild from 'esbuild';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const opts = {
  entryPoints: [path.join(root, 'palacademy/src/index.jsx')],
  outfile: path.join(root, 'palacademy/js/editors.js'),
  bundle: true, format: 'iife', minify: true, target: ['es2019'], jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' }, legalComments: 'none',
  nodePaths: [path.join(root, 'tools/palacademy-build/node_modules')],
  banner: { js: '/* PAL 아카데미 편집기 — 자동 생성 파일(고치지 마세요). 원본: palacademy/src · 빌드: npm run build:academy */' },
  logLevel: 'info',
};
if (process.argv.includes('--watch')) { const ctx = await esbuild.context(opts); await ctx.watch(); }
else await esbuild.build(opts);
