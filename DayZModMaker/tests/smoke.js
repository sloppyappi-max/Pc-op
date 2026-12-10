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
// loot table: read a types.xml, change entries, write them back out
const sample = `<?xml version="1.0"?>
<types>
  <!-- a comment with <type name="Nope"> inside -->
  <type name="AKM">
    <nominal>5</nominal><lifetime>28800</lifetime><restock>0</restock><min>3</min>
    <quantmin>-1</quantmin><quantmax>-1</quantmax><cost>100</cost>
    <flags count_in_cargo="0" count_in_hoarder="0" count_in_map="1" count_in_player="0" crafted="0" deloot="0"/>
    <category name="weapons"/><usage name="Military"/><value name="Tier3"/><value name="Tier4"/>
  </type>
  <type name="Apple &amp; Co">
    <nominal>40</nominal><lifetime>3600</lifetime><restock>0</restock><min>20</min>
    <quantmin>-1</quantmin><quantmax>-1</quantmax><cost>100</cost>
    <flags count_in_cargo="1" count_in_hoarder="0" count_in_map="1" count_in_player="0" crafted="0" deloot="0"/>
    <category name="food"/><usage name="Town"/><usage name="Village"/>
  </type>
  <type name="Empty"/>
</types>`;
const parsed = G.parseTypes(sample);
assert(parsed.length === 3, 'parseTypes count ' + parsed.length);
assert(parsed[0].name === 'AKM' && parsed[0].nominal === 5 && parsed[0].min === 3 && parsed[0].lifetime === 28800, 'parseTypes values');
assert(parsed[0].value.join() === 'Tier3,Tier4' && parsed[0].category === 'weapons', 'parseTypes tags');
assert(parsed[1].name === 'Apple & Co' && parsed[1].flags.count_in_cargo === 1 && parsed[1].usage.join() === 'Town,Village', 'parseTypes entities + flags');
const reparsed = G.parseTypes('<types>' + parsed.map((e) => G.typeEntry(e.name, e)).join('\n') + '</types>');
assert(JSON.stringify(reparsed.slice(0, 2)) === JSON.stringify(parsed.slice(0, 2)), 'types.xml round trip');
assert(reparsed[2].flags.count_in_map === 1, 'missing flags get the game defaults');

const lp = C.blankProject();
const akm = Object.assign({}, parsed[0], { nominal: 10, min: 6 });
delete akm.name;
lp.loot.AKM = akm;
lp.overrides.push({ cls: 'AKM', parent: '', section: 'CfgWeapons', addon: '', props: '', spawn: Object.assign(C.spawnDefaults('weapons'), { enabled: false, attach: ['Mag_AKM_30Rnd, 50', 'AK_WoodBttstck'], cargo: [] }) });
lp.server = { hostname: 'My "test" server; x', maxPlayers: '40', disable3rdPerson: '1', serverTimeAcceleration: '4.5', password: '' };
const lr = G.generate(lp, new Map());
const file = (n) => (lr.files.find((f) => f.path === n) || {}).data || '';
const types = G.parseTypes(file('server/types.xml'));
assert(types.length === 1 && types[0].nominal === 10 && types[0].min === 6 && types[0].value.join() === 'Tier3,Tier4', 'loot editor writes types.xml');
const sp = file('server/cfgspawnabletypes.xml');
assert(sp.includes('<type name="AKM">') && sp.includes('<attachments chance="0.50">') && sp.includes('<item name="AK_WoodBttstck" chance="1.00" />'), 'cfgspawnabletypes');
assert(file('server/cfgeconomycore_snippet.xml').includes('type="spawnabletypes"'), 'economycore snippet lists spawnabletypes');
const cfg = file('server/serverDZ_settings.cfg');
assert(cfg.includes('hostname = "My test server x";') && cfg.includes('maxPlayers = 40;') && cfg.includes('disable3rdPerson = 1;') && cfg.includes('serverTimeAcceleration = 4.5;'), 'server cfg lines');
assert(!cfg.includes('password'), 'empty settings are left out');
assert(G.chanceLine('Rag 25%').chance === 0.25 && G.chanceLine('Rag').chance === 1 && !G.chanceLine('two words here'), 'chanceLine');

// spelling check only once a real loot table is loaded
const known = new Set([...C.CLASS_NAMES, ...parsed.map((e) => e.name)].map((n) => n.toLowerCase()));
const sp2 = C.blankProject();
sp2.loadout.enabled = true;
sp2.loadout.items = ['TShirt_Blak'];
assert(G.generate(sp2, new Map(), known).warnings.some((w) => w.includes('TShirt_Blak')), 'unknown class name warning');
assert(!G.generate(sp2, new Map()).warnings.some((w) => w.includes('TShirt_Blak')), 'no spelling warning without a loot table');

// map edits: removed objects run on the server and in players' games
const mp = C.blankProject();
mp.meta.name = 'MapTest';
mp.removals = [{ type: 'Land_Mil_Barracks1', pos: '6560 12.5 2440', radius: 5 }, { type: '', pos: '7000 3000', radius: 40 }, { type: 'bad name', pos: '1 1', radius: 1 }];
const mr = G.generate(mp, new Map());
const mfile = (n) => (mr.pboFiles.find((f) => f.path.endsWith(n)) || {}).data || '';
assert(mr.client, 'map removals need the client');
assert(mfile('MapEdits.c').includes('Remove("Land_Mil_Barracks1", "6560 12.5 2440", 5);') && mfile('MapEdits.c').includes('Clear("7000 0 3000", 40);'), 'MapEdits.c entries');
assert(mfile('MissionGameplay.c').includes('MapTest_MapEdits.Apply();') && mfile('MissionServer.c').includes('MapTest_MapEdits.Apply();'), 'map edits applied on both sides');
assert(mr.errors.some((e) => e.includes('bad name')), 'bad removal class name is an error');
const rj = G.parseRemovals(JSON.stringify({ DeletedObjects: [{ Type: 'Land_Wreck_Volha', Position: [100, 5, 200] }, { Type: 'x y', Position: [1, 2, 3] }] }));
assert(rj.length === 1 && rj[0].pos === '100 5 200', 'removals from DayZ Editor JSON');
const rl = G.parseRemovals('Land_Wreck_Uaz 1200.5 33 4500\nLand_Tree 10 20\nnot a line');
assert(rl.length === 2 && rl[1].pos === '10 0 20', 'removals from text lines');

// modded server: start_server.bat with the mods in load order
const ms = C.blankProject();
ms.meta.name = 'Pack';
ms.items.push(C.makeItem(C.BASES[0], 'Pack_Shirt'));
ms.modded = { enabled: true, port: 2402, cpu: 4, autoRestart: true, scheduled: false, mods: [
  { name: '@CF', id: '1559212036', client: true, on: true }, { name: '@ServerTool', id: '', client: false, on: true }, { name: '@Off', id: '', client: true, on: false }] };
const msr = G.generate(ms, new Map());
const bat = (msr.files.find((f) => f.path === 'server/start_server.bat') || {}).data || '';
assert(bat.includes('-port=2402') && bat.includes('-cpuCount=4') && bat.includes('"-mod=@CF;@Pack" "-servermod=@ServerTool"') && !bat.includes('@Off'), 'start_server.bat mods: ' + bat);
assert(bat.includes('/wait') && bat.includes('goto start') && bat.includes('\r\n'), 'auto restart loop with Windows line ends');
assert(msr.launch === '"-mod=@CF;@Pack" "-servermod=@ServerTool"', 'launch line ' + msr.launch);
ms.modded.mods.push({ name: '@CF', client: true, on: true }, { name: 'No At', client: true, on: true }, { name: '@Pack', client: true, on: true });
const bad = G.generate(ms, new Map()).errors.join(' | ');
assert(bad.includes('(@CF): this folder is in the list twice') && bad.includes('(No At): folder names start with @') && bad.includes("your own mod"), 'modded validation: ' + bad);

// vehicles, airdrops, admin commands, events and economy settings
const vp = C.TEMPLATES['Vehicles, airdrops & admin']();
vp.admin.ids = ['76561198000000001  my main', 'nope'];
vp.vehicles.push({ type: 'OffroadHatchback', pos: '100 200', ori: '0 0 0', parts: 'HatchbackWheel x2\nCarBattery' }, { type: 'bad car', pos: '', parts: '' });
const evText = '<events>\n<event name="VehicleCivilianSedan">\n<nominal>8</nominal>\n<min>5</min>\n<max>11</max>\n<lifetime>300</lifetime>\n<restock>0</restock>\n<active>1</active>\n<children><child type="CivilianSedan"/></children>\n</event>\n<event name="StaticHeliCrash"><nominal>3</nominal><min>1</min><max>3</max></event>\n</events>';
const evs = G.parseEvents(evText);
assert(evs.length === 2 && evs[0].nominal === 8 && evs[0].children.join() === 'CivilianSedan' && evs[1].lifetime === null, 'parseEvents');
let threw = false; try { G.parseEvents('<types/>'); } catch (e) { threw = true; }
assert(threw, 'parseEvents with no events throws');
vp.events = { VehicleCivilianSedan: Object.assign({}, evs[0], { nominal: 20, min: 30, max: 25 }) };
vp.globals.TimeLogout = 'abc';
const vr = G.generate(vp, new Map());
const vfile = (n) => (vr.pboFiles.find((f) => f.path.endsWith(n)) || {}).data || '';
const sfile = (n) => (vr.files.find((f) => f.path === n) || {}).data || '';
const ms5 = vfile('MissionServer.c');
assert(vfile('Vehicles.c').includes('static EntityAI Spawn(') && vfile('Vehicles.c').includes('static bool Preset('), 'Vehicles.c with presets for /car');
assert(ms5.includes('MyServerFun_Vehicles.Spawn("OffroadHatchback", "6620 0 2470", 90, parts0, true);') && ms5.includes('"CarRadiator"'), 'vehicles get the preset parts when none are listed');
assert(ms5.includes('{"HatchbackWheel", "HatchbackWheel", "CarBattery"}'), 'listed parts with x2');
assert(!ms5.includes('bad car'), 'invalid vehicle skipped');
assert(ms5.includes('CallLater(MyServerFun_Airdrop, 2700000, true)') && ms5.includes('names.Insert("Balota airstrip");') && ms5.includes('SetLifetime(2700)'), 'airdrop timer, points, lifetime');
assert(ms5.includes('array<string> admins = {"76561198000000001"};') && ms5.includes('ChatMessageEventTypeID') && ms5.includes('cmd == "car"'), 'admin commands');
vp.admin.commands = { car: false, kick: false };
const ms6 = (G.generate(vp, new Map()).pboFiles.find((f) => f.path.endsWith('MissionServer.c')) || {}).data || '';
assert(!ms6.includes('if (cmd == "car")') && !ms6.includes('if (cmd == "kick" &&') && ms6.includes('if (cmd == "heal")'), 'admin commands can be switched off');
assert(sfile('server/events.xml').includes('<nominal>20</nominal>') && sfile('server/events.xml').includes('<child type="CivilianSedan"/>'), 'events.xml keeps the rest of the event');
assert(sfile('server/cfgeconomycore_snippet.xml').includes('<file name="events.xml" type="events" />'), 'events in the cfgeconomycore snippet');
assert(vr.errors.some((e) => e.includes('TimeLogout')), 'non-number economy setting is an error');
assert(vr.errors.some((e) => e.includes('Vehicle 6 (bad car)')), 'bad vehicle class is an error');
assert(vr.warnings.some((w) => w.includes('"nope"')) && vr.warnings.some((w) => w.includes('min is higher than max')), 'admin id + event warnings: ' + vr.warnings.join(' | '));
vp.globals.TimeLogout = '7.6';
const gx = (G.generate(vp, new Map()).files.find((f) => f.path === 'server/globals_changes.xml') || {}).data || '';
assert(gx.includes('<var name="TimeLogout" type="0" value="8"/>') && gx.includes('<var name="ZombieMaxCount" type="0" value="1500"/>'), 'globals_changes.xml: ' + gx);
const dp = G.dropPoints(['100 200 Field one', '1 2 3 Hill', 'junk', '5,6']);
assert(dp.length === 3 && dp[0].name === 'Field one' && dp[1].z === 3 && dp[1].name === 'Hill' && dp[2].x === 5, 'drop points');

const ed = G.parseEditorExport('SpawnObject("Land_Wall", "1 2 3", "90 0 0");\nSpawnObject( "Land_Tower" , "4.5 6 7", "0 0 0", 1.0);');
assert(ed.length === 2 && ed[1].pos === '4.5 6 7', 'editor import');
console.log(failed ? `${failed} check(s) failed` : 'All checks passed');
process.exit(failed ? 1 : 0);
