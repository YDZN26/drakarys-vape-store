// Lists the words of the product names that the glossary does not know yet
// (spec 09, 4.9), so they can be reviewed and added.
//
//   npm run glossary:check
//
// READ ONLY: it reads `producto` with the public (anon) key from .env, the same way
// the page does. It never writes and never prints the key. It is not part of `ng test`.

const path = require('path');
const esbuild = require('esbuild');

const root = path.join(__dirname, '..');
const PAGE_SIZE = 1000;

/** Loads the TypeScript config files of the app (glossary, brands, model grouping). */
function loadAppModule(file) {
  const result = esbuild.buildSync({
    entryPoints: [path.join(root, file)],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
    logLevel: 'error',
  });
  const module = { exports: {} };
  new Function('module', 'exports', 'require', result.outputFiles[0].text)(module, module.exports, require);
  return module.exports;
}

async function readAllProducts(url, key) {
  const rows = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const response = await fetch(
      `${url}/rest/v1/producto?select=producto_id,nombre&estado=eq.true&order=producto_id.asc`,
      { headers: { apikey: key, Authorization: `Bearer ${key}`, Range: `${from}-${from + PAGE_SIZE - 1}` } },
    );
    if (!response.ok) throw new Error(`Reading producto failed: HTTP ${response.status}`);
    const page = await response.json();
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
}

const MEASURE = /^\d+([.,]\d+)?(ml|mg|ohms?|ohmios|mah|grs?|g|mm|mts|w|k|%)?$/i;

async function main() {
  process.loadEnvFile(path.join(root, '.env'));
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_ANON_KEY must be set in .env');

  const glossary = loadAppModule('src/app/core/i18n/product-glossary.ts');
  const attributes = loadAppModule('src/app/core/config/product-attributes.ts');
  const grouping = loadAppModule('src/app/core/catalog-data/model-grouping.ts');

  const known = glossary.knownGlossaryWords();
  for (const brand of attributes.BRANDS) {
    for (const name of [brand.name, ...(brand.aliases || [])]) {
      glossary.glossaryKey(name).split(/[^\p{L}\p{N}]+/u).filter(Boolean).forEach(word => known.add(word));
    }
  }
  ['puffs', 'ml', 'mg', 'ohm', 'mah', 'watts', 'x'].forEach(word => known.add(word));

  const products = (await readAllProducts(url, key)).filter(p => !grouping.isHiddenTestProduct(p.nombre));
  const missing = new Map();
  for (const product of products) {
    const { model, variant } = grouping.splitName(product.nombre);
    for (const [where, text] of [['model', model], ['variant', variant || '']]) {
      for (const raw of text.split(/[\s/+,&()-]+/)) {
        const word = raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
        const wordKey = glossary.glossaryKey(word);
        if (!word || MEASURE.test(word) || known.has(wordKey)) continue;
        const entry = missing.get(wordKey) || { word, count: 0, model: 0, variant: 0, example: product.nombre };
        entry.count++;
        entry[where]++;
        missing.set(wordKey, entry);
      }
    }
  }

  const list = [...missing.values()].sort((a, b) => b.count - a.count || a.word.localeCompare(b.word));
  console.log(`Active products read: ${products.length}. Words not in the glossary: ${list.length}.`);
  console.log('Most are brands, model names or English words shown as they are; review the Spanish ones.\n');
  console.log(['word', 'times', 'in model', 'in variant', 'example'].join('\t'));
  for (const entry of list) {
    console.log([entry.word, entry.count, entry.model, entry.variant, entry.example].join('\t'));
  }
}

main().catch(error => {
  console.error(`[glossary-missing-words] ${error.message}`);
  process.exit(1);
});
