import { build } from 'esbuild';

await build({
  entryPoints: ['src/api.mjs'],
  outfile: 'netlify/functions/api.mjs',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  minify: false,
  sourcemap: false
});
console.log('Funzione Netlify creata: netlify/functions/api.mjs');
