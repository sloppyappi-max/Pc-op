// Run: node DayZModMaker/tests/smoke.js
// Builds every template, packs the PBO and ZIP, then reads them back and checks the structure.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ctx = { TextEncoder, TextDecoder, console };
ctx.globalThis = ctx;
vm.createContext(ctx);
for (const f of ['pack.js', 'catalog.js', 'generate.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'ui', 'js', f), 'utf8'), ctx, { filename: f });
const { DZPack: K, DZCatalog: C, DZGen: G } = ctx;
const out = process.argv[2];
let failed = 0;
const assert = (ok, msg) => { if (!ok) { failed++; console.error('  FAIL', msg); } };

// SHA-1 known answers
const hex = (u) => Buffer.from(u).toString('hex');
assert(hex(K.sha1(new TextEncoder().encode('abc'))) === 'a9993e364706816aba3e25717850c26c9cd0d89d', 'sha1 abc');
assert(hex(K.sha1(new Uint8Array(0))) === 'da39a3ee5e6b4b0d3255bfef95601890afd80709', 'sha1 empty');
assert(K.crc32(new TextEncoder().encode('123456789')) === 0xcbf43926, 'crc32');

for (const name of Object.keys(C.TEMPLATES)) {
  const p = C.TEMPLATES[name]();
  // add a recipe and features to exercise every generator on the blank template
  if (name === 'Blank mod') {
    p.items.push(C.makeItem(C.BASES[0], 'MyFirstMod_Shirt'));
    p.features.noVitals = true; p.features.killfeed = true; p.features.weather = 'rain';
    p.scripts.world = 'modded class ItemBase\n{\n}\n';
  }
  const assets = new Map([['data/hoodie_camo_co.paa', new Uint8Array([1, 2, 3])]]);
  p.assets.push({ path: 'data/hoodie_camo_co.paa', size: 3 });
  const r = G.generate(p, assets);
  console.log(`${name}: ${r.pboFiles.length} pbo files, ${r.errors.length} errors, ${r.warnings.length} warnings, ${r.launch}`);
  r.warnings.forEach((w) => console.log('   warn:', w));
  assert(r.errors.length === 0, name + ' errors: ' + r.errors.join('; '));
  const pbo = K.buildPbo(r.pboFiles, { prefix: r.mod });
  const back = K.readPbo(pbo);
  assert(back.checksumOk, name + ' pbo checksum');
  assert(back.props.prefix === r.mod, name + ' prefix');
  assert(back.entries.length === r.pboFiles.length, name + ' entry count');
  assert(back.entries.some((e) => e.name === 'config.cpp'), name + ' has config.cpp');
  // brace balance of every generated text file
  for (const f of r.pboFiles) {
    if (typeof f.data !== 'string') continue;
    const s = f.data.replace(/"(?:[^"\\]|\\.|"")*"/g, '""');
    const o = (s.match(/\{/g) || []).length, c = (s.match(/\}/g) || []).length;
    assert(o === c, `${name} ${f.path} braces ${o}/${c}`);
  }
  if (out) {
    const files = [...r.files, { path: `@${r.mod}/addons/${r.mod}.pbo`, data: pbo }].map((f) => ({ path: `${r.mod}/${f.path}`, data: f.data }));
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, r.mod + '.zip'), K.buildZip(files));
    fs.writeFileSync(path.join(out, r.mod + '.pbo'), pbo);
  }
}
const ed = G.parseEditorExport('SpawnObject("Land_Wall", "1 2 3", "90 0 0");\nSpawnObject( "Land_Tower" , "4.5 6 7", "0 0 0", 1.0);');
assert(ed.length === 2 && ed[1].pos === '4.5 6 7', 'editor import');
console.log(failed ? `${failed} check(s) failed` : 'All checks passed');
process.exit(failed ? 1 : 0);
