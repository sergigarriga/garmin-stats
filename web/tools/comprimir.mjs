// Deja en `destino` los .js y .css de `origen` ya comprimidos (brotli al máximo): un 10 % menos de lo que comprime CloudFront al vuelo.
// Se suben con Content-Encoding: br. Todo navegador capaz de abrir la app entiende brotli.
//   node web/tools/comprimir.mjs site/assets infra/build/assets
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { brotliCompressSync, constants as c } from 'node:zlib';

const [from, to] = process.argv.slice(2);
mkdirSync(to, { recursive: true });
for (const f of readdirSync(from).filter((x) => /\.(js|css)$/.test(x))) {
  const raw = readFileSync(`${from}/${f}`);
  writeFileSync(`${to}/${f}`, brotliCompressSync(raw, { params: { [c.BROTLI_PARAM_QUALITY]: 11, [c.BROTLI_PARAM_MODE]: c.BROTLI_MODE_TEXT, [c.BROTLI_PARAM_SIZE_HINT]: raw.length } }));
}
