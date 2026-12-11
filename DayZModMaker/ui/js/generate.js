// Turns a DayZ Mod Maker project into mod files: config.cpp, Enforce Script, types.xml, mod.cpp, docs.
(function (root) {
  'use strict';
  const T = '\t';

  // words config.cpp or Enforce Script won't take as a class name
  const RESERVED = new Set(['class', 'delete', 'enum', 'extends', 'modded', 'new', 'null', 'this', 'super', 'true', 'false', 'if', 'else',
    'for', 'foreach', 'while', 'do', 'switch', 'case', 'default', 'return', 'break', 'continue', 'typedef', 'thread', 'static', 'private',
    'protected', 'override', 'ref', 'const', 'auto', 'autoptr', 'void', 'int', 'float', 'bool', 'string', 'vector', 'typename', 'func',
    'out', 'inout', 'local', 'native', 'proto', 'sealed', 'external', 'event', 'owned', 'notnull', 'volatile', 'reference', 'include']);
  function modId(p) {
    let s = String(p.meta.name || '').replace(/[^A-Za-z0-9_]/g, '');
    if (!s) s = 'MyMod';
    if (!/^[A-Za-z]/.test(s)) s = 'M' + s;
    if (RESERVED.has(s.toLowerCase())) s += 'Mod';
    // DZ_ is DayZ's own prefix (DZ_Data, DZ_Scripts...): a mod with one of those names would replace part of the game
    if (/^DZ_/i.test(s)) s = 'My' + s;
    return s;
  }
  const trim = (s) => String(s ?? '').trim();
  const validCls = (s) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(s);
  const cstr = (s) => '"' + String(s ?? '').replace(/"/g, '""').replace(/\r\n|[\r\n]/g, ' ') + '"';
  const es = (s) => '"' + String(s ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r\n|[\r\n]/g, '\\n') + '"';
  const num = (v) => { if (v === '' || v == null) return null; const x = Number(v); return Number.isFinite(x) ? x : null; };
  const indent = (text, pad) => String(text).split('\n').map((l) => (l.trim() ? pad + l : '')).join('\n');
  const xml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const vec = (s) => {
    const parts = String(s || '').trim().split(/[\s,]+/).map(Number).filter((x) => Number.isFinite(x));
    while (parts.length < 3) parts.push(0);
    return parts.slice(0, 3).join(' ');
  };

  function texPath(mod, t) {
    t = trim(t).replace(/\//g, '\\');
    if (!t) return '';
    const low = t.toLowerCase();
    if (low.startsWith('dz\\') || low.startsWith(mod.toLowerCase() + '\\') || low.startsWith('#')) return t;
    return mod + '\\' + t.replace(/^\\+/, '');
  }

  const lines = (a) => (Array.isArray(a) ? a : String(a || '').split('\n')).map(trim).filter(Boolean);

  // Rocks, trees and bushes can be placed by their model file, like DayZ's own object spawner allows
  // (only models in DZ\plants and DZ\rocks, including Livonia's _bliss and Sakhal's _sakhal folders).
  const isModel = (t) => /[\\/]/.test(trim(t)) || /\.p3d$/i.test(trim(t));
  const modelOk = (t) => /^(dz[\\/])?(plants|rocks)(_bliss|_sakhal)?[\\/][^"|]+\.p3d$/i.test(trim(t).replace(/^[\\/]+/, ''));
  const modelPath = (t) => { const x = trim(t).replace(/\//g, '\\').replace(/^\\+/, ''); return /^dz\\/i.test(x) ? x : 'DZ\\' + x; };
  const scaleOf = (o) => { const n = num(o && o.scale); return n && n > 0 ? Math.min(20, Math.max(0.05, n)) : 1; };
  const objectOk = (o) => { const t = trim(o.type); return !!t && (isModel(t) ? modelOk(t) : validCls(t)); };

  // "Class: Child1, Child2" -> { cls, children[] }
  function parseLoadoutLine(line) {
    const [head, rest] = String(line).split(':');
    return { cls: trim(head), children: rest ? rest.split(',').map(trim).filter(Boolean) : [] };
  }

  // "x z" or "x y z" -> { x, z }
  function xz(s) {
    const n = String(s || '').trim().split(/[\s,]+/).map(Number).filter((v) => Number.isFinite(v));
    if (n.length === 2) return { x: n[0], z: n[1] };
    if (n.length >= 3) return { x: n[0], z: n[2] };
    return null;
  }
  function spawnPoints(list) { return lines(list).map(xz).filter(Boolean); }
  function activeZones(p) {
    const z = p.features && p.features.zones;
    if (!z || !z.enabled) return [];
    return (z.list || []).map((x, i) => {
      const c = xz(x.pos);
      const r = num(x.radius);
      return c && r > 0 ? { name: trim(x.name) || 'Safe zone ' + (i + 1), x: c.x, z: c.z, radius: r } : null;
    }).filter(Boolean);
  }
  // map objects to remove: { type ('' = clear everything), x, y, z, radius }
  function activeRemovals(p) {
    return (p.removals || []).map((r) => {
      const n = String(r.pos || '').trim().split(/[\s,]+/).map(Number).filter((v) => Number.isFinite(v));
      const c = xz(r.pos);
      const radius = num(r.radius);
      if (!c || !(radius > 0)) return null;
      return { type: trim(r.type), what: trim(r.type) ? '' : (r.what === 'nature' ? 'nature' : ''), x: c.x, y: n.length >= 3 ? n[1] : 0, z: c.z, radius };
    }).filter(Boolean);
  }
  // Workshop and other mods on a modded server, plus this mod, in load order
  function activeMods(p) {
    const m = p.modded;
    return m && m.enabled ? (m.mods || []).filter((x) => x.on !== false && trim(x.name)) : [];
  }
  function serverMods(p, mod, client) {
    const extra = activeMods(p);
    const own = '@' + mod;
    return {
      client: [...extra.filter((x) => x.client).map((x) => trim(x.name)), ...(client ? [own] : [])],
      server: [...extra.filter((x) => !x.client).map((x) => trim(x.name)), ...(client ? [] : [own])],
      workshop: extra.map((x) => ({ name: trim(x.name), id: trim(x.id), client: !!x.client })),
    };
  }
  function launchLine(p, mod, client) {
    const l = serverMods(p, mod, client);
    return [l.client.length ? `"-mod=${l.client.join(';')}"` : '', l.server.length ? `"-servermod=${l.server.join(';')}"` : ''].filter(Boolean).join(' ');
  }
  // ---------------------------------------------------------------- vehicles, airdrops, admin, events, economy
  // Ready-to-drive vanilla vehicles: [id, name, class, parts]. "Part x4" fits four.
  const VEHICLES = [
    ['hatchback', 'Ada 4x4', 'OffroadHatchback', ['HatchbackWheel x4', 'HatchbackDoors_Driver', 'HatchbackDoors_CoDriver', 'HatchbackHood', 'HatchbackTrunk', 'CarBattery', 'CarRadiator', 'SparkPlug', 'HeadlightH7 x2']],
    ['sedan', 'Olga 24', 'CivilianSedan', ['CivSedanWheel x4', 'CivSedanDoors_Driver', 'CivSedanDoors_CoDriver', 'CivSedanDoors_BackLeft', 'CivSedanDoors_BackRight', 'CivSedanHood', 'CivSedanTrunk', 'CarBattery', 'CarRadiator', 'SparkPlug', 'HeadlightH7 x2']],
    ['gunter', 'Gunter 2', 'Hatchback_02', ['Hatchback_02_Wheel x4', 'Hatchback_02_Door_1_1', 'Hatchback_02_Door_1_2', 'Hatchback_02_Door_2_1', 'Hatchback_02_Door_2_2', 'Hatchback_02_Hood', 'Hatchback_02_Trunk', 'CarBattery', 'CarRadiator', 'SparkPlug', 'HeadlightH7 x2']],
    ['sarka', 'Sarka 120', 'Sedan_02', ['Sedan_02_Wheel x4', 'Sedan_02_Door_1_1', 'Sedan_02_Door_1_2', 'Sedan_02_Door_2_1', 'Sedan_02_Door_2_2', 'Sedan_02_Hood', 'Sedan_02_Trunk', 'CarBattery', 'CarRadiator', 'SparkPlug', 'HeadlightH7 x2']],
    ['humvee', 'M1025', 'Offroad_02', ['Offroad_02_Wheel x4', 'Offroad_02_Door_1_1', 'Offroad_02_Door_1_2', 'Offroad_02_Door_2_1', 'Offroad_02_Door_2_2', 'Offroad_02_Hood', 'Offroad_02_Trunk', 'CarBattery', 'GlowPlug', 'HeadlightH7 x2']],
    ['truck', 'M3S truck', 'Truck_01_Covered', ['Truck_01_Wheel x2', 'Truck_01_WheelDouble x4', 'Truck_01_Door_1_1', 'Truck_01_Door_2_1', 'Truck_01_Hood', 'TruckBattery', 'HeadlightH7 x2']],
  ].map(([id, name, type, parts]) => ({ id, name, type, parts }));

  // Admin chat commands: [id, how to type it, what it does]
  const ADMIN_COMMANDS = [
    ['heal', '/heal [name]', 'Heal yourself or a player: health, blood, shock, food, water, bleeding and sickness.'],
    ['god', '/god', 'Turn "can\'t be hurt" on or off for yourself.'],
    ['tp', '/tp x z', 'Teleport to a map position (from the Map editor or iZurvive).'],
    ['goto', '/goto name', 'Teleport to a player. Part of their name is enough.'],
    ['bring', '/bring name', 'Bring a player to you.'],
    ['spawn', '/spawn ClassName [count]', 'Give yourself items (on the ground when your inventory is full).'],
    ['car', '/car [name]', 'A ready-to-drive vehicle in front of you: hatchback, sedan, gunter, sarka, humvee or truck.'],
    ['time', '/time hour, /day, /night', 'Set the time of day.'],
    ['weather', '/clear, /rain', 'Clear skies, or rain.'],
    ['msg', '/msg text', 'A message to everyone on the server.'],
    ['players', '/players', 'Who is online.'],
    ['pos', '/pos', 'Your position (x z), to paste into the Map editor.'],
    ['kick', '/kick name', 'Kick a player off the server.'],
  ].map(([id, usage, what]) => ({ id, usage, what }));

  // mission db/globals.xml settings: [name, type (0 whole number, 1 decimal), label, vanilla value]
  const GLOBALS = [
    ['ZombieMaxCount', 0, 'Most infected on the map', 1000],
    ['AnimalMaxCount', 0, 'Most animals on the map', 200],
    ['TimeLogin', 0, 'Wait before spawning in (seconds)', 15],
    ['TimeLogout', 0, 'Wait when logging out (seconds)', 15],
    ['TimePenalty', 0, 'Extra logout wait after combat (seconds)', 20],
    ['CleanupLifetimeDeadPlayer', 0, 'Dead players stay (seconds)', 3600],
    ['CleanupLifetimeDeadAnimal', 0, 'Dead animals stay (seconds)', 1200],
    ['CleanupLifetimeDeadInfected', 0, 'Dead infected stay (seconds)', 330],
    ['CleanupLifetimeRuined', 0, 'Ruined items stay (seconds)', 330],
    ['FlagRefreshFrequency', 0, 'Flag needs raising every (seconds)', 432000],
    ['FlagRefreshMaxDuration', 0, 'Longest a flag keeps a base (seconds)', 3456000],
    ['LootDamageMin', 1, 'Least wear on new loot (0-1)', 0],
    ['LootDamageMax', 1, 'Most wear on new loot (0-1)', 0.82],
  ].map(([name, type, label, def]) => ({ name, type, label, def }));

  // "Part x4" lines -> one entry per part
  function vehicleParts(list) {
    const out = [];
    for (const l of lines(list)) {
      const m = /^([A-Za-z_][A-Za-z0-9_]*)(?:\s*[x×*]\s*(\d+))?$/.exec(l);
      if (!m) continue;
      for (let i = 0; i < Math.min(12, Number(m[2] || 1)); i++) out.push(m[1]);
    }
    return out;
  }
  function activeVehicles(p) {
    return (p.vehicles || []).map((v) => {
      const c = xz(v.pos);
      const type = trim(v.type);
      if (!c || !validCls(type)) return null;
      // no parts listed: the full set for that vehicle
      const preset = VEHICLES.find((x) => x.type.toLowerCase() === type.toLowerCase());
      const parts = lines(v.parts).length || !preset ? vehicleParts(v.parts) : vehicleParts(preset.parts);
      return { type, x: c.x, z: c.z, yaw: num(String(v.ori || '').trim().split(/[\s,]+/)[0]) || 0, parts };
    }).filter(Boolean);
  }
  // airdrop points: "x z" with an optional name after the numbers
  function dropPoints(list) {
    return lines(list).map((l) => {
      const m = /^\s*(-?[\d.]+)[\s,]+(-?[\d.]+)(?:[\s,]+(-?[\d.]+)(?=\s|$))?\s*(.*)$/.exec(l);
      if (!m) return null;
      const three = m[3] != null;
      return { x: Number(m[1]), z: Number(three ? m[3] : m[2]), name: trim(m[4]) };
    }).filter((x) => x && Number.isFinite(x.x) && Number.isFinite(x.z));
  }
  function adminOn(p, id) {
    const a = p.admin;
    return !!(a && a.enabled && a.commands && a.commands[id] !== false);
  }
  // one ID per line; anything after it (a name, a note) is ignored
  function adminIds(p) { return lines(p.admin && p.admin.ids).map((l) => (/(?:^|\D)(7656119\d{10})(?:\D|$)/.exec(l) || [])[1]).filter(Boolean); }

  // events.xml: <event name="..."> ... </event>
  const EVENT_FIELDS = ['nominal', 'min', 'max', 'lifetime', 'restock', 'active'];
  function parseEvents(text) {
    const list = [];
    const re = /<event\s+name\s*=\s*"([^"]+)"\s*>([\s\S]*?)<\/event>/g;
    let m;
    while ((m = re.exec(text))) {
      const e = { name: m[1], raw: m[0] };
      for (const f of EVENT_FIELDS) {
        const v = new RegExp(`<${f}>\\s*(-?[\\d.]+)\\s*</${f}>`).exec(m[2]);
        e[f] = v ? Number(v[1]) : null;
      }
      e.children = [...m[2].matchAll(/type\s*=\s*"([^"]+)"/g)].map((x) => x[1]);
      list.push(e);
    }
    if (!list.length) throw new Error('No events found. Pick the events.xml from your mission\'s db folder.');
    return list;
  }
  // the original event with the changed numbers put in
  function eventEntry(e) {
    let raw = String(e.raw || '');
    for (const f of EVENT_FIELDS) {
      if (num(e[f]) == null) continue;
      raw = raw.replace(new RegExp(`(<${f}>)\\s*-?[\\d.]+\\s*(</${f}>)`), `$1${Math.round(num(e[f]))}$2`);
    }
    return raw;
  }
  function buildEvents(p) {
    const list = Object.values(p.events || {}).filter((e) => e && e.raw);
    if (!list.length) return null;
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<events>\n' + list.map((e) => '\t' + eventEntry(e).trim()).join('\n') + '\n</events>\n';
  }
  function globalValues(p) {
    return GLOBALS.map((g) => ({ g, v: num((p.globals || {})[g.name]) })).filter((x) => x.v != null)
      .map(({ g, v }) => ({ name: g.name, type: g.type, value: g.type === 0 ? String(Math.round(v)) : String(v) }));
  }
  function buildGlobals(p) {
    const vals = globalValues(p);
    if (!vals.length) return null;
    return '<!-- DayZ Mod Maker: in mpmissions\\<your mission>\\db\\globals.xml, change these lines to the values below.\n' +
      '     (The desktop app does it for you: Server settings > Save to my server.) -->\n<variables>\n' +
      vals.map((x) => `\t<var name="${x.name}" type="${x.type}" value="${x.value}"/>`).join('\n') + '\n</variables>\n';
  }

  // 4_World: spawning a vehicle with all its parts (fixed spots and the /car command)
  function vehiclesScript(p, mod) {
    let code =
`// Ready-to-drive vehicles: every part fitted and every fluid full.
class ${mod}_Vehicles
{
	// With onlyIfEmpty the vehicle is skipped when one of the same kind is already within 10 m.
	// Vehicles are saved between restarts, so this keeps one at each spot instead of piling them up.
	static EntityAI Spawn(string type, vector position, float yaw, array<string> parts, bool onlyIfEmpty)
	{
		vector pos = position;
		pos[1] = GetGame().SurfaceY(pos[0], pos[2]);
		if (onlyIfEmpty)
		{
			array<Object> near = new array<Object>;
			GetGame().GetObjectsAtPosition(pos, 10, near, null);
			foreach (Object o : near)
			{
				if (o && o.IsKindOf(type))
					return null;
			}
		}
		EntityAI car = EntityAI.Cast(GetGame().CreateObjectEx(type, pos, ECE_PLACE_ON_SURFACE));
		if (!car)
		{
			Print("[${mod}] Could not spawn vehicle: " + type);
			return null;
		}
		vector ori = car.GetOrientation();
		ori[0] = yaw;
		car.SetOrientation(ori);
		foreach (string part : parts)
		{
			car.GetInventory().CreateAttachment(part);
		}
		Car c = Car.Cast(car);
		if (c)
		{
			c.Fill(CarFluid.FUEL, c.GetFluidCapacity(CarFluid.FUEL));
			c.Fill(CarFluid.OIL, c.GetFluidCapacity(CarFluid.OIL));
			c.Fill(CarFluid.BRAKE, c.GetFluidCapacity(CarFluid.BRAKE));
			c.Fill(CarFluid.COOLANT, c.GetFluidCapacity(CarFluid.COOLANT));
		}
		return car;
	}
`;
    if (adminOn(p, 'car')) {
      code += `
	// The vehicles admins can spawn with /car. An empty name gives the first one.
	static bool Preset(string name, out string type, out array<string> parts)
	{
		parts = new array<string>;
`;
      VEHICLES.forEach((v, i) => {
        code += `\t\t${i ? 'else if' : 'if'} (name == ${es(v.id)}${i ? '' : ' || name == ""'})\n\t\t{\n\t\t\ttype = ${es(v.type)};\n`;
        for (const part of vehicleParts(v.parts)) code += `\t\t\tparts.Insert(${es(part)});\n`;
        code += '\t\t}\n';
      });
      code += '\t\telse\n\t\t\treturn false;\n\t\treturn true;\n\t}\n';
    }
    return code + '}\n';
  }

  // 5_Mission: MissionServer pieces for vehicles, airdrops and admin commands
  function serverExtras(p, mod, tellAll, onInit, fields, methods, live, run) {
    const cars = activeVehicles(p);
    if (cars.length) {
      // a minute after start-up, once the saved vehicles have loaded, so the "spot is empty" check sees them
      onInit.push(`		GetGame().GetCallQueue(CALL_CATEGORY_GAMEPLAY).CallLater(${mod}_SpawnVehicles, 60000, false);`);
      let body = `	// Vehicles at fixed spots (Vehicles page). A minute after start-up, each empty spot gets one.\n\tvoid ${mod}_SpawnVehicles()\n\t{\n`;
      cars.forEach((v, i) => {
        body += v.parts.length ? `\t\tarray<string> parts${i} = {${v.parts.map(es).join(', ')}};\n` : `\t\tarray<string> parts${i} = new array<string>;\n`;
        body += `\t\t${mod}_Vehicles.Spawn(${es(v.type)}, "${v.x} 0 ${v.z}", ${v.yaw}, parts${i}, true);\n`;
      });
      methods.push(body + '\t}');
      run.push({ key: 'vehicles', label: 'Spawn your vehicles now (empty spots only)', code: `${mod}_SpawnVehicles();` });
    }

    const a = p.features && p.features.airdrop;
    const drops = a && a.enabled ? dropPoints(a.points) : [];
    const loot = a ? lines(a.items).filter(validCls) : [];
    if (drops.length && loot.length) {
      const mins = Math.max(5, num(a.minutes) || 60);
      const count = Math.max(1, Math.min(50, Math.round(num(a.count) || 8)));
      const life = Math.max(5, num(a.lifetime) || 45);
      onInit.push(`		GetGame().GetCallQueue(CALL_CATEGORY_GAMEPLAY).CallLater(${mod}_AirdropTimer, ${Math.round(mins * 60000)}, true);`);
      live.push({ key: 'airdrop', label: 'Airdrops' });
      run.push({ key: 'airdrop', label: 'Drop a supply crate now', code: `${mod}_Airdrop();` });
      methods.push(`	void ${mod}_AirdropTimer()\n\t{\n\t\tif (${mod}_Live.On("airdrop"))\n\t\t\t${mod}_Airdrop();\n\t}`);
      let body = `	// Airdrops: every ${mins} minutes a crate with ${count} random items lands at one of your drop points.\n\tvoid ${mod}_Airdrop()\n\t{\n`;
      body += '\t\tarray<vector> points = new array<vector>;\n\t\tarray<string> names = new array<string>;\n';
      drops.forEach((d) => {
        body += `\t\tpoints.Insert(Vector(${d.x}, 0, ${d.z}));\n\t\tnames.Insert(${es(d.name || `${Math.round(d.x)} / ${Math.round(d.z)}`)});\n`;
      });
      body += `\t\tint pick = Math.RandomInt(0, points.Count());
		vector pos = points[pick];
		pos[1] = GetGame().SurfaceY(pos[0], pos[2]);
		EntityAI crate = EntityAI.Cast(GetGame().CreateObjectEx(${es(trim(a.container) || 'SeaChest')}, pos, ECE_PLACE_ON_SURFACE));
		if (!crate)
		{
			Print("[${mod}] Airdrop: could not spawn the crate");
			return;
		}
		crate.SetLifetime(${Math.round(life * 60)});
		array<string> loot = {${loot.map(es).join(', ')}};
		for (int i = 0; i < ${count}; i++)
		{
			crate.GetInventory().CreateInInventory(loot.GetRandomElement());
		}
`;
      if (a.smoke) {
        body += `		// red smoke so players can find it
		vector smokePos = pos;
		smokePos[0] = smokePos[0] + 2;
		Object smoke = GetGame().CreateObjectEx("M18SmokeGrenade_Red", smokePos, ECE_PLACE_ON_SURFACE);
		if (smoke)
			GetGame().GameScript.CallFunction(smoke, "Unpin", null, 0);
`;
      }
      body += `		Print("[${mod}] Airdrop at " + names[pick]);
		string text = ${es(trim(a.message) || 'A supply crate landed at')} + " " + names[pick] + ".";
${tellAll('Airdrop', 'text', 12)}
	}`;
      methods.push(body);
    }

    const ad = p.admin;
    if (ad && ad.enabled && adminIds(p).length) {
      const on = (id) => adminOn(p, id);
      const ids = adminIds(p);
      live.push({ key: 'admin', label: 'Admin chat commands' });
      fields.push(`	protected ref array<string> m_${mod}_God = new array<string>;`);
      methods.push(
`	// Admin chat commands. Admins (by Steam64 ID) type them in chat, for example /heal or /tp 6500 2500.
	override void OnEvent(EventType eventTypeId, Param params)
	{
		super.OnEvent(eventTypeId, params);
		if (eventTypeId != ChatMessageEventTypeID || !${mod}_Live.On("admin"))
			return;
		ChatMessageEventParams chat = ChatMessageEventParams.Cast(params);
		if (!chat)
			return;
		string text = chat.param3;
		text = text.Trim();
		if (text.Length() < 2 || text.Substring(0, 1) != "/")
			return;
		PlayerBase admin = ${mod}_FindAdmin(chat.param2);
		if (admin)
			${mod}_AdminCommand(admin, text.Substring(1, text.Length() - 1));
	}

	// The player who sent a chat message, if they are an admin. Two players with that name: nobody (no guessing).
	PlayerBase ${mod}_FindAdmin(string name)
	{
		array<string> admins = {${ids.map(es).join(', ')}};
		array<Man> players = new array<Man>;
		GetGame().GetPlayers(players);
		PlayerBase found;
		int matches = 0;
		foreach (Man m : players)
		{
			PlayerBase pb = PlayerBase.Cast(m);
			if (pb && pb.GetIdentity() && pb.GetIdentity().GetName() == name)
			{
				found = pb;
				matches++;
			}
		}
		if (matches != 1)
			return null;
		if (admins.Find(found.GetIdentity().GetPlainId()) < 0)
			return null;
		return found;
	}

	// A player by name; part of the name is enough when only one player matches.
	PlayerBase ${mod}_FindPlayer(string part)
	{
		string want = part;
		want.ToLower();
		array<Man> players = new array<Man>;
		GetGame().GetPlayers(players);
		PlayerBase found;
		int matches = 0;
		foreach (Man m : players)
		{
			PlayerBase pb = PlayerBase.Cast(m);
			if (!pb || !pb.GetIdentity())
				continue;
			string name = pb.GetIdentity().GetName();
			name.ToLower();
			if (name == want)
				return pb;
			if (name.Contains(want))
			{
				found = pb;
				matches++;
			}
		}
		if (matches == 1)
			return found;
		return null;
	}

	void ${mod}_Tell(PlayerBase player, string text)
	{
		NotificationSystem.SendNotificationToPlayerExtended(player, 6, "Admin", text);
	}

	void ${mod}_AdminCommand(PlayerBase admin, string line)
	{
		array<string> args = new array<string>;
		line.Split(" ", args);
		for (int i = args.Count() - 1; i >= 0; i--)
		{
			if (args[i] == "")
				args.Remove(i);
		}
		if (args.Count() == 0)
			return;
		string cmd = args[0];
		cmd.ToLower();
		string rest = "";
		for (int j = 1; j < args.Count(); j++)
		{
			if (j > 1)
				rest = rest + " ";
			rest = rest + args[j];
		}
		Print("[${mod}] Admin " + admin.GetIdentity().GetName() + " (" + admin.GetIdentity().GetPlainId() + "): /" + line);
		PlayerBase target = admin;
		if (rest != "" && (cmd == "heal" || cmd == "goto" || cmd == "bring" || cmd == "kick"))
		{
			target = ${mod}_FindPlayer(rest);
			if (!target)
			{
				${mod}_Tell(admin, "No single player matches \\"" + rest + "\\".");
				return;
			}
		}
${[
  on('heal') && `		if (cmd == "heal")
		{
			target.SetHealth("", "", target.GetMaxHealth("", ""));
			target.SetHealth("", "Blood", target.GetMaxHealth("", "Blood"));
			target.SetHealth("", "Shock", target.GetMaxHealth("", "Shock"));
			if (target.GetStatEnergy())
				target.GetStatEnergy().Set(target.GetStatEnergy().GetMax());
			if (target.GetStatWater())
				target.GetStatWater().Set(target.GetStatWater().GetMax());
			if (target.GetBleedingManagerServer())
				target.GetBleedingManagerServer().RemoveAllSources();
			target.RemoveAllAgents();
			${mod}_Tell(admin, "Healed " + target.GetIdentity().GetName() + ".");
			return;
		}`,
  on('god') && `		if (cmd == "god")
		{
			string id = admin.GetIdentity().GetPlainId();
			if (m_${mod}_God.Find(id) >= 0)
			{
				m_${mod}_God.RemoveItem(id);
				admin.SetAllowDamage(true);
				${mod}_Tell(admin, "God mode off: you can be hurt again.");
			}
			else
			{
				m_${mod}_God.Insert(id);
				admin.SetAllowDamage(false);
				${mod}_Tell(admin, "God mode on: you can't be hurt.");
			}
			return;
		}`,
  on('tp') && `		if (cmd == "tp")
		{
			if (args.Count() < 3)
			{
				${mod}_Tell(admin, "Type /tp x z, for example /tp 6500 2500");
				return;
			}
			float tx = args[1].ToFloat();
			float tz = args[args.Count() - 1].ToFloat();
			admin.SetPosition(Vector(tx, GetGame().SurfaceY(tx, tz), tz));
			return;
		}`,
  on('goto') && `		if (cmd == "goto" && target != admin)
		{
			admin.SetPosition(target.GetPosition());
			return;
		}`,
  on('bring') && `		if (cmd == "bring" && target != admin)
		{
			target.SetPosition(admin.GetPosition());
			${mod}_Tell(target, "An admin brought you here.");
			return;
		}`,
  on('kick') && `		if (cmd == "kick" && target != admin)
		{
			string kicked = target.GetIdentity().GetName();
			GetGame().DisconnectPlayer(target.GetIdentity());
			${mod}_Tell(admin, "Kicked " + kicked + ".");
			return;
		}`,
  on('spawn') && `		if (cmd == "spawn")
		{
			if (args.Count() < 2)
			{
				${mod}_Tell(admin, "Type /spawn ClassName or /spawn ClassName 5");
				return;
			}
			int count = 1;
			if (args.Count() > 2)
				count = Math.Clamp(args[2].ToInt(), 1, 50);
			int made = 0;
			for (int n = 0; n < count; n++)
			{
				EntityAI item = admin.GetInventory().CreateInInventory(args[1]);
				if (!item)
					item = EntityAI.Cast(GetGame().CreateObjectEx(args[1], admin.GetPosition(), ECE_PLACE_ON_SURFACE));
				if (item)
					made++;
			}
			if (made == 0)
				${mod}_Tell(admin, "Couldn't spawn " + args[1] + ". Check the class name.");
			else
				${mod}_Tell(admin, "Spawned " + made.ToString() + " x " + args[1] + ".");
			return;
		}`,
  on('car') && `		if (cmd == "car")
		{
			string carName = "";
			if (args.Count() > 1)
				carName = args[1];
			carName.ToLower();
			string carType;
			array<string> carParts;
			if (!${mod}_Vehicles.Preset(carName, carType, carParts))
			{
				${mod}_Tell(admin, "Pick one: ${VEHICLES.map((v) => v.id).join(', ')}");
				return;
			}
			vector front = admin.GetPosition() + admin.GetDirection() * 6;
			vector facing = admin.GetOrientation();
			${mod}_Vehicles.Spawn(carType, front, facing[0], carParts, false);
			return;
		}`,
  on('time') && `		if (cmd == "time" || cmd == "day" || cmd == "night")
		{
			int hour = 12;
			if (cmd == "night")
				hour = 0;
			if (cmd == "time" && args.Count() > 1)
				hour = Math.Clamp(args[1].ToInt(), 0, 23);
			int year;
			int month;
			int day;
			int oldHour;
			int minute;
			GetGame().GetWorld().GetDate(year, month, day, oldHour, minute);
			GetGame().GetWorld().SetDate(year, month, day, hour, 0);
			${mod}_Tell(admin, "Time set to " + hour.ToString() + ":00.");
			return;
		}`,
  on('weather') && `		if (cmd == "clear" || cmd == "rain")
		{
			Weather weather = GetGame().GetWeather();
			if (cmd == "clear")
			{
				weather.GetOvercast().Set(0, 30, 600);
				weather.GetRain().Set(0, 30, 600);
				weather.GetFog().Set(0, 30, 600);
			}
			else
			{
				weather.GetOvercast().Set(0.9, 30, 600);
				weather.GetRain().Set(0.8, 30, 600);
			}
			return;
		}`,
  on('msg') && `		if (cmd == "msg" && rest != "")
		{
			string text = rest;
${tellAll('Server', 'text', 12).replace(/^/gm, '\t')}
			return;
		}`,
  on('players') && `		if (cmd == "players")
		{
			array<Man> online = new array<Man>;
			GetGame().GetPlayers(online);
			string list = "";
			foreach (Man p : online)
			{
				if (!p || !p.GetIdentity())
					continue;
				if (list != "")
					list = list + ", ";
				list = list + p.GetIdentity().GetName();
			}
			${mod}_Tell(admin, online.Count().ToString() + " online: " + list);
			return;
		}`,
  on('pos') && `		if (cmd == "pos")
		{
			vector here = admin.GetPosition();
			int px = here[0];
			int pz = here[2];
			${mod}_Tell(admin, "You are at " + px.ToString() + " " + pz.ToString());
			return;
		}`,
].filter(Boolean).join('\n')}
		${mod}_Tell(admin, "Unknown command: /" + cmd);
	}`);
    }
  }

  // extra README sections
  function extrasReadme(p, mod) {
    let s = '';
    const cars = activeVehicles(p);
    if (cars.length) s += `\nVEHICLES\n  ${cars.length} ready-to-drive vehicle spot${cars.length > 1 ? 's' : ''}. A minute after the server starts, each empty spot gets a vehicle with every part\n  fitted and full fluids. A vehicle that is driven away is replaced at the next restart.\n`;
    const a = p.features && p.features.airdrop;
    if (a && a.enabled) s += `\nAIRDROPS\n  Every ${num(a.minutes) || 60} minutes a crate lands at one of ${dropPoints(a.points).length} drop points, and everyone is told where.\n  Crates disappear after ${num(a.lifetime) || 45} minutes.\n`;
    if (p.admin && p.admin.enabled) {
      s += `\nADMIN COMMANDS\n  Admins (Steam64 IDs): ${adminIds(p).join(', ') || '(none yet)'}\n  Type these in the game's chat:\n`;
      s += ADMIN_COMMANDS.filter((c) => adminOn(p, c.id)).map((c) => `    ${c.usage.padEnd(30)} ${c.what}`).join('\n') + '\n';
      s += '  Every command is written to the server\'s script log with the admin\'s name and Steam ID.\n';
    }
    if (buildEvents(p)) s += `\nEVENTS\n  server\\events.xml changes ${Object.keys(p.events || {}).length} events (vehicles, crash sites, infected...). It is installed like types.xml:\n  into the mission's ${mod.toLowerCase()}_ce folder, listed in cfgeconomycore.xml with type="events".\n`;
    if (globalValues(p).length) s += `\nECONOMY SETTINGS\n  server\\globals_changes.xml lists ${globalValues(p).length} values to change in mpmissions\\<mission>\\db\\globals.xml.\n  "Install to my server" in the desktop app changes them for you (with a backup).\n`;
    return s;
  }

  // placed objects as init.c lines in the DayZ Editor format, for other tools or a mission's init.c
  function objectsInitC(list) {
    const objs = (list || []).filter((o) => validCls(trim(o.type)) && xz(o.pos));
    if (!objs.length) return '';
    return '// Placed objects from DayZ Mod Maker. DayZ Editor can import these lines (File > Import).\n' +
      '// Objects placed on the map have height 0: the mod puts them on the ground, other tools may not.\n' +
      objs.map((o) => { const k = scaleOf(o); return `SpawnObject(${es(trim(o.type))}, "${vec(o.pos)}", "${vec(o.ori)}", ${Number.isInteger(k) ? k.toFixed(1) : k});`; }).join('\n') + '\n';
  }

  function hasEffects(e) { return !!e && (num(e.health) || num(e.blood) || num(e.shock) || e.cure || e.bleeding); }

  // ---------------------------------------------------------------- scripts
  function buildScripts(p, mod) {
    const f = p.features;
    const out = { game: [], world: [], mission: [] };
    // live: features the Test menu can switch on and off while the server runs; run: timed features it can run now
    const live = [];
    const run = [];

    // ----- 4_World: stamina
    if (f.noStamina) {
      out.world.push({ name: 'Stamina.c', code:
`// Unlimited stamina: stamina never drains.
modded class StaminaHandler
{
	override void DepleteStamina(EStaminaModifiers modifier, float dT = -1)
	{
		// switched off in the Test menu: normal stamina
		if (!${mod}_Live.On("stamina"))
			super.DepleteStamina(modifier, dT);
	}
}
` });
      live.push({ key: 'stamina', label: 'Unlimited stamina' });
    }

    // ----- 4_World: PlayerBase (vitals + kill feed)
    const pb = [];
    if (f.noVitals) {
      live.push({ key: 'vitals', label: 'No hunger or thirst' });
      pb.push(
`	// No hunger or thirst: keep food and water topped up.
	override void OnScheduledTick(float deltaTime)
	{
		super.OnScheduledTick(deltaTime);
		if (!GetGame().IsServer() || !${mod}_Live.On("vitals"))
			return;
		if (GetStatEnergy())
			GetStatEnergy().Set(GetStatEnergy().GetMax());
		if (GetStatWater())
			GetStatWater().Set(GetStatWater().GetMax());
	}`);
    }
    if (f.killfeed) {
      live.push({ key: 'killfeed', label: 'Kill feed' });
      pb.push(
`	// Kill feed: tells every player who died, who killed them and from how far.
	override void EEKilled(Object killer)
	{
		super.EEKilled(killer);
		if (!GetGame().IsServer() || !${mod}_Live.On("killfeed"))
			return;

		string victimName = "A survivor";
		if (GetIdentity())
			victimName = GetIdentity().GetName();
		string msg = victimName + " died";

		EntityAI killerEnt = EntityAI.Cast(killer);
		if (killerEnt)
		{
			PlayerBase killerPlayer = PlayerBase.Cast(killerEnt.GetHierarchyRootPlayer());
			if (killerPlayer && killerPlayer != this && killerPlayer.GetIdentity())
			{
				int dist = vector.Distance(killerPlayer.GetPosition(), GetPosition());
				string weapon = "";
				if (killerEnt != killerPlayer)
					weapon = killerEnt.GetDisplayName();
				else if (killerPlayer.GetItemInHands())
					weapon = killerPlayer.GetItemInHands().GetDisplayName();
				msg = killerPlayer.GetIdentity().GetName() + " killed " + victimName;
				if (weapon != "")
					msg = msg + " with " + weapon;
				msg = msg + " (" + dist.ToString() + " m)";
			}
			else if (!killerPlayer && killerEnt.IsInherited(ZombieBase))
			{
				msg = victimName + " was killed by infected";
			}
		}

		array<Man> players = new array<Man>;
		GetGame().GetPlayers(players);
		foreach (Man m : players)
		{
			if (m)
				NotificationSystem.SendNotificationToPlayerExtended(m, 6, "Kill feed", msg);
		}
	}`);
    }
    const zones = activeZones(p);
    if (zones.length) pb.unshift('\t// Which safe zone this player is in (-1 = none). Used by the safe zone checker in MissionServer.\n\tint m_' + mod + '_Zone = -1;');
    if (pb.length) out.world.push({ name: 'PlayerBase.c', code: 'modded class PlayerBase\n{\n' + pb.join('\n\n') + '\n}\n' });

    // ----- 4_World: eat / drink effects for new items
    const eff = (p.items || []).filter((it) => trim(it.cls) && (it.kind === 'food' || it.kind === 'drink') && hasEffects(it.effects));
    if (eff.length) {
      let code = '// Effects when players eat or drink these items. Scaled by how much of the item each bite uses.\n';
      code += 'modded class Edible_Base\n{\n\toverride void OnConsume(float amount, PlayerBase consumer)\n\t{\n\t\tsuper.OnConsume(amount, consumer);\n';
      code += `\t\tif (!GetGame().IsServer() || !consumer || !${mod}_Live.On("effects"))\n\t\t\treturn;\n\t\tstring type = GetType();\n`;
      live.push({ key: 'effects', label: 'Food and drink effects' });
      code += '\t\tfloat share = 1;\n\t\tif (GetQuantityMax() > 0)\n\t\t\tshare = amount / GetQuantityMax();\n';
      eff.forEach((it, i) => {
        const e = it.effects;
        code += `\t\t${i ? 'else if' : 'if'} (type == ${es(trim(it.cls))})\n\t\t{\n`;
        if (num(e.health)) code += `\t\t\tconsumer.AddHealth("", "Health", ${num(e.health)} * share);\n`;
        if (num(e.blood)) code += `\t\t\tconsumer.AddHealth("", "Blood", ${num(e.blood)} * share);\n`;
        if (num(e.shock)) code += `\t\t\tconsumer.AddHealth("", "Shock", ${num(e.shock)} * share);\n`;
        if (e.cure) code += '\t\t\tconsumer.RemoveAllAgents();\n';
        if (e.bleeding) code += '\t\t\tif (consumer.GetBleedingManagerServer())\n\t\t\t\tconsumer.GetBleedingManagerServer().RemoveAllSources();\n';
        code += '\t\t}\n';
      });
      code += '\t}\n}\n';
      out.world.push({ name: 'ItemEffects.c', code });
    }

    // ----- 4_World: removed map objects (client + server)
    const rem = activeRemovals(p);
    if (rem.length) {
      let code = `// Map edits: removes buildings, trees and other map objects.
// The map is loaded on the server and in every player's game, so this runs on both:
// from MissionServer (server) and MissionGameplay (players). That's why players need this mod too.
class ${mod}_MapEdits
{
	static void Apply()
	{
`;
      rem.forEach((r) => {
        const at = `"${r.x} ${r.y} ${r.z}", ${r.radius}`;
        if (r.type && isModel(r.type)) code += `		RemoveModel(${es(modelPath(r.type))}, ${at});\n`;
        else if (r.type) code += `		Remove(${es(r.type)}, ${at});\n`;
        else if (r.what === 'nature') code += `		ClearNature(${at});\n`;
        else code += `		Clear(${at});\n`;
      });
      code += `	}

	// objects found near a point; a height of 0 means "on the ground"
	static array<Object> Near(vector pos, float radius)
	{
		vector at = pos;
		if (at[1] == 0)
			at[1] = GetGame().SurfaceY(at[0], at[2]);
		array<Object> found = new array<Object>;
		GetGame().GetObjectsAtPosition(at, radius, found, null);
		return found;
	}

	// removes every object of one class near a point
	static void Remove(string type, vector pos, float radius)
	{
		array<Object> found = Near(pos, radius);
		foreach (Object obj : found)
		{
			if (obj && obj.GetType() == type)
				GetGame().ObjectDelete(obj);
		}
	}

	// removes map objects with this model file (rocks, trees, anything without a class name) near a point
	static void RemoveModel(string model, vector pos, float radius)
	{
		string want = Shape(model);
		array<Object> found = Near(pos, radius);
		foreach (Object obj : found)
		{
			if (!obj || obj.IsInherited(Man) || obj.IsInherited(ItemBase) || obj.IsInherited(Transport))
				continue;
			string shape = Shape(obj.GetShapeName());
			if (shape != "" && shape == want)
				GetGame().ObjectDelete(obj);
		}
	}

	// the model's file name in lower case ("t_acer2s.p3d"): the same model matches however its folder is written
	static string Shape(string path)
	{
		string s = path;
		s.ToLower();
		s.Replace("/", "\\\\");
		int cut = s.LastIndexOf("\\\\");
		if (cut >= 0)
			s = s.Substring(cut + 1, s.Length() - cut - 1);
		return s;
	}

	// removes only trees, bushes and rocks in a circle
	static void ClearNature(vector pos, float radius)
	{
		array<Object> found = Near(pos, radius);
		foreach (Object obj : found)
		{
			if (obj && (obj.IsTree() || obj.IsBush() || obj.IsRock()))
				GetGame().ObjectDelete(obj);
		}
	}

	// removes buildings, walls, trees, bushes and rocks in a circle, but never players, items, vehicles or bases
	static void Clear(vector pos, float radius)
	{
		array<Object> found = Near(pos, radius);
		foreach (Object obj : found)
		{
			if (!obj || obj.IsInherited(Man) || obj.IsInherited(ItemBase) || obj.IsInherited(Transport) || obj.IsInherited(BaseBuildingBase))
				continue;
			if (obj.IsTree() || obj.IsBush() || obj.IsRock() || obj.IsBuilding() || obj.GetType() == "")
				GetGame().ObjectDelete(obj);
		}
	}
}
`;
      out.world.push({ name: 'MapEdits.c', code });
      out.mission.push({ name: 'MissionGameplay.c', code:
`// Applies the map edits in each player's game (the server does the same in MissionServer).
modded class MissionGameplay
{
	override void OnInit()
	{
		super.OnInit();
		${mod}_MapEdits.Apply();
	}
}
` });
    }

    // ----- 4_World: indestructible base building
    if (f.baseNoDamage || f.tentsNoDamage) {
      let code = '// Base building can\'t be damaged (no raiding by force). Players can still dismantle their own builds.\n';
      if (f.baseNoDamage) code += 'modded class BaseBuildingBase\n{\n\toverride void EEInit()\n\t{\n\t\tsuper.EEInit();\n\t\tif (GetGame().IsServer())\n\t\t\tSetAllowDamage(false);\n\t}\n}\n';
      if (f.tentsNoDamage) code += (f.baseNoDamage ? '\n' : '') + 'modded class TentBase\n{\n\toverride void EEInit()\n\t{\n\t\tsuper.EEInit();\n\t\tif (GetGame().IsServer())\n\t\t\tSetAllowDamage(false);\n\t}\n}\n';
      out.world.push({ name: 'BaseBuilding.c', code });
    }

    // ----- 4_World: recipes
    const recipes = (p.recipes || []).filter((r) => trim(r.result) && r.ing && lines(String(r.ing[0].items).split(',')).length);
    if (recipes.length) {
      let code = '// Crafting recipes. Each class is one recipe; they are registered at the bottom.\n\n';
      recipes.forEach((r, i) => {
        const rc = `${mod}_Recipe${i + 1}`;
        code += `class ${rc} extends RecipeBase\n{\n${T}override void Init()\n${T}{\n`;
        code += `${T}${T}m_Name = ${es(r.name || 'Craft ' + r.result)};\n`;
        code += `${T}${T}m_IsInstaRecipe = ${r.instant ? 'true' : 'false'};\n`;
        code += `${T}${T}m_AnimationLength = ${Math.max(0.5, num(r.seconds) ?? 2)};\n\n`;
        for (let k = 0; k < 2; k++) {
          const ing = r.ing[k] || { items: '' };
          const names = String(ing.items || '').split(',').map(trim).filter(Boolean);
          code += `${T}${T}// ingredient ${k + 1}\n`;
          code += `${T}${T}m_MinDamageIngredient[${k}] = -1;\n${T}${T}m_MaxDamageIngredient[${k}] = 3;\n`;
          code += `${T}${T}m_MinQuantityIngredient[${k}] = ${ing.use === 'amount' ? Math.max(1, num(ing.amount) ?? 1) : -1};\n`;
          code += `${T}${T}m_MaxQuantityIngredient[${k}] = -1;\n`;
          names.forEach((n) => { code += `${T}${T}InsertIngredient(${k}, ${es(n)});\n`; });
          code += `${T}${T}m_IngredientAddHealth[${k}] = 0;\n${T}${T}m_IngredientSetHealth[${k}] = -1;\n`;
          code += `${T}${T}m_IngredientAddQuantity[${k}] = ${ing.use === 'amount' ? -Math.max(1, num(ing.amount) ?? 1) : 0};\n`;
          code += `${T}${T}m_IngredientDestroy[${k}] = ${ing.use === 'destroy' ? 'true' : 'false'};\n\n`;
        }
        const count = Math.max(1, Math.min(10, num(r.count) ?? 1));
        for (let k = 0; k < count; k++) {
          code += `${T}${T}AddResult(${es(trim(r.result))});\n`;
          code += `${T}${T}m_ResultSetFullQuantity[${k}] = false;\n${T}${T}m_ResultSetQuantity[${k}] = -1;\n`;
          code += `${T}${T}m_ResultSetHealth[${k}] = -1;\n${T}${T}m_ResultInheritsHealth[${k}] = -1;\n`;
          code += `${T}${T}m_ResultInheritsColor[${k}] = -1;\n${T}${T}m_ResultToInventory[${k}] = -2;\n`;
          code += `${T}${T}m_ResultReplacesIngredient[${k}] = -1;\n`;
        }
        code += `${T}}\n\n${T}override bool CanDo(ItemBase ingredients[], PlayerBase player)\n${T}{\n${T}${T}return true;\n${T}}\n\n`;
        code += `${T}override void Do(ItemBase ingredients[], PlayerBase player, array<ItemBase> results, float specialty_weight)\n${T}{\n${T}}\n}\n\n`;
      });
      code += `modded class PluginRecipesManager\n{\n${T}override void RegisterRecipies()\n${T}{\n${T}${T}super.RegisterRecipies();\n`;
      recipes.forEach((r, i) => { code += `${T}${T}RegisterRecipe(new ${mod}_Recipe${i + 1});\n`; });
      code += `${T}}\n}\n`;
      out.world.push({ name: 'Recipes.c', code });
    }

    // ----- 4_World: vehicles with all their parts
    if (activeVehicles(p).length || (adminOn(p, 'car') && adminIds(p).length)) out.world.push({ name: 'Vehicles.c', code: vehiclesScript(p, mod) });

    // ----- 5_Mission: MissionServer
    const fields = [], onInit = [], onConnect = [], onDisconnect = [], methods = [];
    const tellAll = (title, expr, secs) =>
`		array<Man> everyone = new array<Man>;
		GetGame().GetPlayers(everyone);
		foreach (Man m : everyone)
		{
			if (m)
				NotificationSystem.SendNotificationToPlayerExtended(m, ${secs || 8}, ${es(title)}, ${expr});
		}`;
    if (f.welcome && f.welcome.enabled) {
      live.push({ key: 'welcome', label: 'Welcome message (on joining)' });
      const parts = String(f.welcome.text || '').split('{name}').map(es);
      onConnect.push(
`		if (identity && ${mod}_Live.On("welcome"))
		{
			string welcomeText = ${parts.join(' + identity.GetName() + ')};
			NotificationSystem.SendNotificationToPlayerIdentityExtended(identity, ${Math.max(3, num(f.welcome.seconds) ?? 12)}, ${es(f.welcome.title || 'Welcome')}, welcomeText);
		}`);
    }
    if (f.joinLeave) {
      live.push({ key: 'joinleave', label: 'Join and leave messages' });
      onConnect.push(`		if (identity && ${mod}_Live.On("joinleave"))\n		{\n			string joinText = identity.GetName() + " joined the server";\n	${tellAll('Players', 'joinText', 5).replace(/\n/g, '\n\t')}\n		}`);
      onDisconnect.push(`		if (player && player.GetIdentity() && ${mod}_Live.On("joinleave"))\n		{\n			string leaveText = player.GetIdentity().GetName() + " left the server";\n	${tellAll('Players', 'leaveText', 5).replace(/\n/g, '\n\t')}\n		}`);
    }
    if (f.time && f.time.mode === 'fixed') {
      const hour = Math.max(0, Math.min(23, Math.round(num(f.time.hour) ?? 12)));
      onInit.push(`		${mod}_SetTime();`);
      live.push({ key: 'time', label: 'Fixed time of day' });
      run.push({ key: 'time', label: 'Set the fixed time now', code: `${mod}_SetTime();` });
      onInit.push(`		GetGame().GetCallQueue(CALL_CATEGORY_GAMEPLAY).CallLater(${mod}_SetTime, 600000, true);`);
      methods.push(
`	// Time of day stays around ${String(hour).padStart(2, '0')}:00 (reset every 10 minutes).
	void ${mod}_SetTime()
	{
		if (!${mod}_Live.On("time"))
			return;
		int year;
		int month;
		int day;
		int hour;
		int minute;
		GetGame().GetWorld().GetDate(year, month, day, hour, minute);
		GetGame().GetWorld().SetDate(year, month, day, ${hour}, 0);
	}`);
    }
    const rs = f.restart || {};
    const warns = String(rs.warnings || '').split(/[\s,]+/).map(Number).filter((x) => Number.isFinite(x) && x > 0);
    if (rs.enabled && num(rs.hours) > 0 && warns.length) {
      const total = Math.round(num(rs.hours) * 60);
      live.push({ key: 'restart', label: 'Restart warnings' });
      run.push({ key: 'restart', label: 'Show a 5-minute restart warning now', code: `${mod}_RestartWarning(5);` });
      warns.filter((w) => w < total).forEach((w) => {
        onInit.push(`		GetGame().GetCallQueue(CALL_CATEGORY_GAMEPLAY).CallLater(${mod}_RestartWarning, ${(total - w) * 60000}, false, ${Math.round(w)});`);
      });
      methods.push(
`	// Restart warnings, counted from server start. Your host or restart tool does the actual restart every ${num(rs.hours)} h.
	void ${mod}_RestartWarning(int minutes)
	{
		if (!${mod}_Live.On("restart"))
			return;
		string text = "Server restarts in " + minutes.ToString() + " minute";
		if (minutes != 1)
			text = text + "s";
${tellAll('Restart', 'text', 12)}
	}`);
    }
    if (zones.length) {
      const z = f.zones;
      live.push({ key: 'zones', label: 'Safe zones' });
      onInit.push(`		GetGame().GetCallQueue(CALL_CATEGORY_GAMEPLAY).CallLater(${mod}_CheckZones, 2000, true);`);
      if (z.clearAI) onInit.push(`		GetGame().GetCallQueue(CALL_CATEGORY_GAMEPLAY).CallLater(${mod}_ClearZones, 10000, true);`);
      let body = `	// Safe zones: ${zones.map((x) => x.name).join(', ').replace(/[\r\n]+/g, ' ')}\n`;
      body += `	void ${mod}_ZoneSetup(out array<vector> centers, out array<float> radii, out array<string> names)\n\t{\n`;
      body += '\t\tcenters = new array<vector>;\n\t\tradii = new array<float>;\n\t\tnames = new array<string>;\n';
      zones.forEach((x) => {
        body += `\t\tcenters.Insert(Vector(${x.x}, 0, ${x.z}));\n\t\tradii.Insert(${x.radius});\n\t\tnames.Insert(${es(x.name)});\n`;
      });
      body += '\t}\n\n';
      body +=
`	void ${mod}_CheckZones()
	{
		bool zonesOn = ${mod}_Live.On("zones");
		array<vector> centers;
		array<float> radii;
		array<string> names;
		${mod}_ZoneSetup(centers, radii, names);
		array<Man> players = new array<Man>;
		GetGame().GetPlayers(players);
		foreach (Man m : players)
		{
			PlayerBase pb = PlayerBase.Cast(m);
			if (!pb || !pb.IsAlive())
				continue;
			vector pos = pb.GetPosition();
			int inside = -1;
			for (int i = 0; i < centers.Count(); i++)
			{
				vector center = centers[i];
				float dx = pos[0] - center[0];
				float dz = pos[2] - center[2];
				if (dx * dx + dz * dz <= radii[i] * radii[i])
				{
					inside = i;
					break;
				}
			}
			if (!zonesOn)
				inside = -1;
			if (inside == pb.m_${mod}_Zone)
				continue;
${z.god ? `			pb.SetAllowDamage(inside < 0);
` : ''}${z.message ? `			if (inside >= 0)
				NotificationSystem.SendNotificationToPlayerExtended(pb, 5, "Safe zone", "You entered " + names[inside] + ${es(z.god ? ". You can't be hurt here." : '.')});
			else
				NotificationSystem.SendNotificationToPlayerExtended(pb, 5, "Safe zone", "You left " + names[pb.m_${mod}_Zone] + ${es(z.god ? '. You can be hurt again.' : '.')});
` : ''}			pb.m_${mod}_Zone = inside;
		}
	}`;
      if (z.clearAI) {
        body += `

	// Removes infected and animals inside safe zones.
	void ${mod}_ClearZones()
	{
		if (!${mod}_Live.On("zones"))
			return;
		array<vector> centers;
		array<float> radii;
		array<string> names;
		${mod}_ZoneSetup(centers, radii, names);
		for (int i = 0; i < centers.Count(); i++)
		{
			vector c = centers[i];
			c[1] = GetGame().SurfaceY(c[0], c[2]);
			array<Object> found = new array<Object>;
			GetGame().GetObjectsAtPosition(c, radii[i], found, null);
			foreach (Object obj : found)
			{
				if (obj && (obj.IsInherited(ZombieBase) || obj.IsInherited(AnimalBase)))
					GetGame().ObjectDelete(obj);
			}
		}
	}`;
      }
      methods.push(body);
    }
    const msgs = lines(f.broadcast && f.broadcast.messages);
    if (f.broadcast && f.broadcast.enabled && msgs.length) {
      const ms = Math.round(Math.max(1, num(f.broadcast.minutes) ?? 20) * 60000);
      fields.push(`	protected int m_${mod}_MsgIndex;`);
      onInit.push(`		GetGame().GetCallQueue(CALL_CATEGORY_GAMEPLAY).CallLater(${mod}_BroadcastTimer, ${ms}, true);`);
      live.push({ key: 'broadcast', label: 'Server messages' });
      run.push({ key: 'broadcast', label: 'Show the next server message now', code: `${mod}_Broadcast();` });
      methods.push(`	void ${mod}_BroadcastTimer()\n\t{\n\t\tif (${mod}_Live.On("broadcast"))\n\t\t\t${mod}_Broadcast();\n\t}`);
      methods.push(
`	// Rotating server messages, shown to everyone every ${num(f.broadcast.minutes) ?? 20} min.
	void ${mod}_Broadcast()
	{
		array<string> msgs = {${msgs.map(es).join(', ')}};
		string text = msgs[m_${mod}_MsgIndex % msgs.Count()];
		m_${mod}_MsgIndex++;
		array<Man> players = new array<Man>;
		GetGame().GetPlayers(players);
		foreach (Man m : players)
		{
			if (m)
				NotificationSystem.SendNotificationToPlayerExtended(m, 10, ${es(f.broadcast.title || 'Server')}, text);
		}
	}`);
    }
    const W = { clear: [0, 0, 0], overcast: [0.6, 0, 0], rain: [0.9, 0.8, 0.1], fog: [0.4, 0, 0.6] }[f.weather];
    out.weather = W || null;
    if (W) {
      onInit.push(`		${mod}_LockWeather();`);
      run.push({ key: 'weather', label: 'Lock the weather again', code: `${mod}_LockWeather();` });
      methods.push(
`	// Weather locked to "${f.weather}".
	void ${mod}_LockWeather()
	{
		Weather weather = GetGame().GetWeather();
		weather.MissionWeather(true);
		weather.GetOvercast().SetLimits(${W[0]}, ${W[0]});
		weather.GetOvercast().Set(${W[0]}, 0, 0);
		weather.GetRain().SetLimits(${W[1]}, ${W[1]});
		weather.GetRain().Set(${W[1]}, 0, 0);
		weather.GetFog().SetLimits(${W[2]}, ${W[2]});
		weather.GetFog().Set(${W[2]}, 0, 0);
	}`);
    }
    const lo = p.loadout || {};
    const loItems = lines(lo.items).map(parseLoadoutLine).filter((x) => x.cls);
    const hands = parseLoadoutLine(lo.hands || '');
    const points = spawnPoints(lo.points);
    if (lo.enabled && (loItems.length || hands.cls || lo.clear || points.length || lo.fullStats)) {
      let body =
`	// Starting loadout. Runs after the mission's own StartingEquipSetup, so it works with any init.c.
	override void EquipCharacter(MenuDefaultCharacterData char_data)
	{
		super.EquipCharacter(char_data);
		PlayerBase player = m_player;
		if (!player || !${mod}_Live.On("loadout"))
			return;
`;
      live.push({ key: 'loadout', label: 'Starting loadout (next spawn)' });
      if (lo.clear) {
        body +=
`
		// remove the default spawn gear
		array<EntityAI> old = new array<EntityAI>;
		player.GetInventory().EnumerateInventory(InventoryTraversalType.POSTORDER, old);
		foreach (EntityAI e : old)
		{
			if (e && e != player)
				GetGame().ObjectDelete(e);
		}
`;
      }
      if (points.length) {
        body += '\n\t\t// move fresh spawns to one of your spawn points\n\t\tarray<vector> points = new array<vector>;\n';
        points.forEach((pt) => { body += `\t\tpoints.Insert(Vector(${pt.x}, 0, ${pt.z}));\n`; });
        body += '\t\tvector spawnPos = points.GetRandomElement();\n\t\tspawnPos[1] = GetGame().SurfaceY(spawnPos[0], spawnPos[2]);\n\t\tplayer.SetPosition(spawnPos);\n';
      }
      if (lo.fullStats) {
        body += '\n\t\t// start fed and hydrated\n\t\tif (player.GetStatEnergy())\n\t\t\tplayer.GetStatEnergy().Set(player.GetStatEnergy().GetMax());\n\t\tif (player.GetStatWater())\n\t\t\tplayer.GetStatWater().Set(player.GetStatWater().GetMax());\n';
      }
      body += '\n\t\tEntityAI item;\n';
      for (const it of loItems) {
        body += `\t\titem = player.GetInventory().CreateInInventory(${es(it.cls)});\n`;
        for (const c of it.children) body += `\t\tif (item) item.GetInventory().CreateInInventory(${es(c)});\n`;
      }
      if (hands.cls) {
        body += `\t\titem = player.GetHumanInventory().CreateInHands(${es(hands.cls)});\n`;
        for (const c of hands.children) body += `\t\tif (item) item.GetInventory().CreateInInventory(${es(c)});\n`;
      }
      body += '\t}';
      methods.push(body);
    }
    if (rem.length) onInit.push(`		${mod}_MapEdits.Apply();`);
    const objs = (p.objects || []).filter(objectOk);
    if (objs.length) {
      onInit.push(`		${mod}_SpawnObjects();`);
      let body = `	// World objects (buildings, props, walls, rocks, trees). Spawned fresh at every server start.\n\tvoid ${mod}_SpawnObjects()\n\t{\n`;
      for (const o of objs) {
        const t = isModel(o.type) ? modelPath(o.type) : trim(o.type);
        body += `\t\t${mod}_SpawnObject(${es(t)}, "${vec(o.pos)}", "${vec(o.ori)}", ${scaleOf(o)}, ${o.exact ? 'true' : 'false'});\n`;
      }
      body += '\t}\n\n';
      body +=
`	// exact: keep the height as it is (objects sunk into the ground or raised); otherwise a height below the ground puts it on the ground
	void ${mod}_SpawnObject(string type, vector position, vector orientation, float scale, bool exact)
	{
		vector pos = position;
		float ground = GetGame().SurfaceY(pos[0], pos[2]);
		if (!exact && pos[1] < ground)
			pos[1] = ground;
		Object obj;
		if (type.Contains("\\\\") || type.Contains("/"))
		{
			// a rock, tree or bush by its model file, the same way DayZ's object spawner does it
			obj = GetGame().CreateStaticObjectUsingP3D(type, pos, orientation, scale, false, true);
			if (!obj)
				Print("[${mod}] Could not place model: " + type);
			return;
		}
		obj = GetGame().CreateObjectEx(type, pos, ECE_SETUP | ECE_UPDATEPATHGRAPH | ECE_CREATEPHYSICS | ECE_KEEPHEIGHT);
		if (!obj)
		{
			Print("[${mod}] Could not spawn object: " + type);
			return;
		}
		obj.SetPosition(pos);
		obj.SetOrientation(orientation);
		obj.SetOrientation(obj.GetOrientation());
		if (scale != 1)
			obj.SetScale(scale);
		obj.SetFlags(EntityFlags.STATIC, false);
		obj.Update();
		obj.SetAffectPathgraph(true, false);
		if (obj.CanAffectPathgraph())
			GetGame().GetCallQueue(CALL_CATEGORY_SYSTEM).CallLater(GetGame().UpdatePathgraphRegionByObject, 100, false, obj);
	}`;
      methods.push(body);
    }
    serverExtras(p, mod, tellAll, onInit, fields, methods, live, run);
    if (fields.length || onInit.length || onConnect.length || onDisconnect.length || methods.length) {
      const parts = [];
      if (fields.length) parts.push(fields.join('\n'));
      if (onInit.length) parts.push(`\toverride void OnInit()\n\t{\n\t\tsuper.OnInit();\n${onInit.join('\n')}\n\t}`);
      if (onConnect.length) parts.push(`\toverride void InvokeOnConnect(PlayerBase player, PlayerIdentity identity)\n\t{\n\t\tsuper.InvokeOnConnect(player, identity);\n${onConnect.join('\n')}\n\t}`);
      if (onDisconnect.length) parts.push(`\toverride void InvokeOnDisconnect(PlayerBase player)\n\t{\n${onDisconnect.join('\n')}\n\t\tsuper.InvokeOnDisconnect(player);\n\t}`);
      parts.push(...methods);
      out.mission.push({ name: 'MissionServer.c', code: 'modded class MissionServer\n{\n' + parts.join('\n\n') + '\n}\n' });
    }

    // ----- custom code
    const sc = p.scripts || {};
    if (trim(sc.game)) out.game.push({ name: 'Custom.c', code: String(sc.game).replace(/\{MOD\}/g, mod) });
    if (trim(sc.world)) out.world.push({ name: 'Custom.c', code: String(sc.world).replace(/\{MOD\}/g, mod) });
    if (trim(sc.mission)) out.mission.push({ name: 'Custom.c', code: String(sc.mission).replace(/\{MOD\}/g, mod) });
    if (live.length) out.game.unshift({ name: 'Live.c', code: liveClass(mod) });
    out.live = live;
    out.run = run;
    return out;
  }

  // On/off switches for the features above. All on, always, unless the Test menu switches one off.
  function liveClass(mod) {
    return `// Live switches for ${mod}'s features. Everything is on. The DayZ Mod Maker Test menu (a separate test-only mod)
// can switch features off and on while the server runs; without it nothing here ever changes.
class ${mod}_Live
{
	protected static ref array<string> s_Off;

	static bool On(string feature)
	{
		if (!s_Off)
			return true;
		return s_Off.Find(feature) < 0;
	}

	static void Set(string feature, bool on)
	{
		if (!s_Off)
			s_Off = new array<string>;
		int i = s_Off.Find(feature);
		if (on && i >= 0)
			s_Off.Remove(i);
		else if (!on && i < 0)
			s_Off.Insert(feature);
	}

	static void AllOn()
	{
		s_Off = new array<string>;
	}
}
`;
  }

  // ---------------------------------------------------------------- config.cpp
  function itemBody(it, mod) {
    const L = [];
    L.push('scope = 2;');
    if (trim(it.displayName)) L.push(`displayName = ${cstr(it.displayName)};`);
    if (trim(it.description)) L.push(`descriptionShort = ${cstr(it.description)};`);
    if (num(it.weight) != null) L.push(`weight = ${num(it.weight)};`);
    if (num(it.sizeW) != null && num(it.sizeH) != null) L.push(`itemSize[] = {${num(it.sizeW)}, ${num(it.sizeH)}};`);
    if (num(it.cargoW) != null && num(it.cargoH) != null) L.push(`itemsCargoSize[] = {${num(it.cargoW)}, ${num(it.cargoH)}};`);
    if (num(it.heat) != null) L.push(`heatIsolation = ${num(it.heat)};`);
    if (num(it.quantMax) != null) {
      if (it.stackable) L.push('canBeSplit = 1;');
      L.push('varQuantityInit = ' + num(it.quantMax) + ';', 'varQuantityMin = 0;', 'varQuantityMax = ' + num(it.quantMax) + ';');
    }
    const tex = (it.textures || []).map((t) => texPath(mod, t));
    if (tex.some(Boolean)) L.push(`hiddenSelectionsTextures[] = {${tex.map((t) => cstr(t)).join(', ')}};`);
    if (num(it.health) != null) {
      L.push('class DamageSystem', '{', '\tclass GlobalHealth', '\t{', '\t\tclass Health', '\t\t{',
        `\t\t\thitpoints = ${num(it.health)};`, '\t\t\thealthLevels[] = {{1.0, {}}, {0.7, {}}, {0.5, {}}, {0.3, {}}, {0.0, {}}};',
        '\t\t};', '\t};', '};');
    }
    const n = it.nutrition || {};
    if ((it.kind === 'food' || it.kind === 'drink') && ['energy', 'water', 'fullness', 'toxicity'].some((k) => num(n[k]) != null)) {
      L.push('class Nutrition', '{', `\tfullnessIndex = ${num(n.fullness) ?? 1};`, `\tenergy = ${num(n.energy) ?? 0};`,
        `\twater = ${num(n.water) ?? 0};`, '\tnutritionalIndex = 1;', `\ttoxicity = ${num(n.toxicity) ?? 0};`, '};');
    }
    if (trim(it.extra)) {
      const extra = String(it.extra).replace(/\r/g, '').split('\n');
      // a value set in "extra config" (e.g. from the in-game Edit item tab) replaces the one made from the fields above
      const keyOf = (l) => { const m = /^\s*([A-Za-z_]\w*(?:\[\])?)\s*=/.exec(l); return m ? m[1].toLowerCase() : null; };
      const own = new Set(extra.map(keyOf).filter(Boolean));
      return [...L.filter((l) => !own.has(keyOf(l))), ...extra];
    }
    return L;
  }

  function requiredAddons(p) {
    const set = new Set(['DZ_Data', 'DZ_Scripts']);
    for (const it of p.items || []) if (trim(it.addon)) set.add(trim(it.addon));
    for (const o of p.overrides || []) if (trim(o.props) && trim(o.addon)) set.add(trim(o.addon));
    String(p.meta.extraAddons || '').split(/[\s,]+/).map(trim).filter(Boolean).forEach((a) => set.add(a));
    return [...set];
  }

  function buildConfig(p, mod, scripts) {
    const items = (p.items || []).filter((i) => trim(i.cls));
    const overrides = (p.overrides || []).filter((o) => trim(o.cls) && trim(o.props));
    const L = [];
    L.push(`// ${mod} - made with DayZ Mod Maker`);
    L.push('');
    L.push('class CfgPatches', '{', `\tclass ${mod}`, '\t{');
    L.push(`\t\tunits[] = {${items.filter((i) => i.section === 'CfgVehicles').map((i) => cstr(i.cls)).join(', ')}};`);
    L.push(`\t\tweapons[] = {${items.filter((i) => i.section === 'CfgWeapons').map((i) => cstr(i.cls)).join(', ')}};`);
    L.push('\t\trequiredVersion = 0.1;');
    L.push(`\t\trequiredAddons[] = {${requiredAddons(p).map(cstr).join(', ')}};`);
    L.push('\t};', '};', '');

    const mods = [['game', 'gameScriptModule', '3_Game', 'Game'], ['world', 'worldScriptModule', '4_World', 'World'], ['mission', 'missionScriptModule', '5_Mission', 'Mission']]
      .filter(([k]) => scripts[k].length);
    L.push('class CfgMods', '{', `\tclass ${mod}`, '\t{');
    L.push(`\t\tdir = ${cstr(mod)};`, `\t\tname = ${cstr(p.meta.name || mod)};`, `\t\tcredits = ${cstr(p.meta.author)};`,
      `\t\tauthor = ${cstr(p.meta.author)};`, '\t\tauthorID = "0";', `\t\tversion = ${cstr(p.meta.version || '1.0')};`,
      '\t\textra = 0;', '\t\ttype = "mod";');
    L.push(`\t\tdependencies[] = {${mods.map((m) => cstr(m[3])).join(', ')}};`);
    if (mods.length) {
      L.push('\t\tclass defs', '\t\t{');
      for (const [, cn, dir] of mods) {
        L.push(`\t\t\tclass ${cn}`, '\t\t\t{', '\t\t\t\tvalue = "";', `\t\t\t\tfiles[] = {${cstr(mod + '/scripts/' + dir)}};`, '\t\t\t};');
      }
      L.push('\t\t};');
    }
    L.push('\t};', '};');

    const sections = [...new Set([...overrides.map((o) => o.section || 'CfgVehicles'), ...items.map((i) => i.section || 'CfgVehicles')])];
    for (const sec of sections) {
      const ov = overrides.filter((o) => (o.section || 'CfgVehicles') === sec);
      const its = items.filter((i) => (i.section || 'CfgVehicles') === sec);
      const defined = new Set([...ov.map((o) => trim(o.cls)), ...its.map((i) => trim(i.cls))]);
      const fwd = [];
      for (const x of [...ov.map((o) => trim(o.parent)), ...its.map((i) => trim(i.base))]) {
        if (x && !defined.has(x) && !fwd.includes(x)) fwd.push(x);
      }
      L.push('', `class ${sec}`, '{');
      fwd.forEach((x) => L.push(`\tclass ${x};`));
      for (const o of ov) {
        L.push('', `\t// changes to the vanilla ${trim(o.cls)}`);
        L.push(trim(o.parent) ? `\tclass ${trim(o.cls)}: ${trim(o.parent)}` : `\tclass ${trim(o.cls)}`, '\t{');
        L.push(indent(String(o.props).replace(/\r/g, ''), '\t\t'), '\t};');
      }
      for (const it of its) {
        L.push('', `\tclass ${trim(it.cls)}: ${trim(it.base)}`, '\t{');
        itemBody(it, mod).forEach((l) => L.push('\t\t' + l));
        L.push('\t};');
      }
      L.push('};');
    }
    return L.join('\n') + '\n';
  }

  // ---------------------------------------------------------------- economy
  const FLAG_NAMES = ['count_in_cargo', 'count_in_hoarder', 'count_in_map', 'count_in_player', 'crafted', 'deloot'];
  const DEFAULT_FLAGS = { count_in_cargo: 0, count_in_hoarder: 0, count_in_map: 1, count_in_player: 0, crafted: 0, deloot: 0 };
  function typeEntry(name, s) {
    const n = (v, d) => (num(v) ?? d);
    const flags = Object.assign({}, DEFAULT_FLAGS, s.flags || {});
    const L = [`\t<type name="${xml(name)}">`,
      `\t\t<nominal>${n(s.nominal, 10)}</nominal>`, `\t\t<lifetime>${n(s.lifetime, 14400)}</lifetime>`,
      `\t\t<restock>${n(s.restock, 0)}</restock>`, `\t\t<min>${n(s.min, 5)}</min>`,
      `\t\t<quantmin>${n(s.quantmin, -1)}</quantmin>`, `\t\t<quantmax>${n(s.quantmax, -1)}</quantmax>`,
      `\t\t<cost>${n(s.cost, 100)}</cost>`,
      `\t\t<flags ${FLAG_NAMES.map((k) => `${k}="${num(flags[k]) ? 1 : 0}"`).join(' ')}/>`];
    if (s.category) L.push(`\t\t<category name="${xml(s.category)}"/>`);
    (s.usage || []).forEach((u) => L.push(`\t\t<usage name="${xml(u)}"/>`));
    (s.value || []).forEach((v) => L.push(`\t\t<value name="${xml(v)}"/>`));
    (s.tag || []).forEach((t) => L.push(`\t\t<tag name="${xml(t)}"/>`));
    L.push('\t</type>');
    return L.join('\n');
  }

  // Reads a types.xml (the server's loot table) into plain objects.
  function parseTypes(text) {
    const out = [];
    const unxml = (v) => String(v).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    const body = String(text || '').replace(/<!--[\s\S]*?-->/g, '');
    const re = /<type\s+name\s*=\s*"([^"]+)"\s*(\/>|>([\s\S]*?)<\/type>)/g;
    let m;
    while ((m = re.exec(body))) {
      const inner = m[3] || '';
      const val = (tag) => { const r = new RegExp(`<${tag}>\\s*(-?[\\d.]+)\\s*</${tag}>`).exec(inner); return r ? Number(r[1]) : null; };
      const names = (tag) => [...inner.matchAll(new RegExp(`<${tag}\\s+name\\s*=\\s*"([^"]*)"`, 'g'))].map((x) => unxml(x[1]));
      const flags = {};
      const fm = /<flags\s+([^>]*?)\/?>/.exec(inner);
      if (fm) for (const a of fm[1].matchAll(/(\w+)\s*=\s*"(\d+)"/g)) flags[a[1]] = Number(a[2]);
      out.push({
        name: unxml(m[1]), nominal: val('nominal') ?? 0, lifetime: val('lifetime') ?? 0, restock: val('restock') ?? 0,
        min: val('min') ?? 0, quantmin: val('quantmin') ?? -1, quantmax: val('quantmax') ?? -1, cost: val('cost') ?? 100,
        flags, category: names('category')[0] || '', usage: names('usage'), value: names('value'), tag: names('tag'),
      });
    }
    return out;
  }

  // Every loot entry the mod writes, by class name. Later sources win: new items, vanilla changes, loot editor.
  function lootEntries(p) {
    const map = new Map();
    for (const it of p.items || []) if (trim(it.cls) && it.spawn && it.spawn.enabled) map.set(trim(it.cls), { src: 'item', s: it.spawn });
    for (const o of p.overrides || []) if (trim(o.cls) && o.spawn && o.spawn.enabled) map.set(trim(o.cls), { src: 'change', s: o.spawn });
    for (const [name, e] of Object.entries(p.loot || {})) map.set(name, { src: 'loot', s: e });
    return map;
  }
  function buildTypes(p) {
    const rows = [...lootEntries(p)].map(([name, e]) => typeEntry(name, e.s));
    if (!rows.length) return null;
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<types>\n' + rows.join('\n') + '\n</types>\n';
  }

  // "ClassName" or "ClassName, 50" / "ClassName 50%" -> { cls, chance 0-1 }
  function chanceLine(line) {
    const m = /^([A-Za-z_][\w]*)\s*[,\s]\s*([\d.]+)\s*%?$/.exec(trim(line));
    if (m) return { cls: m[1], chance: Math.max(0, Math.min(1, Number(m[2]) / 100)) };
    const c = trim(line);
    return /^[A-Za-z_]\w*$/.test(c) ? { cls: c, chance: 1 } : null;
  }
  function spawnWith(s) {
    if (!s) return { attach: [], cargo: [] };
    return { attach: lines(s.attach).map(chanceLine).filter(Boolean), cargo: lines(s.cargo).map(chanceLine).filter(Boolean) };
  }
  function buildSpawnable(p) {
    const rows = [];
    const add = (name, s) => {
      const w = spawnWith(s);
      if (!w.attach.length && !w.cargo.length) return;
      const L = [`\t<type name="${xml(name)}">`];
      w.attach.forEach((a) => L.push(`\t\t<attachments chance="${a.chance.toFixed(2)}">`, `\t\t\t<item name="${xml(a.cls)}" chance="1.00" />`, '\t\t</attachments>'));
      w.cargo.forEach((a) => L.push(`\t\t<cargo chance="${a.chance.toFixed(2)}">`, `\t\t\t<item name="${xml(a.cls)}" chance="1.00" />`, '\t\t</cargo>'));
      L.push('\t</type>');
      rows.push(L.join('\n'));
    };
    for (const it of p.items || []) if (trim(it.cls)) add(trim(it.cls), it.spawn);
    for (const o of p.overrides || []) if (trim(o.cls)) add(trim(o.cls), o.spawn);
    if (!rows.length) return null;
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<spawnabletypes>\n' + rows.join('\n') + '\n</spawnabletypes>\n';
  }

  // serverDZ.cfg settings the Server settings page can change
  const SERVER_SETTINGS = [
    ['hostname', 'text', 'Server name'], ['password', 'text', 'Password to join'], ['passwordAdmin', 'text', 'Admin password'],
    ['maxPlayers', 'int', 'Max players'], ['disable3rdPerson', 'bool', 'First person only'], ['disableCrosshair', 'bool', 'No crosshair'],
    ['disablePersonalLight', 'bool', 'No personal light at night'], ['lightingConfig', 'int', 'Night brightness (0 bright, 1 dark)'],
    ['serverTime', 'text', 'Start time ("SystemTime" or "2026/6/15/12/00")'], ['serverTimeAcceleration', 'num', 'Day speed (x)'],
    ['serverNightTimeAcceleration', 'num', 'Night speed (x, on top of day speed)'], ['serverTimePersistent', 'bool', 'Keep time across restarts'],
    ['disableVoN', 'bool', 'No voice chat'], ['vonCodecQuality', 'int', 'Voice quality (0-30)'],
    ['respawnTime', 'int', 'Respawn wait (seconds)'], ['loginQueueMaxPlayers', 'int', 'Login queue size'],
  ];
  function cfgValue(type, v) {
    if (v === '' || v == null) return null;
    if (type === 'text') return '"' + String(v).replace(/"/g, '').replace(/[;\r\n]/g, '') + '"';
    if (type === 'bool') return v === true || v === 1 || v === '1' ? '1' : '0';
    const x = Number(v);
    if (!Number.isFinite(x)) return null;
    return String(type === 'int' ? Math.round(x) : x);
  }
  function serverCfgLines(p) {
    const s = p.server || {};
    return SERVER_SETTINGS.map(([k, t]) => [k, cfgValue(t, s[k])]).filter(([, v]) => v != null).map(([k, v]) => `${k} = ${v};`);
  }

  // ---------------------------------------------------------------- checks
  function validate(p, mod, scripts, known) {
    const errors = [], warnings = [];
    // names the game knows (from a loaded types.xml) plus the mod's own items
    const own = new Set((p.items || []).map((i) => trim(i.cls)));
    const checkName = (name, where) => {
      if (!known || known.size < 100 || !name || own.has(name) || known.has(name.toLowerCase())) return;
      warnings.push(`${where}: "${name}" isn't in the loaded loot table. Check the spelling (class names are exact).`);
    };
    if (!trim(p.meta.name)) errors.push('Give your mod a name on the Mod details page.');
    else if (mod !== p.meta.name) warnings.push(`The mod name will be used as "${mod}" (letters, numbers and _ only).`);
    const seen = new Set();
    (p.items || []).forEach((it, i) => {
      const c = trim(it.cls), label = c || `Item ${i + 1}`;
      if (!c) errors.push(`${label}: needs a class name.`);
      else if (!validCls(c)) errors.push(`${label}: class names can only use letters, numbers and _, and can't start with a number.`);
      if (c && seen.has(c)) errors.push(`${label}: two items have the same class name.`);
      seen.add(c);
      if (!trim(it.base)) errors.push(`${label}: pick what it's based on.`);
      else if (!validCls(trim(it.base))) errors.push(`${label}: the class it's based on can only use letters, numbers and _ (no spaces).`);
      if (it.custom && !trim(it.addon)) warnings.push(`${label}: no "comes from addon" set. If the game says the base class is undefined, add the vanilla addon name.`);
      const assetPaths = new Set((p.assets || []).map((a) => a.path.toLowerCase()));
      (it.textures || []).forEach((t) => {
        const tp = texPath(mod, t);
        if (tp && tp.toLowerCase().startsWith(mod.toLowerCase() + '\\') && !assetPaths.has(tp.slice(mod.length + 1).replace(/\\/g, '/').toLowerCase())) {
          warnings.push(`${label}: texture "${trim(t)}" isn't uploaded yet (Files & textures page). Add it before you play.`);
        }
        if (tp && !/\.(paa|rvmat)$/i.test(tp) && !tp.startsWith('#')) warnings.push(`${label}: texture "${trim(t)}" should be a .paa file (convert with DayZ Tools → ImageToPAA).`);
      });
      if (it.spawn && it.spawn.enabled && !(it.spawn.usage || []).length) warnings.push(`${label}: loot is on but no spawn places are ticked, so it won't spawn anywhere.`);
      lines(it.spawn && it.spawn.attach).concat(lines(it.spawn && it.spawn.cargo)).forEach((l) => {
        const c = chanceLine(l);
        if (!c) warnings.push(`${label}: "${l}" in "spawns with" isn't a class name (write ClassName or ClassName, 50).`);
        else checkName(c.cls, label);
      });
    });
    (p.overrides || []).forEach((o, i) => {
      const label = trim(o.cls) || `Change ${i + 1}`;
      if (!trim(o.cls)) errors.push(`${label}: needs the vanilla class name.`);
      else if (!validCls(trim(o.cls))) errors.push(`${label}: class names can only use letters, numbers and _ (no spaces).`);
      if (trim(o.parent) && !validCls(trim(o.parent))) errors.push(`${label}: the parent class can only use letters, numbers and _ (no spaces).`);
      if (trim(o.props) && !trim(o.parent)) errors.push(`${label}: changing config needs the vanilla parent class (exactly as in the game's config).`);
      if (trim(o.props) && !trim(o.addon)) warnings.push(`${label}: set "comes from addon" so your change loads after vanilla.`);
      const sw = spawnWith(o.spawn);
      if (!trim(o.props) && !(o.spawn && o.spawn.enabled) && !sw.attach.length && !sw.cargo.length) warnings.push(`${label}: nothing is changed yet.`);
      checkName(trim(o.cls), label);
    });
    for (const [name, e] of Object.entries(p.loot || {})) {
      if ((num(e.min) ?? 0) > (num(e.nominal) ?? 0)) warnings.push(`Loot editor, ${name}: "min" is higher than "nominal", so the server keeps trying to spawn more.`);
    }
    const sources = {};
    (p.items || []).forEach((it) => { if (it.spawn && it.spawn.enabled) sources[trim(it.cls)] = (sources[trim(it.cls)] || 0) + 1; });
    (p.overrides || []).forEach((o) => { if (o.spawn && o.spawn.enabled) sources[trim(o.cls)] = (sources[trim(o.cls)] || 0) + 1; });
    Object.keys(p.loot || {}).forEach((n) => { sources[n] = (sources[n] || 0) + 1; });
    Object.entries(sources).filter(([, n]) => n > 1).forEach(([name]) => warnings.push(`${name} has loot settings in more than one place. The Loot editor's version wins, then Change vanilla.`));
    (p.recipes || []).forEach((r, i) => {
      const label = trim(r.name) || `Recipe ${i + 1}`;
      if (!trim(r.result)) errors.push(`${label}: needs a result item.`);
      if (!r.ing || !trim(r.ing[0].items) || !trim(r.ing[1].items)) errors.push(`${label}: needs two ingredients.`);
      if (r.ing) r.ing.forEach((g) => String(g.items || '').split(',').map(trim).filter(Boolean).forEach((n) => checkName(n, label)));
      checkName(trim(r.result), label);
    });
    if (p.loadout && p.loadout.enabled) {
      lines(p.loadout.items).map(parseLoadoutLine).forEach((x) => { checkName(x.cls, 'Spawn loadout'); x.children.forEach((c) => checkName(c, 'Spawn loadout')); });
      const h = parseLoadoutLine(p.loadout.hands || '');
      if (h.cls) { checkName(h.cls, 'Spawn loadout'); h.children.forEach((c) => checkName(c, 'Spawn loadout')); }
      lines(p.loadout.points).forEach((l) => { if (!xz(l)) warnings.push(`Spawn point "${l}" should be "x z" or "x y z" numbers.`); });
    }
    const z = p.features && p.features.zones;
    if (z && z.enabled) {
      (z.list || []).forEach((x, i) => {
        if (!xz(x.pos)) warnings.push(`Safe zone ${trim(x.name) || i + 1}: position should be "x z" or "x y z" numbers.`);
        if (!(num(x.radius) > 0)) warnings.push(`Safe zone ${trim(x.name) || i + 1}: needs a radius in metres.`);
      });
      if (!activeZones(p).length) warnings.push('Safe zones are on but none is complete yet.');
    }
    (p.items || []).forEach((it) => {
      if (hasEffects(it.effects) && !(it.kind === 'food' || it.kind === 'drink')) warnings.push(`${trim(it.cls)}: eat/drink effects only work on food and drinks.`);
    });
    if (p.loadout && p.loadout.enabled && !lines(p.loadout.items).length && !trim(p.loadout.hands) && !lines(p.loadout.points).length && !p.loadout.fullStats && !p.loadout.clear) warnings.push('Spawn loadout is on but has nothing in it.');
    (p.objects || []).forEach((o, i) => {
      const t = trim(o.type);
      if (!t) warnings.push(`World object ${i + 1}: no class name, it will be skipped.`);
      else if (isModel(t) && !modelOk(t)) warnings.push(`World object ${i + 1} (${t}): only rock, tree and bush models (DZ\\rocks… or DZ\\plants… .p3d files) can be placed by model. It will be skipped.`);
      else if (!isModel(t) && !validCls(t)) warnings.push(`World object ${i + 1} (${t}): a class name can only use letters, numbers and _. It will be skipped.`);
    });
    (p.removals || []).forEach((r, i) => {
      const label = `Map removal ${i + 1}${trim(r.type) ? ' (' + trim(r.type) + ')' : ''}`;
      if (trim(r.type) && !isModel(trim(r.type)) && !validCls(trim(r.type))) errors.push(`${label}: the class name can only use letters, numbers and _.`);
      if (trim(r.type) && isModel(trim(r.type)) && !/\.p3d$/i.test(trim(r.type))) errors.push(`${label}: a model to remove is a .p3d file path.`);
      if (!xz(r.pos)) warnings.push(`${label}: position should be "x z" or "x y z" numbers. It will be skipped.`);
      if (!(num(r.radius) > 0)) warnings.push(`${label}: needs a radius in metres. It will be skipped.`);
      else if (!trim(r.type) && num(r.radius) > 300) warnings.push(`${label}: clearing ${num(r.radius)} m removes a lot of the map. Check that's what you want.`);
    });
    if (p.modded && p.modded.enabled) {
      const seenMods = new Set(['@' + mod.toLowerCase()]);
      (p.modded.mods || []).forEach((m, i) => {
        const n = trim(m.name), label = `Modded server, mod ${i + 1}${n ? ' (' + n + ')' : ''}`;
        if (!n) { errors.push(`${label}: needs a folder name like @CF.`); return; }
        if (!/^@[A-Za-z0-9_.\-]+$/.test(n)) errors.push(`${label}: folder names start with @ and use letters, numbers, - and _ (no spaces).`);
        if (seenMods.has(n.toLowerCase())) errors.push(`${label}: this folder is in the list twice${n.toLowerCase() === '@' + mod.toLowerCase() ? ' (it\'s your own mod, which is added for you)' : ''}.`);
        seenMods.add(n.toLowerCase());
        if (trim(m.id) && !/^\d+$/.test(trim(m.id))) warnings.push(`${label}: the Workshop ID should be the number at the end of the mod's Workshop link.`);
      });
      if (!(num(p.modded.port) > 0)) warnings.push('Modded server: set a port (2302 is the normal one).');
      // the app writes it into serverDZ.cfg (template = "...") and start_server.bat, which only take a plain folder name
      const mission = trim((p.world || {}).mission);
      if (mission && !/^[A-Za-z0-9_.\-]+$/.test(mission)) errors.push(`Modded server: the map's mission folder "${mission}" can only use letters, numbers, ., - and _ (like dayzOffline.namalsk).`);
    }
    (p.vehicles || []).forEach((v, i) => {
      const label = `Vehicle ${i + 1}${trim(v.type) ? ' (' + trim(v.type) + ')' : ''}`;
      if (!trim(v.type)) errors.push(`${label}: pick a vehicle.`);
      else if (!validCls(trim(v.type))) errors.push(`${label}: the class name can only use letters, numbers and _.`);
      if (!xz(v.pos)) warnings.push(`${label}: needs a position ("x z"). It will be skipped.`);
      lines(v.parts).forEach((l) => { if (!/^[A-Za-z_][A-Za-z0-9_]*(\s*[x×*]\s*\d+)?$/.test(l)) warnings.push(`${label}: part "${l}" should be a class name, or "ClassName x4" for four.`); else checkName(l.split(/\s/)[0], label); });
    });
    const ad = p.features && p.features.airdrop;
    if (ad && ad.enabled) {
      if (!dropPoints(ad.points).length) warnings.push('Airdrops are on but there are no drop points yet (Map editor → Airdrop, or the Gameplay page).');
      const bad = lines(ad.items).filter((x) => !validCls(x));
      if (bad.length) warnings.push(`Airdrops: "${bad[0]}" isn't a class name. Put one class name per line.`);
      if (!lines(ad.items).filter(validCls).length) warnings.push('Airdrops are on but the crate has no items to fill it with.');
      lines(ad.items).filter(validCls).forEach((x) => checkName(x, 'Airdrops'));
      if (trim(ad.container)) checkName(trim(ad.container), 'Airdrops');
    }
    if (p.admin && p.admin.enabled) {
      const bad = lines(p.admin.ids).filter((l) => !/(^|\D)7656119\d{10}(\D|$)/.test(l));
      if (!adminIds(p).length) warnings.push('Admin tools: add your Steam64 ID (17 digits, starts with 7656119). Until then no one can use the commands.');
      if (bad.length) warnings.push(`Admin tools: "${bad[0]}" doesn't look like a Steam64 ID (17 digits starting with 7656119).`);
    }
    for (const [name, e] of Object.entries(p.events || {})) {
      if (!e || !e.raw) errors.push(`Events, ${name}: load your events.xml again (this event's original settings are missing).`);
      else if (num(e.min) != null && num(e.max) != null && num(e.min) > num(e.max)) warnings.push(`Events, ${name}: min is higher than max.`);
    }
    for (const [name, v] of Object.entries(p.globals || {})) {
      if (trim(v) !== '' && num(v) == null) errors.push(`Economy setting ${name}: needs a number.`);
    }
    for (const k of ['game', 'world', 'mission']) {
      for (const f of scripts[k]) {
        const code = f.code.replace(/\/\/.*$/gm, '').replace(/"(?:\\.|[^"\\])*"/g, '""');
        const open = (code.match(/\{/g) || []).length, close = (code.match(/\}/g) || []).length;
        if (open !== close) errors.push(`Custom code (${k}): { and } don't match (${open} open, ${close} close). The server won't start with this.`);
      }
    }
    return { errors: [...new Set(errors)], warnings: [...new Set(warnings)] };
  }

  // ---------------------------------------------------------------- docs
  function needsClient(p, scripts) {
    return (p.items || []).length > 0 || (p.overrides || []).some((o) => trim(o.props)) || (p.recipes || []).length > 0 ||
      p.features.noStamina || scripts.game.some((s) => s.name !== 'Live.c') || (p.scripts && trim(p.scripts.world)) || (p.assets || []).length > 0 ||
      activeRemovals(p).length > 0;
  }

  function readme(p, mod, client, hasTypes) {
    const flag = client ? `-mod=@${mod}` : `-servermod=@${mod}`;
    return `${p.meta.name || mod}  v${p.meta.version || '1.0'}${p.meta.author ? '  by ' + p.meta.author : ''}
${p.meta.description ? '\n' + p.meta.description + '\n' : ''}
Made with DayZ Mod Maker.

WHAT'S IN THIS FOLDER
  @${mod}\\                 The finished mod. Copy this whole folder.
    addons\\${mod}.pbo      Your mod, packed and ready.
    mod.cpp               Name and info shown in the launcher.
    keys\\                 Put ${mod}.bikey here after signing (see below).
  source\\${mod}\\          The unpacked files, if you want to edit them by hand.
${hasTypes ? '  server\\                 Loot settings (types.xml, cfgspawnabletypes.xml) for your server.\n' : ''}  build_pbo.bat           Re-packs source\\${mod} with DayZ Tools after hand edits.
  sign_mod.bat            Makes a key and signs the PBO (needed for public servers).
  ${mod}.dzmod             Your project. Open it in DayZ Mod Maker to keep editing.

PLAY IT ON YOUR OWN PC (quickest test)
  1. Copy @${mod} into your DayZ Server folder
     (Steam\\steamapps\\common\\DayZServer).
  2. Start the server with:  ${flag}
     ${client ? 'Example: DayZServer_x64.exe -config=serverDZ.cfg -port=2302 -mod=@' + mod : 'This mod only runs on the server, players do not need it.'}
${client ? `  3. Players need the mod too. For a local test, copy @${mod} into your DayZ game folder
     and start DayZ with -mod=@${mod} (or add it as a local mod in DayZ Launcher → Mods).
` : ''}  ${client ? '4' : '3'}. For testing, set  verifySignatures = 0;  in serverDZ.cfg, or sign the mod (below).
${hasTypes ? `
TURN ON LOOT SPAWNS
  1. In your mission folder (e.g. mpmissions\\dayzOffline.chernarusplus) make a folder named  ${mod.toLowerCase()}_ce
  2. Copy the .xml files from the server folder into it (not the snippet).
  3. Open cfgeconomycore.xml in the mission folder and paste the lines from
     server\\cfgeconomycore_snippet.xml just before </economycore>.
  4. Restart the server. New items appear as the loot economy respawns them.
` : ''}
${moddedReadme(p, mod, client)}${extrasReadme(p, mod)}
SIGN IT (for public servers with signature checks)
  Install DayZ Tools from Steam, then double-click sign_mod.bat.
  It creates keys_private\\${mod}.biprivatekey (keep it secret, never upload it),
  copies ${mod}.bikey into @${mod}\\keys and signs the PBO.
  Server owners copy the .bikey into their server's keys folder.

PUBLISH ON THE STEAM WORKSHOP
  Open DayZ Tools → Publisher, pick the @${mod} folder, add a picture and description, and publish.

IF SOMETHING GOES WRONG
  Look in the newest log file in %LocalAppData%\\DayZ (client) or the server's profile folder (server).
  Script errors name the file and line, for example:  ${mod}/scripts/4_World/${mod}/PlayerBase.c(12)
  Open that file in source\\${mod}, fix it (or fix it in the maker), and build again.
`;
  }

  function startBat(p, mod, client) {
    const m = p.modded, l = serverMods(p, mod, client);
    const w = p.world || {};
    const port = Math.round(num(m.port) || 2302);
    const cpu = num(m.cpu) > 0 ? ` -cpuCount=${Math.round(num(m.cpu))}` : '';
    const hours = p.features && p.features.restart ? num(p.features.restart.hours) : null;
    const scheduled = m.scheduled && hours > 0;
    const args = `-config=serverDZ.cfg -port=${port} -profiles=profiles${cpu} -dologs -adminlog -netlog -freezecheck ${launchLine(p, mod, client)}`;
    let bat = `@echo off
rem Starts your modded DayZ server. Put this file in your DayZ Server folder and double-click it.
rem Made with DayZ Mod Maker for ${mod}.
rem Map: ${trim(w.mission) || 'set "template" in serverDZ.cfg'}  (serverDZ.cfg: template = "${trim(w.mission)}";)
rem Players need: ${l.client.join(', ') || 'nothing'}${l.server.length ? `
rem Server only: ${l.server.join(', ')}` : ''}
cd /d "%~dp0"
title DayZ server (${mod})

:start
echo [%date% %time%] Starting the DayZ server...
`;
    if (scheduled) {
      bat += `start "" DayZServer_x64.exe ${args}
rem restart every ${hours} hours (matches the restart warnings in the mod)
timeout /t ${Math.round(hours * 3600)} /nobreak >nul
echo [%date% %time%] Scheduled restart.
taskkill /im DayZServer_x64.exe /f >nul 2>&1
timeout /t 15 /nobreak >nul
goto start
`;
    } else if (m.autoRestart) {
      bat += `start "" /wait DayZServer_x64.exe ${args}
echo [%date% %time%] The server stopped. Starting it again in 15 seconds. Close this window to stop.
timeout /t 15
goto start
`;
    } else {
      bat += `start "" DayZServer_x64.exe ${args}
`;
    }
    return bat;
  }
  function moddedReadme(p, mod, client) {
    if (!p.modded || !p.modded.enabled) return '';
    const l = serverMods(p, mod, client);
    const ws = l.workshop.filter((x) => x.id);
    return `
MODDED SERVER
  server\\start_server.bat starts the server with every mod below, in this load order.
  Map: ${trim((p.world || {}).mission) || '(not set)'}. In serverDZ.cfg set:  template = "${trim((p.world || {}).mission)}";
  1. Subscribe to the Workshop mods in Steam, then copy (or link) each one into the DayZ Server folder
     with the folder names below, and copy each mod's .bikey into the server's keys folder.
     (DayZ Mod Maker's "Modded server" page does all of this for you on your own PC.)
  2. Copy @${mod} and start_server.bat into the server folder, then double-click start_server.bat.
  Players load:      ${l.client.join(';') || '(nothing)'}
  Server only:       ${l.server.join(';') || '(nothing)'}
${ws.length ? '  Workshop pages:\n' + ws.map((x) => `    ${x.name.padEnd(22)} https://steamcommunity.com/sharedfiles/filedetails/?id=${x.id}`).join('\n') + '\n' : ''}`;
  }

  function buildBat(mod) {
    return `@echo off
REM Re-packs source\\${mod} into @${mod}\\addons\\${mod}.pbo with Addon Builder from DayZ Tools.
REM Change TOOLS if DayZ Tools is installed somewhere else.
set "TOOLS=C:\\Program Files (x86)\\Steam\\steamapps\\common\\DayZ Tools"
"%TOOLS%\\Bin\\AddonBuilder\\AddonBuilder.exe" "%~dp0source\\${mod}" "%~dp0@${mod}\\addons" -clear -packonly -prefix=${mod}
echo.
echo If Addon Builder reported an unknown option, open Addon Builder normally and use:
echo   Addon source directory:  %~dp0source\\${mod}
echo   Destination directory:   %~dp0@${mod}\\addons
echo   Options: tick "Binarize" off (pack only) and set the prefix to ${mod}
pause
`;
  }
  function signBat(mod) {
    return `@echo off
REM Creates a signing key (once) and signs @${mod}\\addons\\${mod}.pbo. Needs DayZ Tools from Steam.
set "TOOLS=C:\\Program Files (x86)\\Steam\\steamapps\\common\\DayZ Tools"
cd /d "%~dp0"
if not exist "keys_private\\${mod}.biprivatekey" (
  mkdir keys_private 2>nul
  pushd keys_private
  "%TOOLS%\\Bin\\DsUtils\\DSCreateKey.exe" ${mod}
  popd
)
copy /y "keys_private\\${mod}.bikey" "@${mod}\\keys\\" >nul
"%TOOLS%\\Bin\\DsUtils\\DSSignFile.exe" "keys_private\\${mod}.biprivatekey" "@${mod}\\addons\\${mod}.pbo"
echo Signed. Share @${mod}\\keys\\${mod}.bikey with server owners. Never share keys_private.
pause
`;
  }
  function modCpp(p, mod) {
    return [`name = ${cstr(p.meta.name || mod)};`, 'picture = "";', 'logo = "";', 'logoSmall = "";', 'logoOver = "";',
      `tooltip = ${cstr(p.meta.name || mod)};`, `overview = ${cstr(p.meta.description)};`, 'action = "";',
      `author = ${cstr(p.meta.author)};`, `version = ${cstr(p.meta.version || '1.0')};`].join('\n') + '\n';
  }

  // ---------------------------------------------------------------- main
  // Returns { mod, pboFiles: [{path, data}], files: [{path, data}] (zip layout), errors, warnings, client }
  // known: optional Set of lower-case class names the game has (from a loaded types.xml), for spelling checks
  // env: optional { ownerIds: [Steam64 IDs] } from the desktop app, for who may use the Test menu
  function generate(p, assetData, known, env) {
    const mod = modId(p);
    const scripts = buildScripts(p, mod);
    const pboFiles = [{ path: 'config.cpp', data: buildConfig(p, mod, scripts) }];
    for (const [k, dir] of [['game', '3_Game'], ['world', '4_World'], ['mission', '5_Mission']]) {
      for (const f of scripts[k]) pboFiles.push({ path: `scripts/${dir}/${mod}/${f.name}`, data: f.code });
    }
    for (const a of p.assets || []) {
      const data = assetData && assetData.get(a.path);
      if (data) pboFiles.push({ path: a.path, data });
    }
    const types = buildTypes(p);
    const spawnable = buildSpawnable(p);
    const events = buildEvents(p);
    const globals = buildGlobals(p);
    const client = needsClient(p, scripts);
    const { errors, warnings } = validate(p, mod, scripts, known);
    const files = [];
    files.push({ path: `@${mod}/mod.cpp`, data: modCpp(p, mod) });
    files.push({ path: `@${mod}/keys/put_${mod}.bikey_here.txt`, data: 'Run sign_mod.bat to create the .bikey that goes in this folder.\n' });
    for (const f of pboFiles) files.push({ path: `source/${mod}/${f.path}`, data: f.data });
    if (types) files.push({ path: 'server/types.xml', data: types });
    if (spawnable) files.push({ path: 'server/cfgspawnabletypes.xml', data: spawnable });
    if (events) files.push({ path: 'server/events.xml', data: events });
    if (globals) files.push({ path: 'server/globals_changes.xml', data: globals });
    if (types || spawnable || events) {
      files.push({ path: 'server/cfgeconomycore_snippet.xml', data:
`<!-- Paste inside <economycore> in your mission's cfgeconomycore.xml -->
<ce folder="${mod.toLowerCase()}_ce">
${types ? '\t<file name="types.xml" type="types" />\n' : ''}${spawnable ? '\t<file name="cfgspawnabletypes.xml" type="spawnabletypes" />\n' : ''}${events ? '\t<file name="events.xml" type="events" />\n' : ''}</ce>
` });
    }
    const cfg = serverCfgLines(p);
    if (cfg.length) {
      files.push({ path: 'server/serverDZ_settings.cfg', data:
        '// Settings for serverDZ.cfg (in your DayZ Server folder).\n// Replace the matching lines there, or use "Save to my server" in DayZ Mod Maker.\n' + cfg.join('\n') + '\n' });
    }
    if (p.modded && p.modded.enabled) files.push({ path: 'server/start_server.bat', data: startBat(p, mod, client).replace(/\n/g, '\r\n') });
    files.push({ path: 'README.txt', data: readme(p, mod, client, !!(types || spawnable)) });
    files.push({ path: 'build_pbo.bat', data: buildBat(mod).replace(/\n/g, '\r\n') });
    files.push({ path: 'sign_mod.bat', data: signBat(mod).replace(/\n/g, '\r\n') });
    const test = testMenu(p, mod, scripts, env);
    if (test) {
      files.push(...test.files);
      if (env && !test.allowed.length) warnings.push('Test menu: your Steam64 ID wasn\'t found, so everyone who joins your test server can use it. Add yours on the Test page.');
    }
    return { mod, pboFiles, files, errors, warnings, client, test, launch: launchLine(p, mod, client), mods: serverMods(p, mod, client) };
  }

  // ---------------------------------------------------------------- the in-game Test menu (testmenu.js)
  function testPlaces(p) {
    const out = [];
    activeZones(p).forEach((z) => out.push({ name: `${z.name} (safe zone)`, x: z.x, z: z.z }));
    const a = p.features && p.features.airdrop;
    if (a) dropPoints(a.points).forEach((d, i) => out.push({ name: `drop point ${d.name || i + 1}`, x: d.x, z: d.z }));
    activeVehicles(p).forEach((v, i) => out.push({ name: `vehicle ${i + 1} (${v.type})`, x: v.x, z: v.z }));
    spawnPoints(p.loadout && p.loadout.points).forEach((pt, i) => out.push({ name: `spawn point ${i + 1}`, x: pt.x, z: pt.z }));
    return out.filter((x) => Number.isFinite(Number(x.x)) && Number.isFinite(Number(x.z))).slice(0, 40);
  }
  function testIds(p, env) {
    const own = (env && env.ownerIds) || [];
    const extra = lines(p.testMenu && p.testMenu.ids).map((l) => (/(?:^|\D)(7656119\d{10})(?:\D|$)/.exec(l) || [])[1]).filter(Boolean);
    return [...new Set([...own, ...extra, ...adminIds(p)])];
  }
  function testMenu(p, mod, scripts, env) {
    if ((p.testMenu && p.testMenu.enabled === false) || !root.DZTest) return null;
    const cars = new Map(VEHICLES.map((v) => [v.type, vehicleParts(v.parts)]));
    activeVehicles(p).forEach((v) => { if (v.parts.length && !cars.has(v.type)) cars.set(v.type, v.parts); });
    return root.DZTest.build(p, mod, {
      name: p.meta.name || mod,
      live: scripts.live || [],
      run: scripts.run || [],
      ownerIds: testIds(p, env),
      places: testPlaces(p),
      items: (p.items || []).map((i) => trim(i.cls)).filter(validCls),
      vehicles: [...cars].map(([type, parts]) => ({ type, parts })),
      weather: scripts.weather || null,
      // src: the row in p.objects, so moves in game can be saved back to the same row
      objects: (p.objects || []).map((o, src) => ({ o, src })).filter(({ o }) => objectOk(o))
        .map(({ o, src }) => ({ src, type: isModel(o.type) ? modelPath(o.type) : trim(o.type), pos: vec(o.pos), ori: vec(o.ori), scale: scaleOf(o), exact: !!o.exact })),
      textures: (p.assets || []).filter((a) => /\.paa$/i.test(a.path)).map((a) => ({ label: a.path.split('/').pop(), path: texPath(mod, a.path) })),
    });
  }

  function parseEditorExport(text) {
    // Accepts DayZ Editor "init.c" exports: SpawnObject("Type", "x y z", "y p r"[, scale]);
    const out = [];
    const re = /SpawnObject\s*\(\s*"([^"]+)"\s*,\s*"([^"]+)"\s*,\s*"([^"]+)"(?:\s*,\s*([\d.]+))?/g;
    let m;
    while ((m = re.exec(text))) {
      const o = { type: m[1], pos: vec(m[2]), ori: vec(m[3]) };
      if (m[4] && Number(m[4]) > 0 && Number(m[4]) !== 1) o.scale = Number(m[4]);
      out.push(o);
    }
    if (!out.length) {
      // Also accept JSON exports (.dze / .json) with "EditorObjects" or "Objects": [{ name|Type, pos|Position, ypr|Orientation }]
      try {
        const j = JSON.parse(text);
        const arr = Array.isArray(j) ? j : j.EditorObjects || j.Objects || j.objects || [];
        for (const o of arr) {
          const type = o.name || o.Type || o.type;
          const pos = o.pos || o.Position || o.position;
          const ori = o.ypr || o.Orientation || o.orientation || [0, 0, 0];
          if (type && pos) out.push({ type, pos: vec(Array.isArray(pos) ? pos.join(' ') : pos), ori: vec(Array.isArray(ori) ? ori.join(' ') : ori) });
        }
      } catch (e) { /* not JSON */ }
    }
    return out;
  }

  // Removed map objects from DayZ Editor (.dze/JSON "DeletedObjects") or lines of "ClassName x y z".
  function parseRemovals(text) {
    const out = [];
    try {
      const j = JSON.parse(text);
      const arr = Array.isArray(j) ? j : j.DeletedObjects || j.EditorDeletedObjects || j.EditorHiddenObjects || j.deletedObjects || j.Deleted || [];
      for (const o of arr) {
        const type = o.Type || o.type || o.name || o.Name || '';
        const pos = o.Position || o.position || o.pos;
        if (pos && validCls(String(type))) out.push({ type: String(type), pos: vec(Array.isArray(pos) ? pos.join(' ') : pos), radius: 3 });
      }
      return out;
    } catch (e) { /* not JSON */ }
    for (const line of String(text || '').split(/\r?\n/)) {
      const m = /^\s*"?([A-Za-z_]\w*)"?[\s,;:]+"?(-?[\d.]+)[\s,]+(-?[\d.]+)(?:[\s,]+(-?[\d.]+))?/.exec(line);
      if (m) out.push({ type: m[1], pos: m[4] != null ? `${m[2]} ${m[3]} ${m[4]}` : `${m[2]} 0 ${m[3]}`, radius: 3 });
    }
    return out;
  }

  root.DZGen = {
    generate, modId, texPath, testIds, testPlaces, parseEditorExport, parseRemovals, requiredAddons, parseTypes, typeEntry, chanceLine,
    SERVER_SETTINGS, cfgValue, xz, serverMods, startBat, isModel, modelOk, modelPath, scaleOf,
    VEHICLES, ADMIN_COMMANDS, GLOBALS, parseEvents, eventEntry, vehicleParts, dropPoints, adminIds, activeVehicles, objectsInitC,
  };
})(typeof window !== 'undefined' ? window : globalThis);
