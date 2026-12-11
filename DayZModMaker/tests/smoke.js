// Run: node DayZModMaker/tests/smoke.js
// Builds every template, packs the PBO and ZIP, then reads them back and checks the structure.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ctx = { TextEncoder, TextDecoder, console };
ctx.globalThis = ctx;
vm.createContext(ctx);
for (const f of ['pack.js', 'catalog.js', 'generate.js', 'testbuild.js', 'testmenu.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'ui', 'js', f), 'utf8'), ctx, { filename: f });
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

// rocks and trees by model file, size, exact height, nature-only clearing
const mo = C.blankProject();
mo.meta.name = 'Hills';
mo.objects = [
  { type: 'rocks/stone5.p3d', pos: '4510 300.5 10210', ori: '10 5 3', scale: 3, exact: true },
  { type: 'Land_Mil_Barracks1', pos: '4500 0 10200', ori: '45 0 0', scale: 1 },
  { type: 'DZ\\structures\\house.p3d', pos: '1 2 3', ori: '0 0 0' },
];
mo.removals = [{ type: 'DZ\\plants\\tree\\t_piceaabies_3f.p3d', pos: '10 0 20', radius: 2 }, { type: '', what: 'nature', pos: '50 0 60', radius: 30 }];
const mor = G.generate(mo, new Map());
const mofile = (n) => (mor.pboFiles.find((f) => f.path.endsWith(n)) || {}).data || '';
const moCode = mor.pboFiles.map((f) => f.data).join('\n');
assert(moCode.includes('Hills_SpawnObject("DZ\\\\rocks\\\\stone5.p3d", "4510 300.5 10210", "10 5 3", 3, true);'), 'rock placed by model, size and exact height');
assert(moCode.includes('Hills_SpawnObject("Land_Mil_Barracks1", "4500 0 10200", "45 0 0", 1, false);'), 'building placed by class name');
assert(moCode.includes('CreateStaticObjectUsingP3D(') && !moCode.includes('structures\\\\house'), 'models only from rocks and plants');
assert(mor.warnings.concat(mor.errors).some((w) => w.includes('house.p3d')), 'warning for a model DayZ will not place');
assert(mofile('MapEdits.c').includes('RemoveModel("DZ\\\\plants\\\\tree\\\\t_piceaabies_3f.p3d", "10 0 20", 2);') && mofile('MapEdits.c').includes('ClearNature("50 0 60", 30);'), 'model removal and nature clearing');
assert(G.modelOk('DZ\\rocks_bliss\\stone.p3d') && G.modelOk('plants_sakhal/tree.p3d') && !G.modelOk('DZ\\structures\\a.p3d') && G.modelPath('rocks/a.p3d') === 'DZ\\rocks\\a.p3d', 'model path helpers');
const pe = G.parseEditorExport('SpawnObject("DZ\\rocks\\stone5.p3d", "1 2 3", "0 0 0", 2.5);');
assert(pe.length === 1 && Number(pe[0].scale) === 2.5, 'editor import keeps the size');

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
assert(ms5.includes('CallLater(MyServerFun_AirdropTimer, 2700000, true)') && ms5.includes('if (MyServerFun_Live.On("airdrop"))') && ms5.includes('names.Insert("Balota airstrip");') && ms5.includes('SetLifetime(2700)'), 'airdrop timer, points, lifetime');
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

// ---- the in-game Test menu (testmenu.js)
// rough Enforce checks: balanced braces and parentheses, nothing left over from the JS templates
function scriptOk(name, text) {
  const code = text.replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/\/\/.*$/gm, '');
  const n = (ch) => code.split(ch).length - 1;
  assert(n('{') === n('}') && n('(') === n(')'), `${name}: braces ${n('{')}/${n('}')}, parens ${n('(')}/${n(')')}`);
  assert(!/\$\{|undefined|NaN|\[object/.test(text), `${name}: template leftover`);
}
vp.admin.commands = {};
const tr = G.generate(vp, new Map(), null, { ownerIds: ['76561198000000099', 'junk'] });
assert(tr.test && tr.test.name === 'MyServerFun_Test', 'test menu built by default');
const tfile = (n) => (tr.test.pboFiles.find((f) => f.path.endsWith(n)) || {}).data || '';
for (const f of tr.test.pboFiles.filter((x) => /\.(c|cpp|layout)$/.test(x.path))) scriptOk('test ' + f.path, f.data);
for (const f of tr.pboFiles.filter((x) => /\.(c|cpp)$/.test(x.path))) scriptOk('main ' + f.path, f.data);
assert(tfile('config.cpp').includes('requiredAddons[] = {"DZ_Data", "DZ_Scripts", "MyServerFun"};'), 'test mod loads after the main mod');
assert(tr.test.allowed.join() === '76561198000000099,76561198000000001', 'allowed ids: owner + admins, junk dropped: ' + tr.test.allowed.join());
assert(tfile('Server.c').includes('m_Allowed.Insert("76561198000000099");'), 'owner id baked into the server side');
assert(tr.files.some((f) => f.path === '@MyServerFun_Test/README_TEST_MENU.txt') && tr.files.some((f) => f.path === 'source/MyServerFun_Test/gui/MyServerFun_Test_menu.layout'), 'test mod files in the build');
const live = tr.pboFiles.find((f) => f.path === 'scripts/3_Game/MyServerFun/Live.c');
assert(live && live.data.includes('class MyServerFun_Live'), 'Live.c switches in the main mod');
// every switch the menu offers is checked somewhere in the main mod, and every "Run now" method exists
const mainCode = tr.pboFiles.map((f) => f.data).join('\n');
const keys = [...tfile('Server.c').matchAll(/MyServerFun_Live\.On\("(\w+)"\)/g)].map((m) => m[1]);
assert(keys.length >= 2 && keys.every((k) => mainCode.includes(`MyServerFun_Live.On("${k}")`)), 'menu switches match the main mod: ' + keys.join());
const calls = [...tfile('MissionServer.c').matchAll(/ms\.(\w+)\(/g)].map((m) => m[1]);
assert(calls.includes('MyServerFun_Airdrop') && calls.every((c) => mainCode.includes(`void ${c}(`)), 'run-now calls exist: ' + calls.join());
assert(tfile('Menu.c').includes('Go to Balota airstrip') || tfile('Menu.c').includes('drop point Balota airstrip'), 'teleport places from the project');
assert(tfile('Server.c').includes('if (type == "OffroadHatchback")'), 'spawned vehicles get their parts');
const off = JSON.parse(JSON.stringify(vp)); off.testMenu = { enabled: false };
assert(!G.generate(off, new Map()).test, 'test menu can be switched off');
// a server-only mod keeps running server-only, even with the switches in 3_Game
const so = C.TEMPLATES['Blank mod'](); so.features.joinLeave = true;
const sr = G.generate(so, new Map());
assert(!sr.client && sr.pboFiles.some((f) => f.path.endsWith('/Live.c')) && sr.test, 'server-only mod with switches stays server-only');
assert(sr.test.pboFiles.find((f) => f.path.endsWith('Data.c')).data.includes('ApplyFlags'), 'game side follows the switches');
const bare = C.TEMPLATES['Blank mod']();
const br = G.generate(bare, new Map());
assert(!br.pboFiles.some((f) => f.path.endsWith('/Live.c')) && !br.test.pboFiles.find((f) => f.path.endsWith('Data.c')).data.includes('_Live'), 'no switches when nothing to switch');
assert(br.warnings.every((w) => !w.startsWith('Test menu')), 'no test menu warning in the browser');
assert(G.generate(bare, new Map(), null, { ownerIds: [] }).warnings.some((w) => w.startsWith('Test menu')), 'warning when the desktop app found no Steam ID');
// the Build and Edit item tabs
const tb = (n) => (tr.test.pboFiles.find((f) => f.path === n) || {}).data || '';
const buildC = tb('scripts/4_World/MyServerFun_Test/Build.c');
const builderC = tb('scripts/5_Mission/MyServerFun_Test/Builder.c');
assert(buildC.includes('class MyServerFun_Test_Build') && buildC.includes('"$profile:MyServerFun_Test/changes.json"') && buildC.includes('"$profile:MyServerFun_Test/imported.json"'), 'Build.c saves the in-game changes');
assert(builderC.includes('class MyServerFun_Test_Builder') && builderC.includes('class MyServerFun_Test_BuildTab') && builderC.includes('class MyServerFun_Test_EditTab'), 'Builder.c has the ghost, the Build tab and the Edit item tab');
assert(builderC.includes('Scan("DZ\\\\rocks_bliss", 6, 0);') && builderC.includes('Scan("DZ\\\\plants_sakhal", 7, 0);'), 'rocks and trees of every map');
assert(tfile('_menu.layout').includes('text "Build"') && tfile('_menu.layout').includes('text "Edit item"'), 'Build and Edit item tabs in the menu');
assert(tfile('Menu.c').includes('[Livonia]') && tfile('Menu.c').includes('[Sakhal]'), 'catalog tags items from Livonia and Sakhal');
assert(tfile('Server.c').includes('m_Build.Command(this, player, a);') && tfile('Server.c').includes('m_Build.Edit(this, player, a);'), 'server passes build and edit commands on');
assert(tfile('Gameplay.c').includes('MyServerFun_Test_Builder.Get().Update('), 'the ghost follows your aim every frame');
// objects the main mod places are known to the Build tab, so they can be moved
const vo = JSON.parse(JSON.stringify(vp));
vo.objects = [{ type: 'Land_Mil_Barracks1', pos: '4500 0 10200', ori: '45 0 0' }, { type: 'bad name', pos: '1 2 3' }, { type: 'rocks\\stone5.p3d', pos: '4510 300.5 10210', ori: '10 5 3', scale: 3, exact: true }];
const vor = G.generate(vo, new Map(), null, { ownerIds: ['76561198000000099'] });
const vb = vor.test.pboFiles.find((f) => f.path.endsWith('/Build.c')).data;
assert(vb.includes('Add(0, "Land_Mil_Barracks1", "4500 0 10200", "45 0 0", 1, false);') && vb.includes('Add(2, "DZ\\\\rocks\\\\stone5.p3d", "4510 300.5 10210", "10 5 3", 3, true);') && !vb.includes('bad name'), 'adopted objects keep their rows in the mod');
const textures = JSON.parse(JSON.stringify(vp));
textures.assets = [{ path: 'data/hoodie_camo_co.paa', name: 'hoodie_camo_co.paa', size: 10 }];
const tx = G.generate(textures, new Map(), null, { ownerIds: ['76561198000000099'] });
assert(tx.test.pboFiles.find((f) => f.path.endsWith('/Builder.c')).data.includes('hoodie_camo_co.paa'), 'mod textures offered in Edit item');
// adding the in-game save file (changes.json) to a project
const TB = ctx.DZTestBuild;
const mp2 = C.TEMPLATES['Clothing pack (retextures)']();
const own = mp2.items[0].cls;
mp2.objects = [{ type: 'Land_A', pos: '1 0 1', ori: '0 0 0' }, { type: 'Land_B', pos: '2 0 2', ori: '0 0 0' }, { type: 'Land_C', pos: '3 0 3', ori: '0 0 0' }];
const save = {
  version: 1, mod: G.modId(mp2), session: 's1', seq: 7, world: 'chernarusplus', saved: '2026-12-10 14:00:00',
  objects: [
    { id: 5, src: -1, type: 'DZ\\rocks\\stone5.p3d', pos: '4510.00 300.50 10210.00', ypr: '10.00 5.00 3.00', scale: 3.4 },
    { id: 0, src: 2, type: 'Land_C', pos: '30.00 1.00 30.00', ypr: '90.00 0.00 0.00', scale: 1 },
  ],
  deleted: [0],
  removed: [{ id: 1, seq: 3, type: 'Land_Wreck_Volha', what: '', pos: '100.00 5.00 200.00', radius: 0.5 }, { id: 2, seq: 4, type: '', what: 'nature', pos: '50.00 0.00 60.00', radius: 30 }],
  edits: [
    { id: 3, seq: 5, cls: own, parent: 'Hoodie_ColorBase', section: 'CfgVehicles', addon: 'DZ_Characters_Tops', key: 'weight', value: '1200' },
    { id: 4, seq: 5, cls: own, parent: 'Hoodie_ColorBase', section: 'CfgVehicles', addon: '-', key: 'hiddenSelectionsTextures[]', value: `{"${G.modId(mp2)}\\data\\a_co.paa","#(argb,8,8,3)color(0.6,0.05,0.05,1,CO)"}` },
    { id: 6, seq: 6, cls: own, parent: '-', section: 'CfgVehicles', addon: '-', key: 'varStackMax', value: '5' },
    { id: 7, seq: 6, cls: 'AKM', parent: 'Rifle_Base', section: 'CfgWeapons', addon: 'DZ_Weapons_Firearms_AKM', key: 'weight', value: '2500' },
    { id: 8, seq: 6, cls: 'AKM', parent: 'Rifle_Base', section: 'CfgWeapons', addon: 'DZ_Weapons_Firearms_AKM', key: 'itemSize[]', value: '{4,2}' },
    { id: 9, seq: 6, cls: 'AKM', parent: 'Rifle_Base', section: 'CfgWeapons', addon: '-', key: 'weight', value: '2600' },
  ],
};
const newOv = () => ({ cls: '', parent: '', section: 'CfgVehicles', addon: '', props: '', spawn: { enabled: false } });
const mres = TB.mergeChanges(mp2, save, { mod: G.modId(mp2), newOverride: newOv });
assert(mres.ok && mres.count === 11, 'changes merged: ' + mres.count + ' ' + mres.why);
assert(mp2.objects.length === 3 && mp2.objects[0].type === 'Land_B' && mp2.objects[1].pos === '30 1 30' && mp2.objects[1].ori === '90 0 0', 'moved and deleted rows');
assert(mp2.objects[2].type === 'DZ\\rocks\\stone5.p3d' && mp2.objects[2].pos === '4510 300.5 10210' && mp2.objects[2].scale === 3.4 && mp2.objects[2].exact === true, 'new rock row');
assert(JSON.stringify(mres.done) === JSON.stringify({ session: 's1', seq: 7, ids: [5], rows: [2], remap: [-1, 0, 1] }), 'answer for the server: ' + JSON.stringify(mres.done));
assert(mp2.removals.length === 2 && mp2.removals[0].type === 'Land_Wreck_Volha' && mp2.removals[1].what === 'nature' && mp2.removals[1].radius === 30, 'removals added');
const it0 = mp2.items[0];
assert(it0.weight === '1200' && it0.textures[0] === 'data/a_co.paa' && it0.textures[1].startsWith('#(argb') && /varStackMax = 5;/.test(it0.extra), 'own item edited');
const akm2 = mp2.overrides.find((o) => o.cls === 'AKM');
assert(akm2 && akm2.section === 'CfgWeapons' && akm2.parent === 'Rifle_Base' && akm2.addon === 'DZ_Weapons_Firearms_AKM' && akm2.props === 'weight = 2600;\nitemSize[] = {4,2};', 'vanilla change: ' + JSON.stringify(akm2 && akm2.props));
const mcfg = G.generate(mp2, new Map()).pboFiles.find((f) => f.path === 'config.cpp').data;
assert(mcfg.includes('class AKM: Rifle_Base') && mcfg.includes('weight = 2600;') && mcfg.includes('"DZ_Weapons_Firearms_AKM"') && mcfg.includes('varStackMax = 5;'), 'merged changes reach config.cpp');
assert(TB.mergeChanges(mp2, save, { mod: G.modId(mp2), newOverride: newOv, last: { session: 's1', seq: 7 } }).count === 0, 'the same save is not added twice');
assert(!TB.mergeChanges(mp2, Object.assign({}, save, { mod: 'Other' }), { mod: G.modId(mp2), newOverride: newOv }).ok, 'another mod\'s save file is refused');
assert(TB.setLine('a = 1;\nweight = 3;', 'weight', '4') === 'a = 1;\nweight = 4;' && TB.setLine('', 'itemSize[]', '{1,2}') === 'itemSize[] = {1,2};', 'config line helper');
// a value set in extra config replaces the one made from the fields
const dup = C.TEMPLATES['Clothing pack (retextures)']();
dup.items[0].weight = '500';
dup.items[0].extra = 'weight = 900;';
const dcfg = G.generate(dup, new Map()).pboFiles.find((f) => f.path === 'config.cpp').data;
assert(dcfg.includes('weight = 900;') && !dcfg.includes('weight = 500;'), 'extra config wins over the fields');
const D = ctx.DZTest;
assert(D.rpcBase('A') !== D.rpcBase('B') && D.rpcBase('A') === D.rpcBase('A'), 'rpc ids per mod');

// ---- found in a full error review: keep them from coming back
// the Test menu's "Save to mod" message: the fields the game sends, the count the server waits for, and SetValue's parameters agree
{
  const code = tr.test.pboFiles.filter((f) => /\.c$/.test(f.path)).map((f) => f.data).join('\n');
  const send = /_Data\.Send\("edit", "set\|"([^;]*)\);/.exec(code);
  const sent = send ? 2 + (send[1].match(/"\|"/g) || []).length : 0; // "set", the first field, then one per separator
  const recv = /what == "set" && a\.Count\(\) >= (\d+)\)\s*SetValue\(([^;]*)\);/.exec(code);
  const decl = /void SetValue\(([^)]*)\)/.exec(code);
  const args = recv ? recv[2].split(',').length : -1;
  const params = decl ? decl[1].split(',').length : -2;
  assert(sent === 7 && recv && +recv[1] === sent && recv[2].includes(`a[${sent - 1}]`) && args === params,
    `"Save to mod" message: the game sends ${sent} fields, the server waits for ${recv && recv[1]}, SetValue gets ${args} of ${params}`);
}
// mod names that are script words, or DayZ's own DZ_ prefix
assert(G.modId({ meta: { name: 'class' } }) === 'classMod' && G.modId({ meta: { name: 'DZ_Data' } }) === 'MyDZ_Data', 'reserved mod names: ' + G.modId({ meta: { name: 'class' } }));
// globals_changes.xml is one well-formed <variables> block
assert(/^<!--[\s\S]*?-->\n<variables>\n(\t<var name="\w+" type="[01]" value="[\d.]+"\/>\n)+<\/variables>\n$/.test(gx), 'globals_changes.xml is well-formed: ' + gx);
// class names that would break config.cpp are errors, not a broken build
{
  const bad = C.TEMPLATES['Clothing pack (retextures)']();
  bad.overrides = [{ cls: 'AK-M', parent: 'Rifle Base', section: 'CfgWeapons', addon: 'DZ_Weapons_Firearms_AKM', props: 'weight = 1;' }];
  bad.items[0].custom = true;
  bad.items[0].base = 'Hoodie ColorBase';
  const be = G.generate(bad, new Map()).errors.join(' | ');
  assert(be.includes('AK-M: class names') && be.includes('AK-M: the parent class') && be.includes('the class it\'s based on'), 'bad class names are errors: ' + be);
  bad.modded = Object.assign({}, bad.modded, { enabled: true });
  bad.world = Object.assign({}, bad.world, { mission: 'my map & more' });
  assert(G.generate(bad, new Map()).errors.some((e) => e.includes('mission folder')), 'a mission folder name the server can\'t use is an error');
}
// text people type can't break the scripts or files: quotes, backslashes, |, tags and new lines
{
  const nasty = 'say "hi" \\ back | pipe; <b>&</b>\nnext line\r\nlast line';
  const np = C.TEMPLATES['Vehicles, airdrops & admin']();
  np.meta.author = nasty; np.meta.description = nasty;
  np.items.push(Object.assign(C.makeItem(C.BASES[0], 'MyServerFun_Shirt'), { displayName: nasty, description: nasty }));
  Object.assign(np.features, { welcome: { enabled: true, title: nasty, text: nasty, seconds: 10 }, broadcast: { enabled: true, minutes: 20, title: nasty, messages: [nasty] } });
  np.features.zones = { enabled: true, god: true, message: true, clearAI: false, list: [{ name: nasty, pos: '3700 5985', radius: 150 }] };
  np.features.airdrop.message = nasty;
  np.server = Object.assign({}, np.server, { hostname: nasty });
  const nr = G.generate(np, new Map(), null, { ownerIds: ['76561198000000099'] });
  assert(nr.errors.length === 0, 'odd text is allowed: ' + nr.errors.join(' | '));
  for (const f of [...nr.pboFiles, ...nr.test.pboFiles, ...nr.files]) {
    if (typeof f.data !== 'string' || /\.txt$/.test(f.path)) continue; // READMEs can keep the description's lines
    // a new line typed in a text box never starts a line of its own in a generated file
    assert(!/^(next line|last line)/m.test(f.data), `odd text leaks a raw new line into ${f.path}`);
    if (/\.c$/.test(f.path)) scriptOk('odd text ' + f.path, f.data);
  }
  const ncfg = nr.pboFiles.find((f) => f.path === 'config.cpp').data;
  assert(ncfg.includes('displayName = "say ""hi"" \\ back | pipe; <b>&</b> next line last line";'), 'config.cpp strings double their quotes');
  const nms = nr.pboFiles.find((f) => f.path.endsWith('5_Mission/MyServerFun/MissionServer.c')).data;
  assert(nms.includes('names.Insert("say \\"hi\\" \\\\ back | pipe; <b>&</b>\\nnext line\\nlast line");'), 'script strings escape quotes, backslashes and new lines');
  assert((nr.files.find((f) => f.path === 'server/serverDZ_settings.cfg') || {}).data.includes('hostname = "say hi \\ back | pipe <b>&</b>next linelast line";'), 'serverDZ.cfg text loses quotes, ; and new lines');
}
console.log(failed ? `${failed} check(s) failed` : 'All checks passed');
process.exit(failed ? 1 : 0);
