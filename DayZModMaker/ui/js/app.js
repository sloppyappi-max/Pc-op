// DayZ Mod Maker UI
(function () {
  'use strict';
  const C = window.DZCatalog, G = window.DZGen, K = window.DZPack;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const STORE = 'dzmm.project.v1', STORE_ASSETS = 'dzmm.assets.v1';
  const assets = new Map(); // asset path -> Uint8Array
  const ui = { sec: 'mod', item: 0, ov: 0, rec: 0, file: '' };
  const STORE_DOC = 'dzmm.doc.v1';
  let P = load();
  let last = null;

  // ------------------------------------------------------------ desktop bridge
  // Inside DayZModMaker.exe the page talks to Windows through WebView2 messages.
  const WV = window.chrome && window.chrome.webview;
  const DESKTOP = !!WV;
  const pending = new Map();
  let rpcId = 0;
  function call(cmd, args) {
    return new Promise((resolve, reject) => {
      const id = ++rpcId;
      pending.set(id, { resolve, reject });
      WV.postMessage({ id, cmd, args: args || {} });
    });
  }
  if (DESKTOP) {
    WV.addEventListener('message', (e) => {
      const m = e.data || {};
      if (m.id && pending.has(m.id)) {
        const p = pending.get(m.id);
        pending.delete(m.id);
        if (m.ok) p.resolve(m.result); else p.reject(new Error(m.error || 'Something went wrong'));
      } else if (m.event === 'saveAndClose') {
        saveProject(false).then((ok) => { if (ok) call('app.close'); });
      }
    });
  }
  // runs a desktop action, shows its error as a message instead of failing silently
  async function act(fn) {
    try { return await fn(); } catch (err) { notify(err.message, 'e'); return null; }
  }
  const doc = loadDoc(); // { path, dirty } of the open project file
  function loadDoc() { try { return Object.assign({ path: null, dirty: false }, JSON.parse(localStorage.getItem(STORE_DOC) || '{}')); } catch (e) { return { path: null, dirty: false }; } }
  function setDoc(path, dirty) {
    if (path !== undefined) doc.path = path;
    doc.dirty = dirty;
    try { localStorage.setItem(STORE_DOC, JSON.stringify(doc)); } catch (e) { /* ignore */ }
    updateTitle();
  }
  function fileName(p) { return p ? p.split(/[\\/]/).pop() : ''; }
  function updateTitle() {
    const name = doc.path ? fileName(doc.path).replace(/\.dzmod\.json$|\.json$/i, '') : (P.meta.name || 'Untitled') + ' (not saved)';
    if (DESKTOP) call('app.state', { title: name, dirty: doc.dirty }).catch(() => {});
    else document.title = (doc.dirty ? '● ' : '') + name + ' – DayZ Mod Maker';
  }
  let paths = null;   // DayZ / server / tools folders (desktop)
  let built = null;   // last build written to disk (desktop): { dir, mod, client, at }
  let logs = null;    // last log read (desktop)
  const actionLog = []; // messages from install / sign / launch
  function notify(text, kind) {
    actionLog.unshift({ text, kind: kind || 'ok', at: new Date().toLocaleTimeString() });
    actionLog.length = Math.min(actionLog.length, 40);
    if (kind === 'e') toast(text);
    const box = $('#actionLog');
    if (box) box.innerHTML = actionLogHtml();
  }
  function actionLogHtml() {
    return actionLog.length ? actionLog.map((m) => `<div class="msg ${m.kind}"><small class="hint">${esc(m.at)}</small> ${esc(m.text)}</div>`).join('') : '<p class="hint">Results of each step show here.</p>';
  }
  async function ask(text) {
    if (DESKTOP) return act(() => call('ui.ask', { text }));
    return confirm(text);
  }

  // ------------------------------------------------------------ storage
  function migrate(p) {
    const b = C.blankProject();
    const out = Object.assign(b, p);
    out.meta = Object.assign(C.blankProject().meta, p.meta);
    out.features = Object.assign(C.blankProject().features, p.features);
    out.features.welcome = Object.assign(C.blankProject().features.welcome, (p.features || {}).welcome);
    out.features.broadcast = Object.assign(C.blankProject().features.broadcast, (p.features || {}).broadcast);
    out.loadout = Object.assign(C.blankProject().loadout, p.loadout);
    out.scripts = Object.assign(C.blankProject().scripts, p.scripts);
    for (const k of ['items', 'overrides', 'recipes', 'objects', 'assets']) if (!Array.isArray(out[k])) out[k] = [];
    return out;
  }
  function load() {
    try {
      const s = localStorage.getItem(STORE);
      if (s) {
        const p = migrate(JSON.parse(s));
        const a = JSON.parse(localStorage.getItem(STORE_ASSETS) || '{}');
        for (const [k, v] of Object.entries(a)) assets.set(k, fromB64(v));
        p.assets = p.assets.filter((x) => assets.has(x.path));
        return p;
      }
    } catch (e) { /* storage unavailable */ }
    return C.TEMPLATES['Blank mod']();
  }
  let saveTimer = 0;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        localStorage.setItem(STORE, JSON.stringify(P));
        let total = 0;
        const a = {};
        for (const [k, v] of assets) { total += v.length; if (total < 3e6) a[k] = toB64(v); }
        localStorage.setItem(STORE_ASSETS, JSON.stringify(a));
      } catch (e) { /* full or blocked: the Save project button still works */ }
    }, 300);
  }
  function toB64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
  function fromB64(b) { const s = atob(b); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }

  function projectJson() {
    const a = {};
    for (const x of P.assets) if (assets.has(x.path)) a[x.path] = toB64(assets.get(x.path));
    return JSON.stringify({ app: 'DayZ Mod Maker', project: P, assetData: a }, null, 1);
  }
  function openProject(text, path) {
    const j = JSON.parse(text);
    const p = migrate(j.project || j);
    assets.clear();
    for (const [k, v] of Object.entries(j.assetData || {})) assets.set(k, fromB64(v));
    P = p;
    built = null;
    Object.assign(ui, { item: 0, ov: 0, rec: 0, sec: 'mod' });
    setDoc(path || null, false);
    renderAll();
    toast('Opened ' + (fileName(path) || 'project'));
  }

  // ------------------------------------------------------------ paths
  function getPath(o, k) { return k.split('.').reduce((a, x) => (a == null ? a : a[x]), o); }
  function setPath(o, k, v) {
    const ks = k.split('.');
    const leaf = ks.pop();
    const t = ks.reduce((a, x) => a[x], o);
    t[leaf] = v;
  }

  // ------------------------------------------------------------ widgets
  function fld(label, key, val, o = {}) {
    const a = `data-k="${key}" ${o.rl ? 'data-rl="1"' : ''} ${o.list ? `list="${o.list}"` : ''} placeholder="${esc(o.ph || '')}" ${o.on ? `data-on="${o.on}"` : ''}`;
    const input = o.area
      ? `<textarea ${a} ${o.mono ? 'class="mono" spellcheck="false"' : ''}>${esc(val)}</textarea>`
      : `<input type="${o.num ? 'number' : 'text'}" ${o.num ? 'step="any"' : ''} ${a} value="${esc(val)}" spellcheck="false">`;
    return `<label class="field ${o.wide ? 'wide' : ''}"><span>${label}</span>${input}${o.hint ? `<small class="hint">${o.hint}</small>` : ''}</label>`;
  }
  function chk(key, val, title, sub, rr) {
    return `<label class="check"><input type="checkbox" data-k="${key}" data-t="bool" ${val ? 'checked' : ''} ${rr ? 'data-rr="1"' : ''}><span><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span></label>`;
  }
  function sel(label, key, val, options, o = {}) {
    const opts = options.map((x) => (Array.isArray(x) ? x : [x, x])).map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(l)}</option>`).join('');
    return `<label class="field ${o.wide ? 'wide' : ''}"><span>${label}</span><select data-k="${key}" ${o.rr ? 'data-rr="1"' : ''} ${o.rl ? 'data-rl="1"' : ''}>${opts}</select>${o.hint ? `<small class="hint">${o.hint}</small>` : ''}</label>`;
  }
  function chips(key, arr, options) {
    return `<div class="chips">${options.map((v) => `<label><input type="checkbox" data-k="${key}" data-t="set" data-v="${esc(v)}" ${(arr || []).includes(v) ? 'checked' : ''}>${esc(v)}</label>`).join('')}</div>`;
  }
  function linesArea(label, key, arr, o = {}) {
    return `<label class="field wide"><span>${label}</span><textarea data-k="${key}" data-t="lines" ${o.mono ? 'class="mono" style="min-height:150px"' : ''} placeholder="${esc(o.ph || '')}" spellcheck="false">${esc((arr || []).join('\n'))}</textarea>${o.hint ? `<small class="hint">${o.hint}</small>` : ''}</label>`;
  }
  const head = (title, text) => `<header><h1>${title}</h1>${text ? `<p>${text}</p>` : ''}</header>`;
  const empty = (title, text, btn) => `<div class="empty"><b>${title}</b><p>${text}</p>${btn}</div>`;

  function spawnEd(prefix, s, title) {
    return `<div class="card"><h3>Loot spawns (types.xml)</h3>
      ${chk(prefix + '.enabled', s.enabled, title || 'Spawn as loot on the map', 'Writes an entry in server/types.xml. Instructions to add it to your server are in README.txt.', true)}
      ${s.enabled ? `<div class="grid">
        ${fld('How many on the map', prefix + '.nominal', s.nominal, { num: 1, hint: 'nominal' })}
        ${fld('Respawn when fewer than', prefix + '.min', s.min, { num: 1, hint: 'min' })}
        ${fld('Stays on the ground (seconds)', prefix + '.lifetime', s.lifetime, { num: 1, hint: '14400 = 4 hours' })}
        ${fld('Restock delay (seconds)', prefix + '.restock', s.restock, { num: 1 })}
        ${fld('Min quantity %', prefix + '.quantmin', s.quantmin, { num: 1, hint: '-1 = default' })}
        ${fld('Max quantity %', prefix + '.quantmax', s.quantmax, { num: 1, hint: '-1 = default' })}
        ${sel('Loot category', prefix + '.category', s.category, C.CATEGORIES)}
        ${fld('Priority (cost)', prefix + '.cost', s.cost, { num: 1 })}
      </div>
      <p class="hint" style="margin-top:12px">Where it spawns</p>${chips(prefix + '.usage', s.usage, C.USAGES)}
      <p class="hint" style="margin-top:12px">Map tier (Tier1 = coast, Tier4 = far north-west). None ticked = any tier.</p>${chips(prefix + '.value', s.value, C.VALUES)}` : ''}
    </div>`;
  }

  // ------------------------------------------------------------ sections
  const SECTIONS = [
    ['mod', 'Mod details', () => ''],
    ['items', 'New items', () => P.items.length],
    ['tweaks', 'Change vanilla', () => P.overrides.length],
    ['crafting', 'Crafting', () => P.recipes.length],
    ['loadout', 'Spawn loadout', () => (P.loadout.enabled ? 'on' : '')],
    ['gameplay', 'Gameplay & server', () => { const f = P.features; const n = [f.noStamina, f.noVitals, f.killfeed, f.weather !== 'dynamic', f.welcome.enabled, f.broadcast.enabled].filter(Boolean).length; return n || ''; }],
    ['world', 'World objects', () => P.objects.length],
    ['scripts', 'Custom code', () => ['game', 'world', 'mission'].filter((k) => P.scripts[k].trim()).length || ''],
    ['assets', 'Files & textures', () => P.assets.length],
    ['build', 'Build & export', () => (last && last.errors.length ? '!' : '')],
    ['test', 'Test in DayZ', () => (paths && !(paths.dayz.ok && paths.server.ok) ? '!' : '')],
  ];

  const R = {};

  R.mod = () => `${head('Make a DayZ mod', 'Fill in the parts you want and leave the rest empty. The right-hand panel shows the real mod files as you go. When you\'re done, click <b>Build mod</b> to get a ready-to-use @mod folder with a packed .pbo' + (DESKTOP ? ', then test it in DayZ from the <b>Test in DayZ</b> page.' : '.'))}
    <div class="card"><h3>Your mod</h3><div class="grid two">
      ${fld('Mod name', 'meta.name', P.meta.name, { hint: 'Letters, numbers and _ only. Used as the folder and class prefix.', on: 'name' })}
      ${fld('Author', 'meta.author', P.meta.author)}
      ${fld('Version', 'meta.version', P.meta.version)}
      ${fld('Description', 'meta.description', P.meta.description, { area: 1, wide: 1 })}
    </div></div>
    <div class="card"><h3>What do you want your mod to do?</h3><div class="grid two">
      ${[['items', 'Add new items', 'Clothing, backpacks, weapons, food, tools and containers with your own names, stats and textures.'],
        ['tweaks', 'Change vanilla items', 'Stack sizes, weights, cargo sizes or how much of something spawns.'],
        ['crafting', 'Add crafting recipes', 'Combine two items to make something new.'],
        ['loadout', 'Spawn loadout', 'Choose exactly what fresh spawns start with.'],
        ['gameplay', 'Gameplay & server', 'Unlimited stamina, no hunger, kill feed, welcome messages, locked weather.'],
        ['world', 'Build on the map', 'Place buildings, walls and props. Paste from DayZ Editor.'],
        ['scripts', 'Anything else', 'Write your own Enforce Script with ready-made starting points.']]
        .map(([s, t, d]) => `<button class="it" data-act="go" data-v="${s}" style="text-align:left"><b>${t}</b><br><small class="hint">${d}</small></button>`).join('')}
    </div></div>
    <div class="card"><h3>Advanced</h3>
      <p class="hint">Addons your mod loads after (worked out from your items): <code>${esc(G.requiredAddons(P).join(', '))}</code></p>
      <div class="grid two">${fld('Extra required addons', 'meta.extraAddons', P.meta.extraAddons, { ph: 'e.g. DZ_Vehicles_Wheeled, CF', hint: 'Other mods or vanilla addons yours depends on, comma separated.' })}</div>
    </div>
    ${DESKTOP ? '<div class="card"><h3>Recent projects</h3><div id="recent" class="list" style="position:static;max-height:none"></div></div>' : ''}`;

  function baseSelect(it, i) {
    const groups = {};
    C.BASES.forEach((b) => { (groups[b.group] = groups[b.group] || []).push(b); });
    const opts = Object.entries(groups).map(([g, bs]) => `<optgroup label="${esc(g)}">${bs.map((b) => `<option value="${b.base}" ${!it.custom && it.base === b.base ? 'selected' : ''}>${esc(b.label)} (${b.base})</option>`).join('')}</optgroup>`).join('');
    return `<label class="field wide"><span>Based on</span><select data-on="base" data-i="${i}">${opts}<option value="__custom" ${it.custom ? 'selected' : ''}>Other vanilla or modded class (type it)…</option></select>
      <small class="hint">Your item copies the model and behaviour of this item, then you change what you want.</small></label>`;
  }

  R.items = () => {
    const h = head('New items', 'Every new item copies an existing one (its model and how it works) and changes its name, stats, textures and loot spawns.');
    if (!P.items.length) return h + empty('No items yet', 'Add your first item: a retextured hoodie, a bigger backpack, a new food…', '<button class="primary" data-act="add-item">Add an item</button>');
    ui.item = Math.min(ui.item, P.items.length - 1);
    const i = ui.item, it = P.items[i], k = `items.${i}`;
    const food = it.kind === 'food' || it.kind === 'drink';
    return h + `<div class="split"><div class="list" id="list">${itemList()}</div><div>
      <div class="card"><h3>Basics</h3><div class="grid two">
        ${baseSelect(it, i)}
        ${it.custom ? `${fld('Base class', k + '.base', it.base, { ph: 'e.g. Raincoat_ColorBase', rl: 1 })}
          ${sel('Config section', k + '.section', it.section, C.SECTIONS, { hint: 'Weapons use CfgWeapons, magazines/ammo CfgMagazines, everything else CfgVehicles.' })}
          ${fld('Comes from addon', k + '.addon', it.addon, { ph: 'e.g. DZ_Characters_Tops', hint: 'The CfgPatches name of the vanilla/mod addon that defines the base class.' })}
          ${sel('Kind of item', k + '.kind', it.kind, C.KINDS, { rr: 1 })}` : ''}
        ${fld('Class name', k + '.cls', it.cls, { rl: 1, hint: 'Unique ID used in types.xml, loadouts and admin tools.' })}
        ${fld('Name in game', k + '.displayName', it.displayName, { rl: 1, ph: 'Camo Hoodie' })}
        ${fld('Description', k + '.description', it.description, { area: 1, wide: 1 })}
      </div></div>
      <div class="card"><h3>Stats</h3><p class="hint">Leave a box empty to keep the base item's value.</p><div class="grid">
        ${fld('Weight (grams)', k + '.weight', it.weight, { num: 1 })}
        ${fld('Inventory width', k + '.sizeW', it.sizeW, { num: 1 })}
        ${fld('Inventory height', k + '.sizeH', it.sizeH, { num: 1 })}
        ${fld('Storage width (cargo)', k + '.cargoW', it.cargoW, { num: 1, hint: 'For bags, clothes, containers' })}
        ${fld('Storage height (cargo)', k + '.cargoH', it.cargoH, { num: 1 })}
        ${fld('Health (hitpoints)', k + '.health', it.health, { num: 1 })}
        ${it.kind === 'clothing' || it.kind === 'backpack' ? fld('Warmth (heat isolation 0-1)', k + '.heat', it.heat, { num: 1 }) : ''}
        ${fld('Max quantity / stack', k + '.quantMax', it.quantMax, { num: 1, hint: 'Ammo, rags, liquids…' })}
      </div>${num(it.quantMax) ? chk(k + '.stackable', it.stackable, 'Can be split into smaller stacks') : ''}</div>
      ${food ? `<div class="card"><h3>Food values (per full item)</h3><div class="grid">
        ${fld('Energy (kcal)', k + '.nutrition.energy', it.nutrition.energy, { num: 1 })}
        ${fld('Water (ml)', k + '.nutrition.water', it.nutrition.water, { num: 1 })}
        ${fld('Stomach fill', k + '.nutrition.fullness', it.nutrition.fullness, { num: 1, hint: 'Higher fills you up faster' })}
        ${fld('Toxicity', k + '.nutrition.toxicity', it.nutrition.toxicity, { num: 1, hint: '0 = safe' })}
      </div></div>` : ''}
      <div class="card"><h3>Textures</h3>
        <p class="hint">One box per texture slot of the base model. Upload .paa files on <b>Files &amp; textures</b> and pick them here. Vanilla textures work too, like <code>dz\\characters\\tops\\data\\hoodie_black_co.paa</code>.</p>
        <div class="grid two">${(it.textures || []).map((t, n) => fld('Slot ' + (n + 1), `${k}.textures.${n}`, t, { list: 'assetList', ph: 'data/my_texture_co.paa' })).join('')}</div>
        <div class="row" style="margin-top:10px"><button class="small" data-act="tex-add">Add slot</button><button class="small" data-act="tex-del" ${!(it.textures || []).length ? 'disabled' : ''}>Remove slot</button><button class="small" data-act="tex-fill">Copy slot 1 to all</button></div>
      </div>
      ${spawnEd(k + '.spawn', it.spawn)}
      <div class="card"><h3>Extra config lines</h3>
        ${fld('Anything else for this class (raw config.cpp)', k + '.extra', it.extra, { area: 1, mono: 1, wide: 1, ph: 'repairableWithKits[] = {5, 2};\nrepairCosts[] = {30, 25};\ninventorySlot[] = {"Body"};' })}
      </div>
      <div class="row"><button data-act="dup-item">Duplicate item</button><button class="danger" data-act="del-item">Delete item</button></div>
    </div></div>`;
  };
  function num(v) { return v === '' || v == null ? null : Number(v); }
  function itemList() {
    return P.items.map((it, n) => `<button class="it" data-act="sel-item" data-v="${n}" aria-current="${n === ui.item}">${esc(it.displayName || it.cls || 'New item')}<small>${esc(it.cls)} · ${esc(it.base)}</small></button>`).join('') + '<button data-act="add-item">+ Add item</button>';
  }

  R.tweaks = () => {
    const h = head('Change vanilla items', 'Change config values of items already in the game (stack size, weight, cargo), or how often they spawn as loot.');
    if (!P.overrides.length) return h + empty('Nothing changed yet', 'Pick a vanilla item by its class name, then change its config or its loot settings.', '<button class="primary" data-act="add-ov">Change a vanilla item</button>');
    ui.ov = Math.min(ui.ov, P.overrides.length - 1);
    const i = ui.ov, o = P.overrides[i], k = `overrides.${i}`;
    const quick = [['Stack size', 'varQuantityMax = 20;'], ['Weight', 'weight = 500;'], ['Cargo space', 'itemsCargoSize[] = {6, 6};'], ['Inventory size', 'itemSize[] = {2, 2};'], ['Can\'t be spawned (scope 1)', 'scope = 1;']];
    return h + `<div class="split"><div class="list" id="list">${ovList()}</div><div>
      <div class="card"><h3>Which item</h3><div class="grid two">
        ${fld('Vanilla class name', k + '.cls', o.cls, { rl: 1, ph: 'e.g. Rag, Hatchet, AKM' })}
        ${sel('Config section', k + '.section', o.section, C.SECTIONS)}
      </div></div>
      <div class="card"><h3>Change its config (optional)</h3>
        <p class="hint">DayZ needs the class's <b>real parent</b> and the <b>addon</b> it comes from, exactly as in the game's config (look it up in DayZ Tools → P: drive, or a config dump). A wrong parent stops the game from loading.</p>
        <div class="grid two">
          ${fld('Its parent class', k + '.parent', o.parent, { ph: 'e.g. Inventory_Base' })}
          ${fld('Comes from addon', k + '.addon', o.addon, { ph: 'e.g. DZ_Gear_Tools' })}
          ${fld('Values to change', k + '.props', o.props, { area: 1, mono: 1, wide: 1, ph: 'varQuantityMax = 20;\nweight = 300;' })}
        </div>
        <div class="row" style="margin-top:8px">${quick.map(([l, v]) => `<button class="small" data-act="ins-prop" data-v="${esc(v)}">+ ${l}</button>`).join('')}</div>
      </div>
      ${spawnEd(k + '.spawn', o.spawn, 'Change its loot spawns')}
      <div class="row"><button class="danger" data-act="del-ov">Remove this change</button></div>
    </div></div>`;
  };
  function ovList() {
    return P.overrides.map((o, n) => `<button class="it" data-act="sel-ov" data-v="${n}" aria-current="${n === ui.ov}">${esc(o.cls || 'Vanilla item')}<small>${[o.props.trim() ? 'config' : '', o.spawn.enabled ? 'loot' : ''].filter(Boolean).join(' + ') || 'no changes yet'}</small></button>`).join('') + '<button data-act="add-ov">+ Change another</button>';
  }

  R.crafting = () => {
    const h = head('Crafting recipes', 'Players drag one ingredient onto the other (or combine them in hands) to craft the result.');
    if (!P.recipes.length) return h + empty('No recipes yet', 'Add a recipe: two ingredients in, one item out.', '<button class="primary" data-act="add-rec">Add a recipe</button>');
    ui.rec = Math.min(ui.rec, P.recipes.length - 1);
    const i = ui.rec, r = P.recipes[i], k = `recipes.${i}`;
    const uses = [['destroy', 'Used up (deleted)'], ['amount', 'Uses some of its quantity'], ['keep', 'Kept (a tool)']];
    const ing = (n) => `<div class="card"><h3>Ingredient ${n + 1}</h3><div class="grid two">
        ${fld('Item class names', `${k}.ing.${n}.items`, r.ing[n].items, { wide: 1, ph: 'Rag, BandageDressing', hint: 'Separate with commas: any of them will work.' })}
        ${sel('What happens to it', `${k}.ing.${n}.use`, r.ing[n].use, uses, { rr: 1 })}
        ${r.ing[n].use === 'amount' ? fld('Amount used', `${k}.ing.${n}.amount`, r.ing[n].amount, { num: 1 }) : ''}
      </div></div>`;
    return h + `<div class="split"><div class="list" id="list">${recList()}</div><div>
      <div class="card"><h3>Recipe</h3><div class="grid two">
        ${fld('Name shown in game', k + '.name', r.name, { rl: 1, wide: 1, ph: 'Craft torch' })}
      </div></div>
      ${ing(0)}${ing(1)}
      <div class="card"><h3>Result</h3><div class="grid">
        ${fld('Result class name', k + '.result', r.result, { rl: 1, ph: 'Torch', hint: 'Can be one of your own new items.' })}
        ${fld('How many', k + '.count', r.count, { num: 1 })}
        ${fld('Crafting time (seconds)', k + '.seconds', r.seconds, { num: 1 })}
      </div>${chk(k + '.instant', r.instant, 'Instant (no crafting animation)')}<p class="hint">Results are placed on the ground next to the player.</p></div>
      <div class="row"><button class="danger" data-act="del-rec">Delete recipe</button></div>
    </div></div>`;
  };
  function recList() {
    return P.recipes.map((r, n) => `<button class="it" data-act="sel-rec" data-v="${n}" aria-current="${n === ui.rec}">${esc(r.name || 'Recipe ' + (n + 1))}<small>→ ${esc(r.result || '?')}</small></button>`).join('') + '<button data-act="add-rec">+ Add recipe</button>';
  }

  R.loadout = () => {
    const lo = P.loadout;
    return head('Spawn loadout', 'What fresh spawns start with. Works with any mission\'s init.c, because it runs after the mission\'s own starting gear.') +
      `<div class="card">${chk('loadout.enabled', lo.enabled, 'Give fresh spawns a custom loadout', '', true)}
      ${lo.enabled ? `${chk('loadout.clear', lo.clear, 'Remove the default spawn clothes first', 'Otherwise your items are added to what they already have.')}
      <div class="grid two">
        ${linesArea('Items, one per line', 'loadout.items', lo.items, { mono: 1, ph: 'TShirt_Black\nJeans_Blue\nMountainBag_Green: BandageDressing, Apple', hint: 'To put things inside or on an item: <code>Item: Thing1, Thing2</code>. Clothes are worn automatically when the slot is free.' })}
        ${fld('In hands', 'loadout.hands', lo.hands, { wide: 1, ph: 'M4A1: Mag_STANAG_30Rnd, M4_OEBttstck, M4_PlasticHndgrd', hint: 'Weapon or item to hold, with attachments after a colon.' })}
      </div>
      <p class="hint" style="margin-top:10px">Presets:</p><div class="row">${Object.keys(C.LOADOUT_PRESETS).map((n) => `<button class="small" data-act="preset" data-v="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''}
      </div>`;
  };

  R.gameplay = () => {
    const f = P.features;
    return head('Gameplay & server', 'Common server tweaks, ready to switch on.') +
      `<div class="card"><h3>Player</h3>
        ${chk('features.noStamina', f.noStamina, 'Unlimited stamina', 'Sprint forever. Players need the mod too (client + server).')}
        ${chk('features.noVitals', f.noVitals, 'No hunger or thirst', 'Food and water stay full.')}
        ${chk('features.killfeed', f.killfeed, 'Kill feed', 'Tells everyone who killed who, and from how far.')}
      </div>
      <div class="card"><h3>Weather</h3><div class="grid two">
        ${sel('Weather', 'features.weather', f.weather, [['dynamic', 'Normal (changes over time)'], ['clear', 'Always clear and sunny'], ['overcast', 'Always cloudy, no rain'], ['rain', 'Always raining'], ['fog', 'Always foggy']])}
      </div><p class="hint">Newer servers may also have a weather.json in the mission folder. If the weather still changes, remove or edit that file.</p></div>
      <div class="card"><h3>Welcome message</h3>
        ${chk('features.welcome.enabled', f.welcome.enabled, 'Show a message when a player joins', '', true)}
        ${f.welcome.enabled ? `<div class="grid two">
          ${fld('Title', 'features.welcome.title', f.welcome.title)}
          ${fld('Seconds on screen', 'features.welcome.seconds', f.welcome.seconds, { num: 1 })}
          ${fld('Message', 'features.welcome.text', f.welcome.text, { area: 1, wide: 1, hint: '<code>{name}</code> becomes the player\'s name.' })}
        </div>` : ''}
      </div>
      <div class="card"><h3>Server messages</h3>
        ${chk('features.broadcast.enabled', f.broadcast.enabled, 'Show rotating messages to everyone', 'Rules, Discord link, restart times…', true)}
        ${f.broadcast.enabled ? `<div class="grid two">
          ${fld('Title', 'features.broadcast.title', f.broadcast.title)}
          ${fld('Every (minutes)', 'features.broadcast.minutes', f.broadcast.minutes, { num: 1 })}
          ${linesArea('Messages, one per line', 'features.broadcast.messages', f.broadcast.messages, { ph: 'Join our Discord: discord.gg/yourcode\nNo KOS in safe zones.' })}
        </div>` : ''}
      </div>`;
  };

  R.world = () => head('World objects', 'Place buildings, walls, wrecks and props on the map. They spawn every time the server starts.') +
    `<div class="card"><h3>Objects</h3>
      ${P.objects.length ? `<div class="scroll"><table><thead><tr><th>Class name</th><th>Position (x y z)</th><th>Rotation (yaw pitch roll)</th><th></th></tr></thead><tbody>
        ${P.objects.map((o, n) => `<tr><td><input data-k="objects.${n}.type" value="${esc(o.type)}" spellcheck="false" aria-label="Class name"></td>
          <td><input data-k="objects.${n}.pos" value="${esc(o.pos)}" aria-label="Position"></td>
          <td><input data-k="objects.${n}.ori" value="${esc(o.ori)}" aria-label="Rotation"></td>
          <td><button class="small danger" data-act="del-obj" data-v="${n}" aria-label="Remove">✕</button></td></tr>`).join('')}
      </tbody></table></div>` : '<p class="hint">No objects yet.</p>'}
      <div class="row" style="margin-top:10px"><button data-act="add-obj">+ Add object</button>${P.objects.length ? '<button class="danger small" data-act="clear-obj">Remove all</button>' : ''}</div>
      <p class="hint" style="margin-top:10px">Find positions in-game with an admin tool, or on a map site like iZurvive (x and z; y is height, the object is placed on the ground if y is too low).</p>
    </div>
    <div class="card"><h3>Import from DayZ Editor</h3>
      <p class="hint">In DayZ Editor use <b>File → Export → init.c</b> (or the .json export) and paste the result here.</p>
      <textarea id="importText" class="mono" style="min-height:120px" placeholder='SpawnObject("Land_Mil_Tent_Big1_1", "6560 6 2440", "0 0 0");'></textarea>
      <div class="row" style="margin-top:8px"><button data-act="import-obj">Import objects</button></div>
    </div>`;

  R.scripts = () => {
    const box = (key, title, desc) => `<div class="card"><h3>${title}</h3><p class="hint">${desc}</p>
      <div class="row" style="margin-bottom:8px"><select id="snip-${key}" style="flex:1">${C.SNIPPETS[key].map(([n], i) => `<option value="${i}">${esc(n)}</option>`).join('')}</select><button data-act="snip" data-v="${key}">Insert example</button></div>
      <textarea data-k="scripts.${key}" class="mono" data-tab="1" spellcheck="false" placeholder="// Enforce Script goes here">${esc(P.scripts[key])}</textarea></div>`;
    return head('Custom code', 'Anything the other pages don\'t cover: write it in Enforce Script (DayZ\'s C#-like language). Use <code>{MOD}</code> and it becomes your mod\'s name. Pair it with items, recipes and loadouts to build any mod you can imagine.') +
      box('game', '3_Game', 'Loads first. Settings classes, constants, enums, input/keybinds.') +
      box('world', '4_World', 'Items, players, actions, recipes, vehicles: most gameplay code goes here. <code>modded class PlayerBase</code>, <code>modded class ItemBase</code>…') +
      box('mission', '5_Mission', 'Server start-up, player connect/disconnect, UI menus. <code>modded class MissionServer</code> (server) and <code>MissionGameplay</code> (client).');
  };

  R.assets = () => head('Files & textures', 'Add your textures (.paa), materials (.rvmat), models (.p3d), sounds (.ogg) or any other file. They are packed into the mod\'s PBO.') +
    `<div class="card"><label class="drop" id="drop"><input type="file" id="assetInput" multiple hidden><b>Drop files here</b> or click to choose.<br><small class="hint">Textures must be .paa. Name colour textures ending in <code>_co.paa</code>.</small></label>
    ${DESKTOP ? `<div class="row" style="margin-top:12px"><button data-act="convert">Convert PNG / TGA / JPG to .paa…</button><small class="hint">Uses ImageToPAA from DayZ Tools. Image sizes must be powers of two: 512×512, 1024×1024, 2048×2048…</small></div>` : '<p class="hint" style="margin-top:10px">Convert .png/.tga with DayZ Tools → ImageToPAA, or use the DayZ Mod Maker desktop app, which converts for you.</p>'}</div>
    ${P.assets.length ? `<div class="card"><table><thead><tr><th>Path in your mod</th><th>Size</th><th></th></tr></thead><tbody>
      ${P.assets.map((a, n) => `<tr><td><input value="${esc(a.path)}" data-on="rename" data-i="${n}" aria-label="Path" spellcheck="false"></td><td style="white-space:nowrap">${(a.size / 1024).toFixed(1)} KB</td>
      <td><button class="small danger" data-act="del-asset" data-v="${n}">Remove</button></td></tr>`).join('')}
    </tbody></table><p class="hint" style="margin-top:8px">In config these become <code>${esc(G.modId(P))}\\data\\file.paa</code>. Pick them in an item's texture slots.</p></div>` : ''}`;

  function checksHtml(r) {
    const e = r.errors.map((x) => `<div class="msg e">${esc(x)}</div>`).join('');
    const w = r.warnings.map((x) => `<div class="msg w">${esc(x)}</div>`).join('');
    return `<div class="card"><h3>Checks</h3>${e}${w}${!e && !w ? '<div class="msg ok">Everything looks good.</div>' : ''}</div>`;
  }

  R.build = () => {
    const r = G.generate(P, assets);
    const summary = `<p><b>${P.items.length}</b> new items · <b>${P.overrides.length}</b> vanilla changes · <b>${P.recipes.length}</b> recipes · <b>${P.objects.length}</b> world objects · <b>${r.pboFiles.length}</b> files in the PBO</p>
        <p>Start the server with <code>${esc(r.launch)}</code>${r.client ? ' and players load the mod too.' : '. This mod only runs on the server; players don\'t need to download it.'}</p>`;
    if (!DESKTOP) {
      return head('Build & export', 'You get a zip with a ready @mod folder (packed .pbo), the editable source, server loot files, signing scripts and step-by-step instructions.') +
        checksHtml(r) + `<div class="card"><h3>Summary</h3>${summary}
        <div class="row"><button class="primary big" data-act="build" ${r.errors.length ? 'disabled' : ''}>Build mod (.zip)</button><button data-act="save">Save project</button></div>
        <p class="hint" style="margin-top:10px">The PBO is unsigned. That's fine for testing and for servers with <code>verifySignatures = 0</code>. For public servers, run <code>sign_mod.bat</code> from the zip (needs DayZ Tools from Steam).</p>
      </div>`;
    }
    const out = paths ? paths.output : '';
    const isBuilt = built && built.mod === r.mod;
    return head('Build & export', 'Builds a ready @mod folder (packed .pbo) on your PC, with the editable source, server loot files and instructions.') +
      checksHtml(r) +
      `<div class="card"><h3>Build</h3>${summary}
        <p class="hint">Builds go to <code>${esc(out)}\\${esc(r.mod)}</code> <button class="small" data-act="choose-output">Change folder…</button></p>
        <div class="row"><button class="primary big" data-act="build" ${r.errors.length ? 'disabled' : ''}>Build mod</button><button data-act="save">Save project</button></div>
      </div>
      ${isBuilt ? `<div class="card"><h3>Built at ${esc(built.at)}</h3>
        <p><code>${esc(built.dir)}</code></p>
        <div class="row">
          <button data-act="open-build">Open folder</button>
          <button data-act="sign" ${paths && paths.tools.ok ? '' : 'disabled title="Needs DayZ Tools"'}>Sign for public servers</button>
          <button data-act="export-zip">Export as .zip…</button>
          <button class="primary" data-act="go" data-v="test">Test it in DayZ →</button>
        </div>
        ${paths && !paths.tools.ok ? '<p class="hint" style="margin-top:8px">Signing needs DayZ Tools (free in Steam → Library → Tools). Set its folder on the <b>Test in DayZ</b> page.</p>' : `<p class="hint" style="margin-top:8px">Signing keeps your private key in <code>${esc(paths ? paths.keys : '')}</code>, outside the mod, so it's never shared. Rebuilding makes the PBO unsigned again: sign after each build you publish.</p>`}
      </div>` : ''}
      <div class="card"><h3>Messages</h3><div id="actionLog">${actionLogHtml()}</div></div>`;
  };

  function folderRow(key, label, info, help) {
    return `<tr><td><b>${label}</b><br><small class="hint">${help}</small></td>
      <td>${info && info.ok ? `<code>${esc(info.path)}</code>` : '<span class="bad">Not found</span>'}</td>
      <td><button class="small" data-act="choose-path" data-v="${key}">${info && info.ok ? 'Change…' : 'Find…'}</button></td></tr>`;
  }
  R.test = () => {
    const r = G.generate(P, assets);
    const pth = paths || { dayz: {}, server: {}, tools: {}, missions: [] };
    const isBuilt = built && built.mod === r.mod;
    const lg = (title, l) => !l ? `<h4>${title}</h4><p class="hint">No log found yet.</p>` :
      `<h4>${title} <small class="hint">${esc(fileName(l.file))} · ${esc(l.modified)}</small> <button class="small" data-act="open-file" data-v="${esc(l.file)}">Show file</button></h4>
       ${l.problems.length ? `<pre class="log">${esc(l.problems.join('\n'))}</pre>` : '<div class="msg ok">No errors found in this log.</div>'}
       <details><summary>Whole log (end)</summary><pre class="log">${esc(l.tail)}</pre></details>`;
    return head('Test in DayZ', 'Run your mod on your own PC: install it on a local DayZ Server, start the server, and join it with the game.') +
      `<div class="card"><h3>Your DayZ folders</h3>
        <div class="scroll"><table class="stack"><thead><tr><th>Program</th><th>Folder</th><th></th></tr></thead><tbody>
          ${folderRow('dayz', 'DayZ', pth.dayz, 'The game')}
          ${folderRow('server', 'DayZ Server', pth.server, 'Free in Steam → Library → Tools')}
          ${folderRow('tools', 'DayZ Tools', pth.tools, 'Free in Steam → Library → Tools. For signing and .paa textures')}
        </tbody></table></div>
        <div class="row" style="margin-top:10px">
          ${pth.missions.length ? `<label class="field" style="min-width:260px"><span>Server mission (for loot settings)</span><select data-on="mission">${pth.missions.map((m) => `<option ${m === pth.mission ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>` : ''}
          <button data-act="detect">Search Steam again</button>
        </div>
      </div>
      <div class="card"><h3>Test your mod</h3>
        <ol class="steps">
          <li><div><b>Build it</b>${isBuilt ? ` <span class="okt">done at ${esc(built.at)}</span>` : ''}</div><button data-act="build" ${r.errors.length ? 'disabled' : ''}>${isBuilt ? 'Build again' : 'Build mod'}</button></li>
          <li><div><b>Install it on your server</b><br><small class="hint">Copies @${esc(r.mod)}${r.client ? '' : ' (server only)'}, its key if signed${last && last.files.some((f) => f.path === 'server/types.xml') ? ', and your loot settings into the mission' : ''}.</small></div><button data-act="install-server" ${pth.server.ok ? '' : 'disabled'}>Install on server</button></li>
          ${r.client ? `<li><div><b>Copy it to your game</b><br><small class="hint">Players need it too. This copies @${esc(r.mod)} into your DayZ folder.</small></div><button data-act="install-game" ${pth.dayz.ok ? '' : 'disabled'}>Copy to DayZ</button></li>` : ''}
          <li><div><b>Set the server up for local testing</b> <small class="hint">(once)</small><br><small class="hint">Turns off signature checks and BattlEye in serverDZ.cfg so an unsigned test mod and a game started from here can join. A backup is made. Undo it before opening the server to players.</small></div><button data-act="prepare" ${pth.server.ok ? '' : 'disabled'}>Set up</button></li>
          <li><div><b>Start the server</b><br><small class="hint">Wait until its window says it's ready (a minute or two).</small></div><button data-act="launch-server" ${pth.server.ok ? '' : 'disabled'}>Start server</button></li>
          <li><div><b>Start DayZ and join</b><br><small class="hint">Steam must be running.</small></div><button class="primary" data-act="launch-game" ${pth.dayz.ok ? '' : 'disabled'}>Play</button></li>
        </ol>
        <div id="actionLog">${actionLogHtml()}</div>
      </div>
      <div class="card"><h3>Logs</h3>
        <p class="hint">After testing, check here for script errors. Lines mentioning <code>${esc(r.mod)}</code> or errors are listed first.</p>
        <div class="row"><button data-act="logs">Read newest logs</button></div>
        ${logs ? lg('Game', logs.client) + lg('Server', logs.server) : ''}
      </div>`;
  };

  // ------------------------------------------------------------ render
  const nav = $('#nav'), editor = $('#editor');
  function renderNav() {
    nav.innerHTML = SECTIONS.filter((s) => DESKTOP || s[0] !== 'test').map(([id, label, n]) => {
      const c = n();
      return `<button data-sec="${id}" aria-current="${ui.sec === id}">${label}${c !== '' && c !== 0 ? `<span class="n ${c === '!' ? 'bad' : ''}">${c}</span>` : ''}</button>`;
    }).join('');
  }
  function renderEditor() {
    const y = window.scrollY;
    editor.innerHTML = R[ui.sec]();
    window.scrollTo(0, y);
    bindDrop();
    if (ui.sec === 'mod' && DESKTOP) renderRecent();
  }
  function renderList() {
    const l = $('#list');
    if (!l) return;
    l.innerHTML = ui.sec === 'items' ? itemList() : ui.sec === 'tweaks' ? ovList() : recList();
  }
  function renderAll() { renderNav(); renderEditor(); changed(true); }
  function go(sec) { ui.sec = sec; renderNav(); renderEditor(); editor.focus({ preventScroll: true }); window.scrollTo(0, 0); }
  async function renderRecent() {
    const box = $('#recent');
    if (!box) return;
    const list = await act(() => call('project.recent'));
    if (!list || !$('#recent')) return;
    box.innerHTML = list.length ? list.map((r) => `<div class="recent"><button class="it" data-act="open-recent" data-v="${esc(r.path)}" ${r.exists ? '' : 'disabled'}>${esc(r.name)}<small>${esc(r.folder)}${r.modified ? ' · ' + esc(r.modified) : ' · missing'}</small></button><button class="small ghost" data-act="forget" data-v="${esc(r.path)}" aria-label="Remove from list">✕</button></div>`).join('')
      : '<p class="hint">Projects you save or open show here.</p>';
  }

  let genTimer = 0;
  function changed(now) {
    clearTimeout(genTimer);
    const run = () => {
      last = G.generate(P, assets);
      $('#modLabel').textContent = '@' + last.mod + (doc.path ? ' · ' + fileName(doc.path) : '');
      renderNav();
      renderPreview();
      updateAssetList();
      save();
    };
    if (now) run(); else genTimer = setTimeout(run, 120);
  }
  function touch() { if (!doc.dirty) setDoc(undefined, true); }

  function previewFiles() {
    const r = last;
    const list = r.files.map((f) => ({ path: f.path, text: typeof f.data === 'string' ? f.data : `(${f.data.length} bytes)` }));
    list.splice(1, 0, { path: `@${r.mod}/addons/${r.mod}.pbo`, text: `Packed when you click Build. It will contain:\n\n${r.pboFiles.map((f) => '  ' + f.path.replace(/\//g, '\\')).join('\n')}\n\nwith prefix "${r.mod}".` });
    return list;
  }
  function renderPreview() {
    const files = previewFiles();
    if (!files.find((f) => f.path === ui.file)) ui.file = files.find((f) => f.path.endsWith('config.cpp')).path;
    $('#tree').innerHTML = files.map((f) => `<button data-file="${esc(f.path)}" aria-current="${f.path === ui.file}" title="${esc(f.path)}">${esc(f.path)}</button>`).join('');
    $('#code').textContent = files.find((f) => f.path === ui.file).text;
  }
  function updateAssetList() {
    $('#assetList').innerHTML = P.assets.map((a) => `<option value="${esc(a.path)}">`).join('');
  }

  // ------------------------------------------------------------ actions
  function uniqueCls(base) {
    const mod = G.modId(P);
    let n = P.items.length + 1, c;
    do { c = `${mod}_${base}${n}`; n++; } while (P.items.some((i) => i.cls === c));
    return c;
  }
  const mod = () => G.modId(P);
  async function runStep(cmd, args, render) {
    const res = await act(() => call(cmd, Object.assign({ mod: mod() }, args)));
    if (res) (Array.isArray(res) ? res : [res]).forEach((t) => notify(String(t)));
    if (render !== false) renderEditor();
    return res;
  }
  const A = {
    go: (v) => go(v),
    'add-item': () => { P.items.push(C.makeItem(C.BASES[1], uniqueCls('Item'))); ui.item = P.items.length - 1; renderEditor(); },
    'sel-item': (v) => { ui.item = +v; renderEditor(); },
    'dup-item': () => { const c = JSON.parse(JSON.stringify(P.items[ui.item])); c.cls = uniqueCls('Item'); P.items.splice(ui.item + 1, 0, c); ui.item++; renderEditor(); },
    'del-item': async () => { if (await ask('Delete this item?')) { P.items.splice(ui.item, 1); ui.item = Math.max(0, ui.item - 1); renderEditor(); touch(); changed(); } },
    'tex-add': () => { P.items[ui.item].textures.push(''); renderEditor(); },
    'tex-del': () => { P.items[ui.item].textures.pop(); renderEditor(); },
    'tex-fill': () => { const t = P.items[ui.item].textures; t.fill(t[0] || ''); renderEditor(); },
    'add-ov': () => { P.overrides.push({ cls: '', parent: '', section: 'CfgVehicles', addon: '', props: '', spawn: Object.assign(C.spawnDefaults('tools'), { enabled: false }) }); ui.ov = P.overrides.length - 1; renderEditor(); },
    'sel-ov': (v) => { ui.ov = +v; renderEditor(); },
    'del-ov': () => { P.overrides.splice(ui.ov, 1); ui.ov = Math.max(0, ui.ov - 1); renderEditor(); },
    'ins-prop': (v) => { const o = P.overrides[ui.ov]; o.props = (o.props.trim() ? o.props.replace(/\s*$/, '\n') : '') + v; renderEditor(); },
    'add-rec': () => { P.recipes.push({ name: '', instant: false, seconds: 3, result: '', count: 1, ing: [{ items: '', use: 'destroy', amount: 1 }, { items: '', use: 'keep', amount: 1 }] }); ui.rec = P.recipes.length - 1; renderEditor(); },
    'sel-rec': (v) => { ui.rec = +v; renderEditor(); },
    'del-rec': () => { P.recipes.splice(ui.rec, 1); ui.rec = Math.max(0, ui.rec - 1); renderEditor(); },
    preset: (v) => { P.loadout.items = C.LOADOUT_PRESETS[v].slice(); P.loadout.hands = C.LOADOUT_HANDS[v] || ''; renderEditor(); },
    'add-obj': () => { P.objects.push({ type: '', pos: '0 0 0', ori: '0 0 0' }); renderEditor(); },
    'del-obj': (v) => { P.objects.splice(+v, 1); renderEditor(); },
    'clear-obj': async () => { if (await ask('Remove all world objects?')) { P.objects = []; renderEditor(); touch(); changed(); } },
    'import-obj': () => {
      const got = G.parseEditorExport($('#importText').value);
      if (!got.length) return toast('No objects found in that text');
      P.objects.push(...got); renderEditor(); toast(`Imported ${got.length} objects`);
    },
    snip: (key) => {
      const [, code] = C.SNIPPETS[key][+$('#snip-' + key).value];
      P.scripts[key] = (P.scripts[key].trim() ? P.scripts[key].replace(/\s*$/, '\n\n') : '') + code;
      renderEditor();
    },
    'del-asset': (v) => { const a = P.assets.splice(+v, 1)[0]; assets.delete(a.path); renderEditor(); },
    build: () => build(),
    save: () => saveProject(false),
    // desktop
    'open-recent': (v) => openFromDisk(v),
    forget: async (v) => { await act(() => call('project.forget', { path: v })); renderRecent(); },
    'choose-output': async () => { const r = await act(() => call('build.chooseOutput')); if (r) { paths = r; built = null; renderEditor(); } },
    'open-build': () => act(() => call('shell.open', { path: built.dir })),
    'open-file': (v) => act(() => call('shell.open', { path: v })),
    sign: () => runStep('tools.sign'),
    'export-zip': async () => {
      const r = G.generate(P, assets);
      const zip = zipBytes(r);
      const res = await act(() => call('build.exportZip', { name: r.mod + '.zip', b64: toB64(zip) }));
      if (res) notify('Exported ' + res.path);
    },
    'choose-path': async (v) => { const r = await act(() => call('paths.choose', { which: v })); if (r) { paths = r; renderEditor(); } },
    detect: async () => { const r = await act(() => call('paths.detect')); if (r) { paths = r; renderEditor(); toast('Searched your Steam libraries'); } },
    'install-server': () => runStep('install.server'),
    'install-game': () => runStep('install.game'),
    prepare: async () => { if (await ask('Change serverDZ.cfg for local testing (verifySignatures = 0, BattlEye = 0)? A backup is made first.')) runStep('test.prepare'); },
    'launch-server': () => runStep('launch.server', { client: !!(last && last.client) }),
    'launch-game': () => runStep('launch.game', { client: !!(last && last.client) }),
    logs: async () => { const r = await act(() => call('logs.read', { mod: mod() })); if (r) { logs = r; renderEditor(); } },
    convert: async () => {
      const list = await act(() => call('tools.convert'));
      if (!list || !list.length) return;
      for (const f of list) {
        const path = 'data/' + f.name.replace(/[^\w.\-]/g, '_');
        const data = fromB64(f.b64);
        const existing = P.assets.find((a) => a.path === path);
        if (existing) existing.size = data.length; else P.assets.push({ path, size: data.length });
        assets.set(path, data);
      }
      renderEditor(); touch(); changed();
      toast(`Converted ${list.length} image${list.length > 1 ? 's' : ''} to .paa`);
    },
  };
  // actions that don't change the project
  const VIEW_ONLY = new Set(['go', 'sel-item', 'sel-ov', 'sel-rec', 'build', 'save', 'open-recent', 'forget', 'choose-output', 'open-build',
    'open-file', 'sign', 'export-zip', 'choose-path', 'detect', 'install-server', 'install-game', 'prepare', 'launch-server', 'launch-game',
    'logs', 'convert', 'del-item', 'clear-obj']);

  editor.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    const name = b.dataset.act;
    A[name](b.dataset.v);
    if (!VIEW_ONLY.has(name)) { touch(); changed(); }
  });
  editor.addEventListener('input', (e) => {
    const el = e.target;
    if (el.dataset.on) return;
    const k = el.dataset.k;
    if (!k) return;
    let v;
    if (el.dataset.t === 'bool') v = el.checked;
    else if (el.dataset.t === 'lines') v = el.value.split('\n');
    else if (el.dataset.t === 'set') {
      const arr = getPath(P, k) || [];
      v = el.checked ? [...new Set([...arr, el.dataset.v])] : arr.filter((x) => x !== el.dataset.v);
    } else v = el.value;
    setPath(P, k, v);
    if (el.dataset.rr) renderEditor();
    else if (el.dataset.rl) renderList();
    touch();
    changed();
    if (k === 'meta.name' && !doc.path) updateTitle();
  });
  editor.addEventListener('change', (e) => {
    const el = e.target;
    if (el.dataset.on === 'base') {
      const it = P.items[+el.dataset.i];
      if (el.value === '__custom') it.custom = true;
      else {
        const b = C.baseOf(el.value);
        Object.assign(it, { custom: false, base: b.base, section: b.section, addon: b.addon, kind: b.kind });
        const t = it.textures || [];
        it.textures = Array.from({ length: b.tex }, (_, n) => t[n] || '');
        it.spawn.category = C.KIND_CATEGORY[b.kind] || it.spawn.category;
      }
      renderEditor(); touch(); changed();
    } else if (el.dataset.on === 'rename') {
      const a = P.assets[+el.dataset.i];
      const np = el.value.trim().replace(/\\/g, '/').replace(/^\/+/, '');
      if (!np || P.assets.some((x) => x !== a && x.path === np)) { el.value = a.path; return toast('That path is empty or already used'); }
      const data = assets.get(a.path); assets.delete(a.path); a.path = np; assets.set(np, data);
      touch(); changed();
    } else if (el.dataset.on === 'mission') {
      act(() => call('paths.setMission', { mission: el.value })).then((r) => { if (r) paths = r; });
    }
  });
  editor.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && e.target.dataset.tab && !e.shiftKey) {
      e.preventDefault();
      const t = e.target, s = t.selectionStart;
      t.setRangeText('\t', s, t.selectionEnd, 'end');
      t.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  nav.addEventListener('click', (e) => { const b = e.target.closest('[data-sec]'); if (b) go(b.dataset.sec); });
  $('#tree').addEventListener('click', (e) => { const b = e.target.closest('[data-file]'); if (b) { ui.file = b.dataset.file; renderPreview(); } });
  $('#copyBtn').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('#code').textContent); toast('Copied'); } catch (err) { toast('Copy was blocked: select the text and press Ctrl+C'); }
  });

  // assets
  function addFiles(list) {
    const files = [...list];
    let left = files.length;
    if (!left) return;
    files.forEach((f) => {
      const r = new FileReader();
      r.onload = () => {
        const path = 'data/' + f.name.replace(/[^\w.\-]/g, '_');
        const existing = P.assets.find((a) => a.path === path);
        if (existing) existing.size = f.size; else P.assets.push({ path, size: f.size });
        assets.set(path, new Uint8Array(r.result));
        if (--left === 0) { renderEditor(); touch(); changed(); toast(`Added ${files.length} file${files.length > 1 ? 's' : ''}`); }
      };
      r.readAsArrayBuffer(f);
    });
  }
  function bindDrop() {
    const d = $('#drop');
    if (!d) return;
    $('#assetInput').addEventListener('change', (e) => addFiles(e.target.files));
    d.addEventListener('dragover', (e) => { e.preventDefault(); d.classList.add('on'); });
    d.addEventListener('dragleave', () => d.classList.remove('on'));
    d.addEventListener('drop', (e) => { e.preventDefault(); d.classList.remove('on'); addFiles(e.dataTransfer.files); });
  }

  // ------------------------------------------------------------ build / save / open
  function download(name, data, type) {
    const blob = new Blob([data], { type: type || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  function buildFiles(r) {
    const pbo = K.buildPbo(r.pboFiles, { prefix: r.mod });
    return [...r.files, { path: `@${r.mod}/addons/${r.mod}.pbo`, data: pbo }, { path: `${r.mod}.dzmod.json`, data: projectJson() }];
  }
  function zipBytes(r) {
    return K.buildZip(buildFiles(r).map((f) => ({ path: `${r.mod}/${f.path}`, data: f.data })));
  }
  let building = false;
  async function build() {
    const r = G.generate(P, assets);
    if (r.errors.length) { go('build'); return toast('Fix the red items first'); }
    if (!DESKTOP) {
      download(`${r.mod}.zip`, zipBytes(r), 'application/zip');
      return toast(`Built ${r.mod}.zip. Unzip it and read README.txt`);
    }
    if (building) return;
    building = true;
    try {
      const files = buildFiles(r).map((f) => (typeof f.data === 'string' ? { path: f.path, text: f.data } : { path: f.path, b64: toB64(f.data) }));
      const res = await act(() => call('build.write', { mod: r.mod, files }));
      if (res) {
        built = { dir: res.dir, mod: r.mod, at: res.built };
        notify(`Built @${r.mod} (${res.files} files) in ${res.dir}`);
        toast('Mod built');
        if (ui.sec !== 'test') go('build'); else renderEditor();
      }
    } finally { building = false; }
  }
  async function saveProject(saveAs) {
    if (!DESKTOP) {
      download(`${G.modId(P)}.dzmod.json`, projectJson(), 'application/json');
      setDoc(undefined, false);
      toast('Project saved');
      return true;
    }
    const res = await act(() => call('project.save', { path: saveAs ? null : doc.path, text: projectJson(), name: G.modId(P) }));
    if (!res) return false;
    setDoc(res.path, false);
    changed(true);
    toast('Saved ' + res.name);
    return true;
  }
  async function confirmDiscard() {
    if (!doc.dirty) return true;
    return ask('You have unsaved changes. Continue without saving them?');
  }
  async function openFromDisk(path) {
    if (!(await confirmDiscard())) return;
    const res = await act(() => call('project.open', { path: path || null }));
    if (!res) return;
    try { openProject(res.text, res.path); } catch (err) { notify('That file is not a DayZ Mod Maker project.', 'e'); }
  }

  $('#buildBtn').addEventListener('click', build);
  $('#saveBtn').addEventListener('click', () => saveProject(false));
  $('#openBtn').addEventListener('click', () => (DESKTOP ? openFromDisk() : $('#openFile').click()));
  $('#openFile').addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (!f) return;
    f.text().then((t) => { try { openProject(t); } catch (err) { toast('That file is not a DayZ Mod Maker project'); } });
    e.target.value = '';
  });
  const tpl = $('#template');
  tpl.innerHTML += Object.keys(C.TEMPLATES).map((n) => `<option>${esc(n)}</option>`).join('');
  tpl.addEventListener('change', async () => {
    const n = tpl.value;
    tpl.value = '';
    if (!n) return;
    if (!(await confirmDiscard())) return;
    P = C.TEMPLATES[n]();
    assets.clear();
    built = null;
    Object.assign(ui, { item: 0, ov: 0, rec: 0, sec: 'mod' });
    setDoc(null, false);
    renderAll();
    toast('New mod from "' + n + '"');
  });
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const k = e.key.toLowerCase();
    if (k === 's') { e.preventDefault(); saveProject(e.shiftKey); }
    else if (k === 'o') { e.preventDefault(); $('#openBtn').click(); }
    else if (k === 'b') { e.preventDefault(); build(); }
    else if (k === 'n') { e.preventDefault(); tpl.focus(); }
  });

  let toastTimer = 0;
  function toast(t) {
    const el = $('#toast');
    el.textContent = t; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
  }

  async function start() {
    if (DESKTOP) {
      document.documentElement.classList.add('desktop');
      $('#openBtn').textContent = 'Open…';
      $('#saveBtn').textContent = 'Save';
      $('#openBtn').title = 'Ctrl+O';
      $('#saveBtn').title = 'Ctrl+S (Ctrl+Shift+S: save as)';
      $('#buildBtn').textContent = 'Build mod';
      $('#buildBtn').title = 'Ctrl+B';
      const s = await act(() => call('app.startup'));
      if (s) {
        paths = s.paths;
        if (s.open) {
          try { openProject(s.open.text, s.open.path); return; } catch (err) { notify('Could not open ' + s.open.name, 'e'); }
        }
      }
    }
    renderAll();
    updateTitle();
  }
  start();
})();
