// Building and item editing for the in-game Test menu (@<mod>_Test).
// Build: place bunkers, buildings, walls, wrecks, rocks and trees with a see-through copy you steer with keys
// (turn, raise, sink into the ground, tilt, resize); move or delete them; move, copy or remove map objects; clear an area.
// Edit item: recolour or retexture what you hold or look at, change its condition, and change its config values.
// Every change is saved on the server in profiles\<mod>_Test\changes.json. DayZ Mod Maker adds it to the mod and
// answers with profiles\<mod>_Test\imported.json, so the server knows what's in the mod now.
(function (root) {
  'use strict';
  const es = (s) => '"' + String(s ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, ' ') + '"';
  const v3 = (s) => {
    const n = String(s || '').trim().split(/[\s,]+/).map(Number).filter((x) => Number.isFinite(x));
    while (n.length < 3) n.push(0);
    return n.slice(0, 3).join(' ');
  };

  // procedural colour textures: DayZ draws a flat colour from "#(argb,8,8,3)color(r,g,b,a,CO)"
  const COLOURS = [['Black', '0.04,0.04,0.04'], ['White', '0.9,0.9,0.9'], ['Grey', '0.35,0.35,0.35'], ['Red', '0.6,0.05,0.05'],
    ['Orange', '0.85,0.35,0.05'], ['Yellow', '0.85,0.7,0.1'], ['Olive', '0.25,0.28,0.12'], ['Green', '0.1,0.35,0.1'],
    ['Tan', '0.55,0.45,0.3'], ['Brown', '0.3,0.2,0.1'], ['Blue', '0.08,0.15,0.45'], ['Navy', '0.04,0.06,0.18'],
    ['Pink', '0.85,0.4,0.6'], ['Purple', '0.35,0.1,0.45']];
  const colourTex = (rgb) => `#(argb,8,8,3)color(${rgb},1,CO)`;

  // config values the Edit item tab can change: [key, label, kind (n number, a list of numbers, t text), own items only]
  const SETTINGS = [
    ['weight', 'Weight (grams)', 'n'], ['itemSize[]', 'Size in inventory (width height)', 'a'],
    ['itemsCargoSize[]', 'Room inside (width height)', 'a'], ['varQuantityMax', 'Most it holds (quantity)', 'n'],
    ['varQuantityInit', 'Quantity when it spawns', 'n'], ['varStackMax', 'Stack size', 'n'], ['count', 'Magazine capacity', 'n'],
    ['heatIsolation', 'Warmth (0 to 1)', 'n'], ['absorbency', 'Soaks up water (0 to 1)', 'n'],
    ['displayName', 'Name', 't'], ['descriptionShort', 'Description', 't'],
    ['health', 'Health (hit points)', 'n', true], ['Nutrition/energy', 'Food energy', 'n', true], ['Nutrition/water', 'Water', 'n', true],
    ['Nutrition/fullnessIndex', 'How filling', 'n', true], ['Nutrition/toxicity', 'Toxicity', 'n', true],
  ];

  const BUILD_CATS = ['Built this session', 'Bunkers & military', 'Buildings', 'Walls & fences', 'Wrecks', 'Other objects',
    'Rocks & cliffs', 'Trees & bushes', 'Ground & map tools'];
  const EDIT_CATS = ['Looks', 'Condition (live)', 'Settings for my mod'];

  // ---------------------------------------------------------------- 4_World: shared helpers, saving, the server side
  function buildC(T, mod, info) {
    const objs = info.objects || [];
    return `// ${T}: building and item editing in game. The server places what you build, removes map objects, applies
// item changes, and saves everything to profiles\\${T}\\changes.json for DayZ Mod Maker to add to ${mod}.

// Used by the server and the game: models, map objects, positions as text.
class ${T}_World
{
	// rocks, trees and bushes are placed by their model file (like DayZ's own object spawner), everything else by class name
	static bool IsModel(string type)
	{
		return type.Contains("\\\\") || type.Contains("/");
	}

	// only models in DZ\\plants and DZ\\rocks (and Livonia's and Sakhal's versions), as DayZ allows
	static bool ModelOk(string type)
	{
		string s = Path(type);
		s.ToLower();
		int end = s.Length() - 4;
		if (end < 0 || s.IndexOf(".p3d") != end)
			return false;
		array<string> ok = {"dz\\\\plants\\\\", "dz\\\\plants_bliss\\\\", "dz\\\\plants_sakhal\\\\", "dz\\\\rocks\\\\", "dz\\\\rocks_bliss\\\\", "dz\\\\rocks_sakhal\\\\"};
		foreach (string start : ok)
		{
			if (s.IndexOf(start) == 0)
				return true;
		}
		return false;
	}

	// a model path written as DZ\\folder\\file.p3d
	static string Path(string model)
	{
		string s = model;
		s.Replace("/", "\\\\");
		while (s.IndexOf("\\\\") == 0)
			s = s.Substring(1, s.Length() - 1);
		string low = s;
		low.ToLower();
		if (low.IndexOf("dz\\\\") != 0)
			s = "DZ\\\\" + s;
		return s;
	}

	// the model's file name in lower case: the same model matches however its folder is written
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

	// what to call a class or model in messages
	static string Label(string type)
	{
		if (!IsModel(type))
			return type;
		string s = Shape(type);
		int dot = s.IndexOf(".p3d");
		if (dot > 0)
			s = s.Substring(0, dot);
		return s;
	}

	// an object counts as "key": its class name, or for a model path the same model file
	static bool Matches(Object obj, string key)
	{
		if (!obj || key == "" || key == "-")
			return false;
		if (IsModel(key))
			return Shape(obj.GetShapeName()) == Shape(key);
		return obj.GetType() == key;
	}

	// never players, creatures, items, vehicles or player bases
	static bool Removable(Object obj)
	{
		if (!obj)
			return false;
		if (obj.IsInherited(Man) || obj.IsInherited(DayZCreature) || obj.IsInherited(ItemBase) || obj.IsInherited(Transport) || obj.IsInherited(BaseBuildingBase))
			return false;
		return true;
	}

	static bool Networked(Object obj)
	{
		int low;
		int high;
		obj.GetNetworkID(low, high);
		return low != 0 || high != 0;
	}

	// nature: trees, bushes and rocks; otherwise buildings, walls and other map objects too
	static bool Clearable(Object obj, bool nature)
	{
		if (!Removable(obj))
			return false;
		if (obj.IsTree() || obj.IsBush() || obj.IsRock())
			return true;
		if (nature)
			return false;
		return obj.IsBuilding() || obj.GetType() == "";
	}

	// in the game: the server removed a map object, so remove the game's own copy of it
	static int RemoveAt(vector pos, string key, float radius, bool game)
	{
		array<Object> found = new array<Object>;
		GetGame().GetObjectsAtPosition(pos, radius, found, null);
		int n = 0;
		foreach (Object obj : found)
		{
			if (!Removable(obj) || !Matches(obj, key))
				continue;
			if (game && Networked(obj))
				continue;
			GetGame().ObjectDelete(obj);
			n++;
		}
		return n;
	}

	static int Clear(vector pos, float radius, bool nature, bool game)
	{
		array<Object> found = new array<Object>;
		GetGame().GetObjectsAtPosition(pos, radius, found, null);
		int n = 0;
		foreach (Object obj : found)
		{
			if (!Clearable(obj, nature))
				continue;
			if (game && Networked(obj))
				continue;
			GetGame().ObjectDelete(obj);
			n++;
		}
		return n;
	}

	// metres with two decimals, for the save file
	static string M(float f)
	{
		int cm = Math.Round(f * 100);
		string sign = "";
		if (cm < 0)
		{
			sign = "-";
			cm = -cm;
		}
		int whole = cm / 100;
		int part = cm % 100;
		string rest = part.ToString();
		if (part < 10)
			rest = "0" + rest;
		return sign + whole.ToString() + "." + rest;
	}

	static string Vec(vector v)
	{
		return M(v[0]) + " " + M(v[1]) + " " + M(v[2]);
	}

	static vector ToVec(string s)
	{
		array<string> n = new array<string>;
		s.Split(" ", n);
		if (n.Count() < 3)
			return vector.Zero;
		string a = n[0];
		string b = n[1];
		string c = n[2];
		return Vector(a.ToFloat(), b.ToFloat(), c.ToFloat());
	}
}

// One object the Test menu knows: built this session, or placed by ${mod} at start (src = its row in the mod).
class ${T}_Built
{
	string m_Type;
	vector m_Pos;
	vector m_Ypr;
	float m_Scale = 1;
	int m_Src = -1;
	bool m_Exact = true;
	bool m_Changed;
	bool m_Gone;
	bool m_Picked;
	bool m_Dropped;
	int m_Seq;
	Object m_Obj;
}

// The save file DayZ Mod Maker reads: profiles\\${T}\\changes.json
class ${T}_SaveObject
{
	int id;
	int src;
	string type;
	string pos;
	string ypr;
	float scale;
}

class ${T}_SaveRemoval
{
	int id;
	int seq;
	string type;
	string what;
	string pos;
	float radius;
}

class ${T}_SaveEdit
{
	int id;
	int seq;
	string cls;
	string parent;
	string section;
	string addon;
	string key;
	string value;
}

class ${T}_SaveFile
{
	int version;
	string mod;
	string session;
	int seq;
	string world;
	string saved;
	ref array<ref ${T}_SaveObject> objects;
	ref array<int> deleted;
	ref array<ref ${T}_SaveRemoval> removed;
	ref array<ref ${T}_SaveEdit> edits;
}

// DayZ Mod Maker's answer after adding the changes up to "seq" to the mod: profiles\\${T}\\imported.json
class ${T}_Imported
{
	string session;
	int seq;
	ref array<int> ids;
	ref array<int> rows;
	ref array<int> remap;
}

class ${T}_Build
{
	static const string FILE = "$profile:${T}/changes.json";
	static const string DONE = "$profile:${T}/imported.json";

	protected ref array<ref ${T}_Built> m_List;
	protected ref array<string> m_Undo;
	protected ref array<ref ${T}_SaveRemoval> m_Removed;
	protected ref array<ref ${T}_SaveEdit> m_Edits;
	protected ref array<string> m_ShareKind;
	protected ref array<string> m_ShareText;
	protected string m_Session = "";
	protected int m_Seq;
	protected int m_NextId = 1;

	void ${T}_Build()
	{
		m_List = new array<ref ${T}_Built>;
		m_Undo = new array<string>;
		m_Removed = new array<ref ${T}_SaveRemoval>;
		m_Edits = new array<ref ${T}_SaveEdit>;
		m_ShareKind = new array<string>;
		m_ShareText = new array<string>;
		GetGame().GetCallQueue(CALL_CATEGORY_GAMEPLAY).CallLater(Start, 3000, false);
		GetGame().GetCallQueue(CALL_CATEGORY_GAMEPLAY).CallLater(CheckImported, 3000, true);
	}

	void Start()
	{
		Adopt();
		Load();
		if (m_Session == "")
			m_Session = Stamp();
		ApplyImported();
		Save();
	}

	// ------------------------------------------------ what ${mod} places at every start, so it can be moved too
	void Adopt()
	{
${objs.map((o) => `\t\tAdd(${o.src}, ${es(o.type)}, "${v3(o.pos)}", "${v3(o.ori)}", ${o.scale}, ${o.exact ? 'true' : 'false'});\n`).join('')}	}

	void Add(int src, string type, vector pos, vector ypr, float scale, bool exact)
	{
		vector at = pos;
		float ground = GetGame().SurfaceY(at[0], at[2]);
		if (!exact && at[1] < ground)
			at[1] = ground;
		${T}_Built b = new ${T}_Built;
		b.m_Type = type;
		b.m_Pos = at;
		b.m_Ypr = ypr;
		b.m_Scale = scale;
		b.m_Src = src;
		b.m_Exact = exact;
		b.m_Obj = Find(type, at, 1.0);
		m_List.Insert(b);
	}

	Object Find(string key, vector at, float radius)
	{
		array<Object> found = new array<Object>;
		GetGame().GetObjectsAtPosition(at, radius, found, null);
		Object best = null;
		float bestDist = radius + 1;
		foreach (Object obj : found)
		{
			if (!${T}_World.Matches(obj, key))
				continue;
			float d = vector.Distance(obj.GetPosition(), at);
			if (d < bestDist)
			{
				best = obj;
				bestDist = d;
			}
		}
		return best;
	}

	// an object the mod places at start, of this type at this spot
	${T}_Built Same(string type, vector at)
	{
		foreach (${T}_Built b : m_List)
		{
			if (b.m_Src >= 0 && !b.m_Dropped && b.m_Type == type && vector.Distance(b.m_Pos, at) < 0.1)
				return b;
		}
		return null;
	}

	${T}_Built BySrc(int src)
	{
		foreach (${T}_Built b : m_List)
		{
			if (b.m_Src == src && !b.m_Dropped)
				return b;
		}
		return null;
	}

	bool IsEntry(Object obj)
	{
		foreach (${T}_Built b : m_List)
		{
			if (b.m_Obj && b.m_Obj == obj)
				return true;
		}
		return false;
	}

	// the entry nearest to a spot (within half a metre), or -1
	int Nearest(vector at, string key)
	{
		int best = -1;
		float bestDist = 0.75;
		for (int k = 0; k < m_List.Count(); k++)
		{
			${T}_Built b = m_List[k];
			if (b.m_Gone || b.m_Dropped || !b.m_Obj)
				continue;
			float d = vector.Distance(b.m_Obj.GetPosition(), at);
			if (d < bestDist)
			{
				best = k;
				bestDist = d;
			}
		}
		return best;
	}

	// a map object (not one of ours) at a spot
	Object MapObject(vector at, string key)
	{
		array<Object> found = new array<Object>;
		GetGame().GetObjectsAtPosition(at, 0.75, found, null);
		foreach (Object obj : found)
		{
			if (${T}_World.Removable(obj) && ${T}_World.Matches(obj, key) && !IsEntry(obj))
				return obj;
		}
		return null;
	}

	bool Allowed(string type)
	{
		if (${T}_World.IsModel(type))
			return ${T}_World.ModelOk(type);
		if (!GetGame().ConfigIsExisting("CfgVehicles " + type))
			return false;
		return !GetGame().IsKindOf(type, "DZ_LightAI") && !GetGame().IsKindOf(type, "Man");
	}

	Object Create(string type, vector pos, vector ypr, float scale)
	{
		Object obj;
		if (${T}_World.IsModel(type))
		{
			if (!${T}_World.ModelOk(type))
				return null;
			obj = GetGame().CreateStaticObjectUsingP3D(${T}_World.Path(type), pos, ypr, scale, false, true);
			return obj;
		}
		obj = GetGame().CreateObjectEx(type, pos, ECE_SETUP | ECE_UPDATEPATHGRAPH | ECE_CREATEPHYSICS | ECE_NOLIFETIME | ECE_KEEPHEIGHT);
		if (!obj)
			return null;
		obj.SetPosition(pos);
		obj.SetOrientation(ypr);
		if (scale != 1)
			obj.SetScale(scale);
		obj.Update();
		return obj;
	}

	// a class name for a map object that can be placed again, or its rock/tree model, or "" if it can't be placed
	string CopyType(Object obj)
	{
		string type = obj.GetType();
		if (type != "" && GetGame().ConfigIsExisting("CfgVehicles " + type))
			return type;
		string shape = obj.GetShapeName();
		if (${T}_World.ModelOk(shape))
			return ${T}_World.Path(shape);
		return "";
	}

	// ------------------------------------------------ commands from the Build tab
	void Command(${T}_Server srv, PlayerBase player, array<string> a)
	{
		if (a.Count() < 1)
			return;
		string what = a[0];
		if (what == "place" && a.Count() >= 8)
		{
			string type = a[1];
			string posText = a[2];
			string yprText = a[3];
			string scaleText = a[4];
			string entryText = a[5];
			float scale = scaleText.ToFloat() / 100;
			Place(srv, player, type, ${T}_Data.P(posText), ${T}_Data.P(yprText), scale, entryText.ToInt(), a[6], a[7]);
		}
		else if ((what == "pick" || what == "del") && a.Count() >= 3)
		{
			string atText = a[1];
			string key = a[2];
			if (what == "pick")
				Pick(srv, player, ${T}_Data.P(atText), key, -1);
			else
				DeleteAt(srv, player, ${T}_Data.P(atText), key);
		}
		else if (what == "pickidx" && a.Count() >= 2)
		{
			string idxText = a[1];
			Pick(srv, player, vector.Zero, "-", idxText.ToInt());
		}
		else if (what == "cancel" && a.Count() >= 2)
		{
			string cancelText = a[1];
			Cancel(cancelText.ToInt());
		}
		else if (what == "clear" && a.Count() >= 4)
		{
			string centre = a[1];
			string radiusText = a[2];
			string kind = a[3];
			Clear(srv, player, ${T}_Data.P(centre), radiusText.ToFloat(), kind == "nature");
		}
		else if (what == "undo")
			Undo(srv, player);
		else if (what == "list")
			SendList(srv, player);
		else if (what == "save")
		{
			Save();
			int saved = Pending();
			srv.Tell(player, "Saved " + saved.ToString() + " changes to profiles\\\\${T}\\\\changes.json. DayZ Mod Maker adds them to ${mod}.");
		}
	}

	void Place(${T}_Server srv, PlayerBase player, string type, vector pos, vector ypr, float scale, int entry, string hidePos, string hideKey)
	{
		if (!Allowed(type))
		{
			srv.Tell(player, "Can't build " + type + " here: only buildings and objects with a class name, rocks and trees.");
			return;
		}
		float size = Math.Clamp(scale, 0.05, 20);
		if (hideKey != "-")
		{
			Object original = MapObject(${T}_Data.P(hidePos), hideKey);
			if (original)
				Hide(srv, original);
		}
		${T}_Built b = null;
		int k = entry;
		if (k >= 0 && k < m_List.Count())
			b = m_List[k];
		if (b && b.m_Picked)
		{
			string old = "move|" + k.ToString() + "|" + Flag(b.m_Changed) + "|" + b.m_Type + "|" + ${T}_Data.V(b.m_Pos) + "|" + ${T}_Data.V(b.m_Ypr) + "|" + Hundredths(b.m_Scale) + "|" + Flag(b.m_Exact);
			m_Undo.Insert(old);
		}
		else
		{
			b = new ${T}_Built;
			m_List.Insert(b);
			k = m_List.Count() - 1;
			m_Undo.Insert("add|" + k.ToString());
		}
		b.m_Type = type;
		b.m_Pos = pos;
		b.m_Ypr = ypr;
		b.m_Scale = size;
		b.m_Exact = true;
		b.m_Gone = false;
		b.m_Picked = false;
		b.m_Changed = true;
		b.m_Seq = m_Seq + 1;
		b.m_Obj = Create(type, pos, ypr, size);
		Save();
		if (!b.m_Obj)
			srv.Tell(player, "DayZ couldn't place " + ${T}_World.Label(type) + ". It's saved anyway; check the server log.");
		else
		{
			int pending = Pending();
			srv.Tell(player, "Placed " + ${T}_World.Label(type) + ". Saved for your mod (" + pending.ToString() + " changes). Undo takes it back.");
		}
	}

	// "move": take an object of ours (it comes back as a see-through copy to steer), or copy a map object to move it
	void Pick(${T}_Server srv, PlayerBase player, vector at, string key, int index)
	{
		int k = index;
		if (k < 0)
			k = Nearest(at, key);
		if (k >= 0 && k < m_List.Count())
		{
			${T}_Built b = m_List[k];
			if (b.m_Gone || b.m_Dropped)
			{
				srv.Tell(player, "That one isn't there any more.");
				return;
			}
			if (b.m_Obj)
				GetGame().ObjectDelete(b.m_Obj);
			b.m_Gone = true;
			b.m_Picked = true;
			srv.Send(player, "ghost", k.ToString() + "|" + b.m_Type + "|" + ${T}_Data.V(b.m_Pos) + "|" + ${T}_Data.V(b.m_Ypr) + "|" + Hundredths(b.m_Scale) + "|-|-");
			srv.Tell(player, "Moving " + ${T}_World.Label(b.m_Type) + ": steer it, Insert puts it down, Delete puts it back where it was.");
			return;
		}
		if (index >= 0)
			return;
		Object obj = MapObject(at, key);
		if (!obj)
		{
			srv.Tell(player, "Aim at a building, rock, tree or something you built, then try again.");
			return;
		}
		string copy = CopyType(obj);
		if (copy == "")
		{
			srv.Tell(player, "This one can't be placed again (DayZ only lets mods place objects with a class name, rocks and trees). Delete what I look at removes it.");
			return;
		}
		vector pos = obj.GetPosition();
		srv.Send(player, "ghost", "-1|" + copy + "|" + ${T}_Data.V(pos) + "|" + ${T}_Data.V(obj.GetOrientation()) + "|" + Hundredths(obj.GetScale()) + "|" + ${T}_Data.V(pos) + "|" + key);
		srv.Tell(player, "Moving " + ${T}_World.Label(copy) + " (part of the map): the original goes when you put this down with Insert.");
	}

	void Cancel(int k)
	{
		if (k < 0 || k >= m_List.Count())
			return;
		${T}_Built b = m_List[k];
		if (!b.m_Picked)
			return;
		b.m_Picked = false;
		b.m_Gone = false;
		b.m_Obj = Create(b.m_Type, b.m_Pos, b.m_Ypr, b.m_Scale);
	}

	void DeleteAt(${T}_Server srv, PlayerBase player, vector at, string key)
	{
		int k = Nearest(at, key);
		if (k >= 0)
		{
			${T}_Built b = m_List[k];
			if (b.m_Obj)
				GetGame().ObjectDelete(b.m_Obj);
			b.m_Gone = true;
			b.m_Picked = false;
			b.m_Seq = m_Seq + 1;
			m_Undo.Insert("del|" + k.ToString());
			Save();
			srv.Tell(player, "Deleted " + ${T}_World.Label(b.m_Type) + ". Saved for your mod. Undo puts it back.");
			return;
		}
		Object obj = MapObject(at, key);
		if (!obj)
		{
			srv.Tell(player, "Aim at a building, rock, tree or something you built, then try again.");
			return;
		}
		string label = obj.GetType();
		if (label == "")
			label = ${T}_World.Label(obj.GetShapeName());
		Hide(srv, obj);
		Save();
		srv.Tell(player, "Removed " + label + " from the map. Saved for your mod. (Undo forgets it; it comes back after a restart.)");
	}

	// removes a map object here and in every game, and remembers it for the mod
	void Hide(${T}_Server srv, Object obj)
	{
		vector at = obj.GetPosition();
		string type = obj.GetType();
		string key = type;
		if (key == "" || !GetGame().ConfigIsExisting("CfgVehicles " + key))
			key = ${T}_World.Path(obj.GetShapeName());
		GetGame().ObjectDelete(obj);
		${T}_SaveRemoval r = new ${T}_SaveRemoval;
		r.id = m_NextId;
		m_NextId++;
		r.seq = m_Seq + 1;
		r.type = key;
		r.what = "";
		r.pos = ${T}_World.Vec(at);
		r.radius = 0.5;
		m_Removed.Insert(r);
		int id = r.id;
		m_Undo.Insert("rem|" + id.ToString());
		Share(srv, "hide", ${T}_Data.V(at) + "|" + key);
	}

	void Clear(${T}_Server srv, PlayerBase player, vector at, float radius, bool nature)
	{
		float r = Math.Clamp(radius, 1, 200);
		array<Object> found = new array<Object>;
		GetGame().GetObjectsAtPosition(at, r, found, null);
		int n = 0;
		foreach (Object obj : found)
		{
			if (!${T}_World.Clearable(obj, nature) || IsEntry(obj))
				continue;
			GetGame().ObjectDelete(obj);
			n++;
		}
		${T}_SaveRemoval rem = new ${T}_SaveRemoval;
		rem.id = m_NextId;
		m_NextId++;
		rem.seq = m_Seq + 1;
		rem.type = "";
		rem.what = "";
		if (nature)
			rem.what = "nature";
		rem.pos = ${T}_World.Vec(at);
		rem.radius = r;
		m_Removed.Insert(rem);
		int id = rem.id;
		m_Undo.Insert("rem|" + id.ToString());
		Share(srv, "clear", ${T}_Data.V(at) + "|" + Hundredths(r) + "|" + Flag(nature));
		Save();
		int metres = Math.Round(r);
		if (nature)
			srv.Tell(player, "Cleared " + n.ToString() + " trees, bushes and rocks within " + metres.ToString() + " m. Saved for your mod.");
		else
			srv.Tell(player, "Cleared " + n.ToString() + " map objects within " + metres.ToString() + " m. Saved for your mod.");
	}

	void Undo(${T}_Server srv, PlayerBase player)
	{
		if (m_Undo.Count() == 0)
		{
			srv.Tell(player, "Nothing to undo.");
			return;
		}
		string op = m_Undo[m_Undo.Count() - 1];
		m_Undo.Remove(m_Undo.Count() - 1);
		array<string> u = new array<string>;
		op.Split("|", u);
		string kind = u[0];
		string idText = u[1];
		int k = idText.ToInt();
		if (kind == "rem")
		{
			for (int r = m_Removed.Count() - 1; r >= 0; r--)
			{
				if (m_Removed[r].id == k)
					m_Removed.RemoveOrdered(r);
			}
			Save();
			srv.Tell(player, "Forgot that removal: it won't be in your mod. It's back after a restart (it can't come back while the server runs).");
			return;
		}
		if (k < 0 || k >= m_List.Count())
			return;
		${T}_Built b = m_List[k];
		if (b.m_Obj)
			GetGame().ObjectDelete(b.m_Obj);
		b.m_Picked = false;
		if (kind == "add")
		{
			b.m_Gone = true;
			b.m_Dropped = true;
			srv.Tell(player, "Took back " + ${T}_World.Label(b.m_Type) + ".");
		}
		else if (kind == "del")
		{
			b.m_Gone = false;
			b.m_Obj = Create(b.m_Type, b.m_Pos, b.m_Ypr, b.m_Scale);
			srv.Tell(player, "Put back " + ${T}_World.Label(b.m_Type) + ".");
		}
		else if (kind == "move" && u.Count() >= 8)
		{
			string changed = u[2];
			string posText = u[4];
			string yprText = u[5];
			string scaleText = u[6];
			string exact = u[7];
			b.m_Changed = changed == "1";
			b.m_Type = u[3];
			b.m_Pos = ${T}_Data.P(posText);
			b.m_Ypr = ${T}_Data.P(yprText);
			b.m_Scale = scaleText.ToFloat() / 100;
			b.m_Exact = exact == "1";
			b.m_Gone = false;
			b.m_Obj = Create(b.m_Type, b.m_Pos, b.m_Ypr, b.m_Scale);
			srv.Tell(player, "Moved " + ${T}_World.Label(b.m_Type) + " back.");
		}
		b.m_Seq = m_Seq + 1;
		Save();
	}

	// "id|label|metres away" lines, newest first, for the Build tab
	void SendList(${T}_Server srv, PlayerBase player)
	{
		string text = "";
		int shown = 0;
		vector me = player.GetPosition();
		for (int k = m_List.Count() - 1; k >= 0 && shown < 150; k--)
		{
			${T}_Built b = m_List[k];
			if (b.m_Gone || b.m_Dropped)
				continue;
			if (b.m_Src >= 0 && !b.m_Changed)
				continue;
			int away = Math.Round(vector.Distance(me, b.m_Pos));
			text += k.ToString() + "|" + ${T}_World.Label(b.m_Type) + "|" + away.ToString() + "\\n";
			shown++;
		}
		for (int j = 0; j < m_List.Count() && shown < 150; j++)
		{
			${T}_Built c = m_List[j];
			if (c.m_Src < 0 || c.m_Changed || c.m_Gone || c.m_Dropped)
				continue;
			int far = Math.Round(vector.Distance(me, c.m_Pos));
			text += j.ToString() + "|" + ${T}_World.Label(c.m_Type) + " (from your mod)|" + far.ToString() + "\\n";
			shown++;
		}
		srv.Send(player, "built", text);
	}

	// ------------------------------------------------ commands from the Edit item tab
	void Edit(${T}_Server srv, PlayerBase player, array<string> a)
	{
		if (a.Count() < 1)
			return;
		string what = a[0];
		if (what == "tex" && a.Count() >= 5)
		{
			string low = a[1];
			string high = a[2];
			string indexText = a[3];
			string tex = a[4];
			EntityAI e = EntityAI.Cast(GetGame().GetObjectByNetworkId(low.ToInt(), high.ToInt()));
			if (!e)
			{
				srv.Tell(player, "Hold it or look at it first.");
				return;
			}
			e.SetObjectTexture(indexText.ToInt(), tex);
			Broadcast(srv, "tex", low + "|" + high + "|" + indexText + "|" + tex);
		}
		else if (what == "cond" && a.Count() >= 4)
		{
			string lowText = a[1];
			string highText = a[2];
			string cond = a[3];
			Condition(srv, player, EntityAI.Cast(GetGame().GetObjectByNetworkId(lowText.ToInt(), highText.ToInt())), cond);
		}
		else if (what == "set" && a.Count() >= 7)
			SetValue(srv, player, a[1], a[2], a[3], a[4], a[5], a[6]);
	}

	void Condition(${T}_Server srv, PlayerBase player, EntityAI e, string cond)
	{
		if (!e)
		{
			srv.Tell(player, "Hold it or look at it first.");
			return;
		}
		ItemBase item = ItemBase.Cast(e);
		Edible_Base food = Edible_Base.Cast(e);
		string done = "";
		if (cond == "h100")
		{
			e.SetHealth01("", "", 1);
			done = "Pristine";
		}
		else if (cond == "h70")
		{
			e.SetHealth01("", "", 0.69);
			done = "Worn";
		}
		else if (cond == "h50")
		{
			e.SetHealth01("", "", 0.49);
			done = "Damaged";
		}
		else if (cond == "h30")
		{
			e.SetHealth01("", "", 0.29);
			done = "Badly damaged";
		}
		else if (cond == "ruin")
		{
			e.SetHealth("", "", 0);
			done = "Ruined";
		}
		else if (item && cond == "qfull")
		{
			item.SetQuantity(item.GetQuantityMax());
			done = "Full";
		}
		else if (item && cond == "qhalf")
		{
			item.SetQuantity(item.GetQuantityMax() / 2);
			done = "Half full";
		}
		else if (item && cond == "qempty")
		{
			item.SetQuantity(0, false);
			done = "Empty";
		}
		else if (cond == "hot")
		{
			e.SetTemperatureDirect(60);
			done = "Hot (60 C)";
		}
		else if (cond == "warm")
		{
			e.SetTemperatureDirect(30);
			done = "Warm (30 C)";
		}
		else if (cond == "cold")
		{
			e.SetTemperatureDirect(0);
			done = "Cold (0 C)";
		}
		else if (cond == "frozen")
		{
			e.SetTemperatureDirect(-20);
			done = "Frozen (-20 C)";
		}
		else if (cond == "wet")
		{
			e.SetWet(e.GetWetMax());
			done = "Soaked";
		}
		else if (cond == "dry")
		{
			e.SetWet(0);
			done = "Dry";
		}
		else if (food && food.GetFoodStage() && cond.IndexOf("food") == 0)
		{
			FoodStageType stage = FoodStageType.RAW;
			if (cond == "foodbaked")
				stage = FoodStageType.BAKED;
			else if (cond == "foodboiled")
				stage = FoodStageType.BOILED;
			else if (cond == "fooddried")
				stage = FoodStageType.DRIED;
			else if (cond == "foodburned")
				stage = FoodStageType.BURNED;
			else if (cond == "foodrotten")
				stage = FoodStageType.ROTTEN;
			food.ChangeFoodStage(stage);
			done = "Food stage changed";
		}
		else if (cond == "efull" && e.HasEnergyManager())
		{
			e.GetCompEM().SetEnergy(e.GetCompEM().GetEnergyMax());
			done = "Energy full";
		}
		else if (cond == "eempty" && e.HasEnergyManager())
		{
			e.GetCompEM().SetEnergy(0);
			done = "Energy empty";
		}
		if (done == "")
			srv.Tell(player, "That doesn't work on " + e.GetType() + ".");
		else
			srv.Tell(player, done + ": " + e.GetType() + ". (Live only: it isn't saved to your mod.)");
	}

	// a config value for the mod: applied when the mod is built and the server restarts
	void SetValue(${T}_Server srv, PlayerBase player, string cls, string key, string value, string parent, string section, string addon)
	{
		if (section != "CfgVehicles" && section != "CfgWeapons" && section != "CfgMagazines")
			return;
		if (!GetGame().ConfigIsExisting(section + " " + cls))
		{
			srv.Tell(player, "There's no class called " + cls + ".");
			return;
		}
		${T}_SaveEdit edit = null;
		foreach (${T}_SaveEdit old : m_Edits)
		{
			if (old.cls == cls && old.key == key)
				edit = old;
		}
		if (!edit)
		{
			edit = new ${T}_SaveEdit;
			edit.id = m_NextId;
			m_NextId++;
			m_Edits.Insert(edit);
		}
		edit.seq = m_Seq + 1;
		edit.cls = cls;
		edit.key = key;
		edit.value = value;
		edit.parent = Blank(parent);
		edit.section = section;
		edit.addon = Blank(addon);
		Save();
		srv.Tell(player, "Saved for your mod: " + cls + " " + key + " = " + value + ". It changes when the mod is built and the server restarts (Quick test does both).");
	}

	// ------------------------------------------------ sending to players
	void Broadcast(${T}_Server srv, string kind, string text)
	{
		array<Man> players = new array<Man>;
		GetGame().GetPlayers(players);
		foreach (Man man : players)
		{
			PlayerBase p = PlayerBase.Cast(man);
			if (p)
				srv.Send(p, kind, text);
		}
	}

	// map changes every game must copy, also sent to players who join later
	void Share(${T}_Server srv, string kind, string text)
	{
		m_ShareKind.Insert(kind);
		m_ShareText.Insert(text);
		Broadcast(srv, kind, text);
	}

	void OnConnect(${T}_Server srv, PlayerBase player)
	{
		for (int i = 0; i < m_ShareKind.Count(); i++)
		{
			srv.Send(player, m_ShareKind[i], m_ShareText[i]);
		}
	}

	// ------------------------------------------------ saving
	int Pending()
	{
		int n = m_Removed.Count() + m_Edits.Count();
		foreach (${T}_Built b : m_List)
		{
			if (b.m_Dropped)
				continue;
			if ((b.m_Gone && !b.m_Picked && b.m_Src >= 0) || (b.m_Changed && !b.m_Gone))
				n++;
		}
		return n;
	}

	void Save()
	{
		m_Seq++;
		${T}_SaveFile f = new ${T}_SaveFile;
		f.version = 1;
		f.mod = "${mod}";
		f.session = m_Session;
		f.seq = m_Seq;
		f.world = GetGame().GetWorldName();
		f.saved = Stamp();
		f.objects = new array<ref ${T}_SaveObject>;
		f.deleted = new array<int>;
		for (int k = 0; k < m_List.Count(); k++)
		{
			${T}_Built b = m_List[k];
			if (b.m_Dropped)
				continue;
			if (b.m_Gone && !b.m_Picked)
			{
				if (b.m_Src >= 0)
					f.deleted.Insert(b.m_Src);
				continue;
			}
			if (!b.m_Changed)
				continue;
			${T}_SaveObject so = new ${T}_SaveObject;
			so.id = k;
			so.src = b.m_Src;
			so.type = b.m_Type;
			so.pos = ${T}_World.Vec(b.m_Pos);
			so.ypr = ${T}_World.Vec(b.m_Ypr);
			so.scale = b.m_Scale;
			f.objects.Insert(so);
		}
		f.removed = m_Removed;
		f.edits = m_Edits;
		MakeDirectory("$profile:${T}");
		string err;
		if (!JsonFileLoader<${T}_SaveFile>.SaveFile(FILE, f, err))
			Print("[${T}] Couldn't save " + FILE + ": " + err);
	}

	// changes from earlier that DayZ Mod Maker hasn't added yet: build them again
	void Load()
	{
		if (!FileExist(FILE))
			return;
		${T}_SaveFile f;
		string err;
		if (!JsonFileLoader<${T}_SaveFile>.LoadFile(FILE, f, err) || !f)
		{
			Print("[${T}] Couldn't read " + FILE + ": " + err);
			return;
		}
		if (f.mod != "${mod}")
			return;
		m_Session = f.session;
		m_Seq = f.seq;
		if (f.deleted)
		{
			foreach (int src : f.deleted)
			{
				${T}_Built gone = BySrc(src);
				if (!gone)
					continue;
				if (gone.m_Obj)
					GetGame().ObjectDelete(gone.m_Obj);
				gone.m_Gone = true;
				gone.m_Seq = f.seq;
			}
		}
		if (f.objects)
		{
			foreach (${T}_SaveObject so : f.objects)
			{
				${T}_Built b = null;
				vector soPos = ${T}_World.ToVec(so.pos);
				if (so.src >= 0)
					b = BySrc(so.src);
				// already part of the mod (added by DayZ Mod Maker before the server got its answer)
				if (!b)
					b = Same(so.type, soPos);
				if (!b)
				{
					b = new ${T}_Built;
					m_List.Insert(b);
				}
				if (b.m_Obj)
					GetGame().ObjectDelete(b.m_Obj);
				b.m_Type = so.type;
				b.m_Pos = soPos;
				b.m_Ypr = ${T}_World.ToVec(so.ypr);
				b.m_Scale = so.scale;
				b.m_Exact = true;
				b.m_Changed = true;
				b.m_Gone = false;
				b.m_Seq = f.seq;
				b.m_Obj = Create(b.m_Type, b.m_Pos, b.m_Ypr, b.m_Scale);
			}
		}
		if (f.removed)
		{
			foreach (${T}_SaveRemoval r : f.removed)
			{
				vector at = ${T}_World.ToVec(r.pos);
				if (r.type != "")
				{
					${T}_World.RemoveAt(at, r.type, r.radius, false);
					m_ShareKind.Insert("hide");
					m_ShareText.Insert(${T}_Data.V(at) + "|" + r.type);
				}
				else
				{
					${T}_World.Clear(at, r.radius, r.what == "nature", false);
					m_ShareKind.Insert("clear");
					m_ShareText.Insert(${T}_Data.V(at) + "|" + Hundredths(r.radius) + "|" + Flag(r.what == "nature"));
				}
				if (r.id >= m_NextId)
					m_NextId = r.id + 1;
				m_Removed.Insert(r);
			}
		}
		if (f.edits)
		{
			foreach (${T}_SaveEdit e : f.edits)
			{
				if (e.id >= m_NextId)
					m_NextId = e.id + 1;
				m_Edits.Insert(e);
			}
		}
	}

	void CheckImported()
	{
		if (!FileExist(DONE))
			return;
		ApplyImported();
		Save();
	}

	// DayZ Mod Maker added the changes up to imp.seq to the mod: they're part of it now
	void ApplyImported()
	{
		if (!FileExist(DONE))
			return;
		${T}_Imported imp;
		string err;
		bool ok = JsonFileLoader<${T}_Imported>.LoadFile(DONE, imp, err);
		DeleteFile(DONE);
		if (!ok || !imp || imp.session != m_Session)
			return;
		if (imp.remap)
		{
			foreach (${T}_Built b : m_List)
			{
				if (b.m_Src < 0)
					continue;
				if (b.m_Src < imp.remap.Count())
					b.m_Src = imp.remap[b.m_Src];
				else
					b.m_Src = -1;
			}
		}
		if (imp.ids && imp.rows)
		{
			for (int i = 0; i < imp.ids.Count() && i < imp.rows.Count(); i++)
			{
				int k = imp.ids[i];
				if (k < 0 || k >= m_List.Count())
					continue;
				${T}_Built hit = m_List[k];
				hit.m_Src = imp.rows[i];
			}
		}
		foreach (${T}_Built c : m_List)
		{
			if (c.m_Seq > imp.seq)
				continue;
			c.m_Changed = false;
			if (c.m_Gone && !c.m_Picked)
				c.m_Dropped = true;
		}
		for (int r = m_Removed.Count() - 1; r >= 0; r--)
		{
			if (m_Removed[r].seq <= imp.seq)
				m_Removed.RemoveOrdered(r);
		}
		for (int j = m_Edits.Count() - 1; j >= 0; j--)
		{
			if (m_Edits[j].seq <= imp.seq)
				m_Edits.RemoveOrdered(j);
		}
		m_Undo.Clear();
	}

	// ------------------------------------------------ small helpers
	string Stamp()
	{
		int year;
		int month;
		int day;
		GetYearMonthDay(year, month, day);
		int hour;
		int minute;
		int second;
		GetHourMinuteSecond(hour, minute, second);
		return year.ToString() + "-" + Two(month) + "-" + Two(day) + " " + Two(hour) + ":" + Two(minute) + ":" + Two(second);
	}

	string Two(int n)
	{
		if (n < 10)
			return "0" + n.ToString();
		return n.ToString();
	}

	string Flag(bool b)
	{
		if (b)
			return "1";
		return "0";
	}

	string Hundredths(float f)
	{
		int n = Math.Round(f * 100);
		return n.ToString();
	}

	string Blank(string s)
	{
		if (s == "-")
			return "";
		return s;
	}
}
`;
  }

  // ---------------------------------------------------------------- 5_Mission: the see-through copy you steer, and the two menu tabs
  function builderC(T, mod, info, KEY) {
    const own = (info.items || []);
    const tex = (info.textures || []);
    return `// ${T}: building in game. A see-through copy follows your aim; keys turn, raise, tilt and resize it; Insert places it.
class ${T}_Builder
{
	static ref ${T}_Builder s_Me;

	protected string m_Type = "";
	protected Object m_Ghost;
	protected vector m_Base;
	protected vector m_Ypr;
	protected float m_Scale = 1;
	protected float m_Lift;
	protected bool m_Follow = true;
	protected int m_Entry = -1;
	protected string m_HidePos = "-";
	protected string m_HideKey = "-";
	protected int m_Seen = -1;

	static ${T}_Builder Get()
	{
		if (!s_Me)
			s_Me = new ${T}_Builder();
		return s_Me;
	}

	bool Active()
	{
		return m_Type != "";
	}

	Object Ghost()
	{
		return m_Ghost;
	}

	void Start(string type, vector pos, vector ypr, float scale, int entry, bool follow, string hidePos, string hideKey)
	{
		Remove();
		m_Type = type;
		m_Base = pos;
		m_Ypr = ypr;
		m_Scale = scale;
		if (m_Scale <= 0)
			m_Scale = 1;
		m_Entry = entry;
		m_Follow = follow;
		m_Lift = 0;
		m_HidePos = hidePos;
		m_HideKey = hideKey;
		if (${T}_World.IsModel(type))
			m_Ghost = GetGame().CreateStaticObjectUsingP3D(${T}_World.Path(type), pos, ypr, m_Scale, true);
		else
			m_Ghost = GetGame().CreateObjectEx(type, pos, ECE_LOCAL | ECE_KEEPHEIGHT | ECE_NOLIFETIME);
		if (!m_Ghost)
		{
			${T}_Data.s_Status = "Couldn't show " + ${T}_World.Label(type) + ".";
			if (m_Entry >= 0)
				${T}_Data.Send("build", "cancel|" + m_Entry.ToString());
			m_Type = "";
			return;
		}
		Apply();
		${T}_Data.s_Status = "Building " + ${T}_World.Label(type) + ": aim where it goes and press Insert. The keys are on screen.";
	}

	void Remove()
	{
		if (m_Ghost)
			GetGame().ObjectDelete(m_Ghost);
		m_Ghost = null;
	}

	void Stop()
	{
		if (!Active())
			return;
		if (m_Entry >= 0)
			${T}_Data.Send("build", "cancel|" + m_Entry.ToString());
		Remove();
		m_Type = "";
		m_Entry = -1;
		${T}_Data.s_BuildHelp = "";
		${T}_Data.s_Status = "Stopped building.";
	}

	vector Pos()
	{
		vector p = m_Base;
		p[1] = p[1] + m_Lift;
		return p;
	}

	void Apply()
	{
		if (!m_Ghost)
			return;
		m_Ghost.SetPosition(Pos());
		m_Ghost.SetOrientation(m_Ypr);
		m_Ghost.SetScale(m_Scale);
		m_Ghost.Update();
	}

	// where the camera points on the ground, up to 150 m away
	bool Aim(out vector pos)
	{
		vector from = GetGame().GetCurrentCameraPosition();
		vector to = from + (GetGame().GetCurrentCameraDirection() * 150);
		vector hitDir;
		int comp;
		return DayZPhysics.RaycastRV(from, to, pos, hitDir, comp, null, null, GetGame().GetPlayer(), false, true);
	}

	// a ghost the server sent: picking up something to move it
	void CheckServer()
	{
		if (m_Seen == ${T}_Data.s_GhostVersion)
			return;
		m_Seen = ${T}_Data.s_GhostVersion;
		if (m_Seen <= 0)
			return;
		array<string> g = new array<string>;
		${T}_Data.s_Ghost.Split("|", g);
		if (g.Count() < 7)
			return;
		string entryText = g[0];
		string posText = g[2];
		string yprText = g[3];
		string scaleText = g[4];
		Start(g[1], ${T}_Data.P(posText), ${T}_Data.P(yprText), scaleText.ToFloat() / 100, entryText.ToInt(), false, g[5], g[6]);
	}

	void Update(float dt, bool menuOpen)
	{
		CheckServer();
		if (!Active())
			return;
		if (!m_Ghost)
		{
			m_Type = "";
			${T}_Data.s_BuildHelp = "";
			return;
		}
		if (!menuOpen)
			Keys(dt);
		if (Active())
			${T}_Data.s_BuildHelp = Help();
	}

	void Keys(float dt)
	{
		float k = dt;
		if (KeyState(KeyCode.KC_LSHIFT))
			k = dt * 0.2;
		vector ypr = m_Ypr;
		if (KeyState(KeyCode.KC_LEFT))
			ypr[0] = ypr[0] - 60 * k;
		if (KeyState(KeyCode.KC_RIGHT))
			ypr[0] = ypr[0] + 60 * k;
		if (KeyState(KeyCode.KC_LBRACKET))
			ypr[1] = ypr[1] - 30 * k;
		if (KeyState(KeyCode.KC_RBRACKET))
			ypr[1] = ypr[1] + 30 * k;
		if (KeyState(KeyCode.KC_SEMICOLON))
			ypr[2] = ypr[2] - 30 * k;
		if (KeyState(KeyCode.KC_APOSTROPHE))
			ypr[2] = ypr[2] + 30 * k;
		if (ypr[0] < 0)
			ypr[0] = ypr[0] + 360;
		if (ypr[0] >= 360)
			ypr[0] = ypr[0] - 360;
		ypr[1] = Math.Clamp(ypr[1], -90, 90);
		ypr[2] = Math.Clamp(ypr[2], -90, 90);
		if (KeyState(KeyCode.KC_UP))
			m_Lift = m_Lift + 1.5 * k;
		if (KeyState(KeyCode.KC_DOWN))
			m_Lift = m_Lift - 1.5 * k;
		if (KeyState(KeyCode.KC_EQUALS))
			m_Scale = m_Scale * (1 + 0.6 * k);
		if (KeyState(KeyCode.KC_MINUS))
			m_Scale = m_Scale / (1 + 0.6 * k);
		m_Scale = Math.Clamp(m_Scale, 0.05, 20);
		if (KeyState(KeyCode.KC_HOME))
		{
			ClearKey(KeyCode.KC_HOME);
			m_Follow = !m_Follow;
		}
		if (KeyState(KeyCode.KC_END))
		{
			ClearKey(KeyCode.KC_END);
			ypr[1] = 0;
			ypr[2] = 0;
			m_Lift = 0;
			m_Scale = 1;
		}
		m_Ypr = ypr;
		if (m_Follow)
		{
			vector aim;
			if (Aim(aim))
				m_Base = aim;
		}
		Apply();
		if (KeyState(KeyCode.KC_INSERT))
		{
			ClearKey(KeyCode.KC_INSERT);
			Place();
		}
		if (KeyState(KeyCode.KC_DELETE))
		{
			ClearKey(KeyCode.KC_DELETE);
			Stop();
		}
	}

	void Place()
	{
		int scale = Math.Round(m_Scale * 100);
		string msg = "place|" + m_Type + "|" + ${T}_Data.V(Pos()) + "|" + ${T}_Data.V(m_Ypr) + "|" + scale.ToString() + "|" + m_Entry.ToString() + "|" + m_HidePos + "|" + m_HideKey;
		${T}_Data.Send("build", msg);
		m_Entry = -1;
		m_HidePos = "-";
		m_HideKey = "-";
	}

	string Help()
	{
		int yaw = Math.Round(m_Ypr[0]);
		int tilt = Math.Round(m_Ypr[1]);
		int lean = Math.Round(m_Ypr[2]);
		int lift = Math.Round(m_Lift * 10);
		int size = Math.Round(m_Scale * 100);
		string follow = "on";
		if (!m_Follow)
			follow = "off";
		string s = "BUILDING  " + ${T}_World.Label(m_Type) + "\\n";
		s += "Left / Right arrow: turn (" + yaw.ToString() + ")     Up / Down arrow: raise or sink into the ground (" + ${T}_World.M(m_Lift) + " m)\\n";
		s += "[  ]: tilt (" + tilt.ToString() + ")     ;  ': lean (" + lean.ToString() + ")     -  =: size (" + size.ToString() + "%)     Shift: slower\\n";
		s += "Home: follow my aim (" + follow + ")     End: straighten     Insert: place here     Delete: stop     ${KEY}: menu";
		return s;
	}
}

// Rock, cliff, tree and bush models from the game's files, and the ones around you.
class ${T}_Models
{
	static ref array<string> s_Path;
	static ref array<string> s_Label;
	static ref array<string> s_Search;
	static ref array<int> s_Cat;
	static ref map<string, int> s_Seen;

	static void Build()
	{
		if (s_Path)
			return;
		s_Path = new array<string>;
		s_Label = new array<string>;
		s_Search = new array<string>;
		s_Cat = new array<int>;
		s_Seen = new map<string, int>;
		Scan("DZ\\\\rocks", 6, 0);
		Scan("DZ\\\\rocks_bliss", 6, 0);
		Scan("DZ\\\\rocks_sakhal", 6, 0);
		Scan("DZ\\\\plants", 7, 0);
		Scan("DZ\\\\plants_bliss", 7, 0);
		Scan("DZ\\\\plants_sakhal", 7, 0);
		Nearby();
	}

	static void Scan(string folder, int cat, int depth)
	{
		string name = "";
		FileAttr attr;
		FindFileHandle handle = FindFile(folder + "\\\\*", name, attr, FindFileFlags.ALL);
		bool more = name != "";
		while (more && s_Path.Count() < 4000)
		{
			string low = name;
			low.ToLower();
			int end = low.Length() - 4;
			if (end > 0 && low.IndexOf(".p3d") == end)
				Add(folder + "\\\\" + name, cat);
			else if (depth < 3 && low.IndexOf(".") < 0 && low != "")
				Scan(folder + "\\\\" + name, cat, depth + 1);
			more = FindNextFile(handle, name, attr);
		}
		if (handle)
			CloseFindFile(handle);
	}

	// rocks, trees and bushes within 300 m, in case the game's files can't be listed
	static void Nearby()
	{
		PlayerBase player = PlayerBase.Cast(GetGame().GetPlayer());
		if (!player)
			return;
		array<Object> found = new array<Object>;
		GetGame().GetObjectsAtPosition(player.GetPosition(), 300, found, null);
		foreach (Object obj : found)
		{
			if (!obj)
				continue;
			int cat = 0;
			if (obj.IsRock())
				cat = 6;
			else if (obj.IsTree() || obj.IsBush())
				cat = 7;
			if (cat == 0)
				continue;
			string shape = obj.GetShapeName();
			if (${T}_World.ModelOk(shape))
				Add(${T}_World.Path(shape), cat);
		}
	}

	static void Add(string path, int cat)
	{
		string key = ${T}_World.Shape(path);
		if (s_Seen.Contains(key))
			return;
		s_Seen.Insert(key, 1);
		string low = path;
		low.ToLower();
		string where = "";
		if (low.Contains("_bliss"))
			where = ", Livonia";
		else if (low.Contains("_sakhal"))
			where = ", Sakhal";
		string label = ${T}_World.Label(path) + "   (" + path + where + ")";
		string search = label;
		search.ToLower();
		s_Path.Insert(path);
		s_Label.Insert(label);
		s_Search.Insert(search);
		s_Cat.Insert(cat);
	}
}

// The Build tab: categories, rows and buttons.
class ${T}_BuildTab
{
	static void Cats(TextListboxWidget cats)
	{
${BUILD_CATS.map((c) => `\t\tcats.AddItem(${es(c)}, null, 0);\n`).join('')}	}

	static void Fill(${T}_Menu m, int cat, string q)
	{
		if (cat == 0)
		{
			array<string> lines = new array<string>;
			${T}_Data.s_Built.Split("\\n", lines);
			foreach (string line : lines)
			{
				array<string> f = new array<string>;
				line.Split("|", f);
				if (f.Count() < 3)
					continue;
				m.AddRow(f[1] + "   (" + f[2] + " m away)", "entry|" + f[0]);
			}
			m.Info("What you built or moved, newest first, and what ${mod} places at start.\\n\\nPick one and press Build it to move it again. Delete what I look at removes it.\\n\\nEverything is saved for your mod as you go: DayZ Mod Maker adds it to the project (Test in DayZ page).");
			return;
		}
		if (cat >= 1 && cat <= 5)
		{
			for (int i = 0; i < ${T}_Catalog.s_Class.Count(); i++)
			{
				if (${T}_Catalog.s_Cat[i] != 9 || ${T}_Catalog.s_Build[i] != cat)
					continue;
				string s = ${T}_Catalog.s_Search[i];
				if (q != "" && !s.Contains(q))
					continue;
				m.AddRow(${T}_Catalog.s_Label[i], ${T}_Catalog.s_Class[i]);
				if (m.RowCount() >= 500)
					break;
			}
			Help(m, "Buildings and objects from every map, Livonia and Sakhal included. Search to narrow it down (try bunker, tower, wall, wreck).");
			return;
		}
		if (cat == 6 || cat == 7)
		{
			${T}_Models.Build();
			for (int j = 0; j < ${T}_Models.s_Path.Count(); j++)
			{
				if (${T}_Models.s_Cat[j] != cat)
					continue;
				string ms = ${T}_Models.s_Search[j];
				if (q != "" && !ms.Contains(q))
					continue;
				m.AddRow(${T}_Models.s_Label[j], ${T}_Models.s_Path[j]);
				if (m.RowCount() >= 500)
					break;
			}
			if (q.IndexOf(".p3d") > 0 && ${T}_World.ModelOk(q))
				m.AddRow("Use the model typed in Search: " + q, ${T}_World.Path(q));
			Help(m, "Make hills, cliffs and mountains from big rocks: build one, make it bigger (=), tilt it ([ ]) and sink it into the ground (Down arrow). Stack and overlap a few.\\n\\nThe list comes from the game's files and what grows within 300 m of you. To use one you see: aim at it and pick Copy what I look at (Ground & map tools).");
			return;
		}
		m.AddRow("Move what I look at (yours or part of the map)", "tool|pick");
		m.AddRow("Copy what I look at (build more of it)", "tool|copy");
		m.AddRow("Delete what I look at (yours or part of the map)", "tool|del");
		m.AddRow("Clear trees, bushes and rocks around me (metres in Value, 20 if empty)", "tool|clearnature");
		m.AddRow("Clear everything around me: buildings, walls, trees, rocks (metres in Value)", "tool|clearall");
		m.AddRow("Undo the last change", "tool|undo");
		m.AddRow("Stop building", "tool|stop");
		m.AddRow("Save now", "tool|save");
		m.Info("The ground's own shape (its height, rivers, roads) is part of the map file, so no mod can change it while DayZ runs. You can:\\n- build hills and cliffs from big rocks, sunk into the ground\\n- clear trees, rocks and buildings to open up an area\\n- move or copy any rock, tree or building you see\\n- place bunkers (search bunker in Bunkers & military)\\n\\nRemoved map objects are saved for your mod and stay gone after a restart.");
	}

	static void Help(${T}_Menu m, string first)
	{
		m.Info(first + "\\n\\nBuild it shows a see-through copy that follows your aim. Close the menu and steer it:\\nLeft / Right arrow: turn\\nUp / Down arrow: raise or sink into the ground\\n[ and ]: tilt     ; and ': lean\\n- and =: smaller or bigger\\nHome: stop or start following your aim\\nEnd: straighten\\nInsert: place it (again for another copy)\\nDelete: stop\\n\\nEach one is saved for your mod.");
	}

	static void Run(${T}_Menu m, int button, string value, string box)
	{
		if (button == 1)
		{
			Look("pick");
			m.Close();
			return;
		}
		if (button == 2)
		{
			Look("del");
			return;
		}
		if (button == 3)
		{
			${T}_Data.Send("build", "undo");
			return;
		}
		if (value == "")
		{
			m.Status("Pick something in the list first.");
			return;
		}
		Do(m, value, box);
	}

	static void Do(${T}_Menu m, string value, string box)
	{
		if (value.IndexOf("entry|") == 0)
		{
			${T}_Data.Send("build", "pickidx|" + value.Substring(6, value.Length() - 6));
			m.Close();
			return;
		}
		if (value.IndexOf("tool|") == 0)
		{
			Tool(m, value.Substring(5, value.Length() - 5), box);
			return;
		}
		vector dir = GetGame().GetCurrentCameraDirection();
		vector angles = dir.VectorToAngles();
		vector at = ${T}_Data.AimPos(60);
		${T}_Builder.Get().Start(value, at, Vector(angles[0], 0, 0), 1, -1, true, "-", "-");
		m.Close();
	}

	static void Tool(${T}_Menu m, string tool, string box)
	{
		PlayerBase player = PlayerBase.Cast(GetGame().GetPlayer());
		if (tool == "pick")
		{
			Look("pick");
			m.Close();
		}
		else if (tool == "del")
			Look("del");
		else if (tool == "copy")
		{
			Object obj = ${T}_Data.s_LookObj;
			if (!obj)
			{
				m.Status("Aim at it with the crosshair first, then open the menu.");
				return;
			}
			string copy = "";
			string type = obj.GetType();
			if (type != "" && GetGame().ConfigIsExisting("CfgVehicles " + type))
				copy = type;
			else if (${T}_World.ModelOk(obj.GetShapeName()))
				copy = ${T}_World.Path(obj.GetShapeName());
			if (copy == "")
			{
				m.Status("DayZ doesn't let mods place this one (only objects with a class name, rocks and trees).");
				return;
			}
			${T}_Builder.Get().Start(copy, obj.GetPosition(), obj.GetOrientation(), obj.GetScale(), -1, true, "-", "-");
			m.Close();
		}
		else if ((tool == "clearnature" || tool == "clearall") && player)
		{
			float radius = box.ToFloat();
			if (radius <= 0)
				radius = 20;
			string kind = "all";
			if (tool == "clearnature")
				kind = "nature";
			int r = Math.Round(radius * 100);
			${T}_Data.Send("build", "clear|" + ${T}_Data.V(player.GetPosition()) + "|" + r.ToString() + "|" + kind);
		}
		else if (tool == "undo")
			${T}_Data.Send("build", "undo");
		else if (tool == "stop")
			${T}_Builder.Get().Stop();
		else if (tool == "save")
			${T}_Data.Send("build", "save");
	}

	// pick up or delete what the crosshair was on
	static void Look(string cmd)
	{
		Object obj = ${T}_Data.s_LookObj;
		if (!obj)
		{
			${T}_Data.s_Status = "Aim at it with the crosshair first, then open the menu.";
			return;
		}
		string key = obj.GetType();
		if (key == "" || !GetGame().ConfigIsExisting("CfgVehicles " + key))
		{
			key = "-";
			if (obj.GetShapeName() != "")
				key = ${T}_World.Path(obj.GetShapeName());
		}
		${T}_Data.Send("build", cmd + "|" + ${T}_Data.V(obj.GetPosition()) + "|" + key);
	}
}

// The Edit item tab: what you hold (or look at), its looks, its condition, its config values for your mod.
class ${T}_EditTab
{
	static EntityAI s_Target;
	static string s_Cls = "";
	static string s_Section = "";
	static string s_Parent = "";
	static string s_Addon = "";
	static int s_Part = -1;
	static ref array<string> s_Parts;
	static ref array<string> s_Orig;
	static ref array<string> s_Now;
	static ref map<string, ref array<string>> s_Known;
	static ref map<string, string> s_Set;

	static void Cats(TextListboxWidget cats)
	{
${EDIT_CATS.map((c) => `\t\tcats.AddItem(${es(c)}, null, 0);\n`).join('')}	}

	// what's in your hands, or else what you look at (look: the other way round)
	static void Target(bool look)
	{
		PlayerBase player = PlayerBase.Cast(GetGame().GetPlayer());
		EntityAI e = null;
		if (!look && player)
			e = player.GetItemInHands();
		if (!e)
			e = EntityAI.Cast(${T}_Data.s_LookObj);
		if (!e && player)
			e = player.GetItemInHands();
		Use(e);
	}

	static string NetKey(EntityAI e)
	{
		int low;
		int high;
		e.GetNetworkID(low, high);
		return low.ToString() + "|" + high.ToString();
	}

	static void Use(EntityAI e)
	{
		s_Target = e;
		s_Part = -1;
		s_Cls = "";
		s_Addon = "";
		s_Parts = new array<string>;
		s_Orig = new array<string>;
		s_Now = new array<string>;
		if (!s_Known)
			s_Known = new map<string, ref array<string>>;
		if (!s_Set)
			s_Set = new map<string, string>;
		if (!e)
			return;
		s_Cls = e.GetType();
		s_Section = "CfgVehicles";
		if (GetGame().ConfigIsExisting("CfgWeapons " + s_Cls))
			s_Section = "CfgWeapons";
		else if (GetGame().ConfigIsExisting("CfgMagazines " + s_Cls))
			s_Section = "CfgMagazines";
		string parent = "";
		GetGame().ConfigGetBaseName(s_Section + " " + s_Cls, parent);
		s_Parent = parent;
		TStringArray parts = new TStringArray;
		GetGame().ConfigGetTextArray(s_Section + " " + s_Cls + " hiddenSelections", parts);
		TStringArray tex = new TStringArray;
		GetGame().ConfigGetTextArray(s_Section + " " + s_Cls + " hiddenSelectionsTextures", tex);
		array<string> known = s_Known.Get(NetKey(e));
		for (int i = 0; i < parts.Count(); i++)
		{
			s_Parts.Insert(parts[i]);
			string t = "";
			if (i < tex.Count())
				t = tex[i];
			s_Orig.Insert(t);
			if (known && i < known.Count())
				t = known[i];
			s_Now.Insert(t);
		}
	}

	static bool Own(string cls)
	{
${own.map((c) => `\t\tif (cls == ${es(c)})\n\t\t\treturn true;\n`).join('')}		return false;
	}

	// the CfgPatches addon that lists this class, for your mod's requiredAddons
	static string Addon()
	{
		if (s_Addon != "")
			return s_Addon;
		int count = GetGame().ConfigGetChildrenCount("CfgPatches");
		for (int i = 0; i < count; i++)
		{
			string name = "";
			GetGame().ConfigGetChildName("CfgPatches", i, name);
			TStringArray units = new TStringArray;
			GetGame().ConfigGetTextArray("CfgPatches " + name + " units", units);
			TStringArray weapons = new TStringArray;
			GetGame().ConfigGetTextArray("CfgPatches " + name + " weapons", weapons);
			if (units.Find(s_Cls) >= 0 || weapons.Find(s_Cls) >= 0)
			{
				s_Addon = name;
				return name;
			}
		}
		s_Addon = "-";
		return s_Addon;
	}

	static string FileOf(string path)
	{
		if (path == "")
			return "(none)";
		if (path.IndexOf("#") == 0)
			return path;
		return ${T}_World.Shape(path);
	}

	static void Fill(${T}_Menu m, int cat, string q)
	{
		if (!s_Target)
		{
			m.Info("Hold something, or aim at something and open the menu, then press Use what's in my hands or Use what I look at.\\n\\nLooks: change a part's colour or texture, live.\\nCondition: health, quantity, temperature, wetness, food stage, energy, live.\\nSettings: weight, size, capacity, warmth and more, saved for your mod.");
			return;
		}
		string head = s_Cls + "   (" + s_Section + ", based on " + s_Parent + ")";
		if (cat == 0)
		{
			if (s_Parts.Count() == 0)
			{
				m.Info(head + "\\n\\nIt has no parts that can be recoloured: its config has no hiddenSelections. Settings for my mod still work.");
				return;
			}
			if (s_Part < 0 || s_Part >= s_Parts.Count())
			{
				for (int i = 0; i < s_Parts.Count(); i++)
				{
					int n = i + 1;
					m.AddRow("Part " + n.ToString() + ": " + s_Parts[i] + "     now: " + FileOf(s_Now[i]), "part|" + i.ToString());
				}
				m.Info(head + "\\n\\nPick a part, then a colour or texture for it. It changes live, and it's saved for your mod (hiddenSelectionsTextures).");
				return;
			}
			m.AddRow("<< All parts", "back");
			m.AddRow("Original: " + FileOf(s_Orig[s_Part]), "tex|" + s_Orig[s_Part]);
${COLOURS.map(([name, rgb]) => `\t\t\tm.AddRow(${es('Colour: ' + name)}, ${es('tex|' + colourTex(rgb))});\n`).join('')}${tex.map((t) => `\t\t\tm.AddRow(${es('Your mod: ' + t.label)}, ${es('tex|' + t.path)});\n`).join('')}			Similar(m, s_Part);
			m.AddRow("The texture typed in Value (a .paa path or a #(argb,8,8,3)color(r,g,b,1,CO) colour)", "texbox");
			m.Info(head + "\\n\\nPart: " + s_Parts[s_Part] + "\\nNow: " + s_Now[s_Part] + "\\n\\nColours, the textures of its other versions, and your mod's textures. Your mod's textures work once the mod is built with them.");
			return;
		}
		if (cat == 1)
		{
			m.AddRow("Health: pristine (100%)", "cond|h100");
			m.AddRow("Health: worn (70%)", "cond|h70");
			m.AddRow("Health: damaged (50%)", "cond|h50");
			m.AddRow("Health: badly damaged (30%)", "cond|h30");
			m.AddRow("Health: ruined", "cond|ruin");
			ItemBase item = ItemBase.Cast(s_Target);
			if (item && item.HasQuantity())
			{
				m.AddRow("Quantity: full", "cond|qfull");
				m.AddRow("Quantity: half", "cond|qhalf");
				m.AddRow("Quantity: empty", "cond|qempty");
			}
			if (s_Target.CanHaveTemperature())
			{
				m.AddRow("Temperature: hot (60 C)", "cond|hot");
				m.AddRow("Temperature: warm (30 C)", "cond|warm");
				m.AddRow("Temperature: cold (0 C)", "cond|cold");
				m.AddRow("Temperature: frozen (-20 C)", "cond|frozen");
			}
			m.AddRow("Wet: soaked", "cond|wet");
			m.AddRow("Wet: dry", "cond|dry");
			Edible_Base food = Edible_Base.Cast(s_Target);
			if (food && food.GetFoodStage())
			{
				m.AddRow("Food: raw", "cond|foodraw");
				m.AddRow("Food: baked", "cond|foodbaked");
				m.AddRow("Food: boiled", "cond|foodboiled");
				m.AddRow("Food: dried", "cond|fooddried");
				m.AddRow("Food: burned", "cond|foodburned");
				m.AddRow("Food: rotten", "cond|foodrotten");
			}
			if (s_Target.HasEnergyManager())
			{
				m.AddRow("Energy / battery: full", "cond|efull");
				m.AddRow("Energy / battery: empty", "cond|eempty");
			}
			m.Info(head + "\\n\\nChanges this one, right now, to test how it behaves. Not saved to your mod: use Settings for that.");
			return;
		}
		bool own = Own(s_Cls);
${SETTINGS.map(([key, label, kind, ownOnly]) => `\t\t${ownOnly ? 'if (own)\n\t\t\t' : ''}Setting(m, ${es(key)}, ${es(label)}, ${es(kind)}, own);\n`).join('')}		m.AddRow("Another config value: type  name = value  in Value", "setany");
		string note = "These are saved for your mod and change when the mod is built and the server restarts (Quick test does both).";
		if (!own)
			note = note + "\\n\\n" + s_Cls + " is a vanilla item: the change goes to Change vanilla in DayZ Mod Maker.";
		m.Info(head + "\\n\\nPick a value, type the new one in Value, and press Change it.\\n\\n" + note);
	}

	// one config value as a row: "Weight (grams): 300   -> 1200 (saved)"
	static void Setting(${T}_Menu m, string key, string label, string kind, bool own)
	{
		string path = s_Section + " " + s_Cls + " " + key;
		path.Replace("[]", "");
		path.Replace("/", " ");
		if (key == "health")
			path = s_Section + " " + s_Cls + " DamageSystem GlobalHealth Health hitpoints";
		if (!own && !GetGame().ConfigIsExisting(path))
			return;
		string now = "";
		if (kind == "t")
			GetGame().ConfigGetText(path, now);
		else if (kind == "a")
		{
			TFloatArray values = new TFloatArray;
			GetGame().ConfigGetFloatArray(path, values);
			foreach (float v : values)
			{
				if (now != "")
					now += " ";
				now += v.ToString();
			}
		}
		else
		{
			float f = GetGame().ConfigGetFloat(path);
			now = f.ToString();
		}
		string row = label + ": " + now;
		string saved = "";
		if (s_Set.Find(s_Cls + "|" + key, saved))
			row += "     -> " + saved + " (saved for your mod)";
		m.AddRow(row, "set|" + key + "|" + kind);
	}

	// the textures the same part has on the item's other versions (other colours of a hoodie, a gun's camo...)
	static void Similar(${T}_Menu m, int part)
	{
		if (s_Parent == "")
			return;
		int count = GetGame().ConfigGetChildrenCount(s_Section);
		int added = 0;
		map<string, int> seen = new map<string, int>;
		seen.Insert(s_Orig[part], 1);
		for (int i = 0; i < count && added < 60; i++)
		{
			string cls = "";
			GetGame().ConfigGetChildName(s_Section, i, cls);
			string path = s_Section + " " + cls;
			string parent = "";
			GetGame().ConfigGetBaseName(path, parent);
			if (parent != s_Parent || cls == s_Cls)
				continue;
			TStringArray tex = new TStringArray;
			GetGame().ConfigGetTextArray(path + " hiddenSelectionsTextures", tex);
			if (part >= tex.Count())
				continue;
			string t = tex[part];
			if (t == "" || seen.Contains(t))
				continue;
			seen.Insert(t, 1);
			string name = "";
			GetGame().ConfigGetText(path + " displayName", name);
			if (name == "")
				name = cls;
			m.AddRow("From " + name + ": " + FileOf(t), "tex|" + t);
			added++;
		}
	}

	static void Run(${T}_Menu m, int button, string value, string box)
	{
		if (button == 1 || button == 2)
		{
			Target(button == 1);
			if (!s_Target)
				m.Status("Nothing found: hold something, or aim at it and open the menu.");
			else
				m.Status("Editing " + s_Cls + ".");
			m.Fill();
			return;
		}
		if (!s_Target)
		{
			m.Status("Hold something or look at it first.");
			return;
		}
		if (value == "")
		{
			m.Status("Pick something in the list first.");
			return;
		}
		Do(m, value, box);
	}

	static void Do(${T}_Menu m, string value, string box)
	{
		if (!s_Target)
			return;
		array<string> v = new array<string>;
		value.Split("|", v);
		string what = v[0];
		if (what == "part" && v.Count() >= 2)
		{
			string partText = v[1];
			s_Part = partText.ToInt();
			m.Fill();
			return;
		}
		if (what == "back")
		{
			s_Part = -1;
			m.Fill();
			return;
		}
		if (what == "tex" || what == "texbox")
		{
			string t = box;
			if (what == "tex")
				t = value.Substring(4, value.Length() - 4);
			t = t.Trim();
			if (t == "")
			{
				m.Status("Type a texture in Value first.");
				return;
			}
			Texture(m, t);
			return;
		}
		if (what == "cond" && v.Count() >= 2)
		{
			${T}_Data.Send("edit", "cond|" + NetKey(s_Target) + "|" + v[1]);
			return;
		}
		if (what == "set" && v.Count() >= 3)
		{
			string typed = box.Trim();
			if (typed == "")
			{
				m.Status("Type the new value in Value first.");
				return;
			}
			Save(m, v[1], AsValue(typed, v[2]));
			return;
		}
		if (what == "setany")
		{
			int eq = box.IndexOf("=");
			if (eq <= 0)
			{
				m.Status("Type  name = value  in Value, like  canBeSplit = 1");
				return;
			}
			string key = box.Substring(0, eq);
			string val = box.Substring(eq + 1, box.Length() - eq - 1);
			key = key.Trim();
			val = val.Trim();
			val.Replace(";", "");
			if (key == "" || val == "")
			{
				m.Status("Type  name = value  in Value.");
				return;
			}
			Save(m, key, val);
		}
	}

	// numbers as typed, lists as {a,b}, text in quotes
	static string AsValue(string typed, string kind)
	{
		string s = typed;
		if (kind == "a")
		{
			s.Replace(",", " ");
			array<string> parts = new array<string>;
			s.Split(" ", parts);
			string list = "";
			foreach (string p : parts)
			{
				if (list != "")
					list += ",";
				list += p;
			}
			return "{" + list + "}";
		}
		if (kind == "t")
		{
			s.Replace("\\"", "'");
			return "\\"" + s + "\\"";
		}
		return s;
	}

	static void Save(${T}_Menu m, string key, string value)
	{
		string parent = s_Parent;
		if (parent == "")
			parent = "-";
		// "|" separates the fields of the message
		string clean = value;
		clean.Replace("|", "/");
		${T}_Data.Send("edit", "set|" + s_Cls + "|" + key + "|" + clean + "|" + parent + "|" + s_Section + "|" + Addon());
		s_Set.Set(s_Cls + "|" + key, clean);
		m.Fill();
	}

	static void Texture(${T}_Menu m, string t)
	{
		if (s_Part < 0 || s_Part >= s_Now.Count())
			return;
		int part = s_Part;
		${T}_Data.Send("edit", "tex|" + NetKey(s_Target) + "|" + part.ToString() + "|" + t);
		s_Now.Set(s_Part, t);
		array<string> copy = new array<string>;
		copy.Copy(s_Now);
		s_Known.Set(NetKey(s_Target), copy);
		string all = "";
		foreach (string one : s_Now)
		{
			if (all != "")
				all += ",";
			all += "\\"" + one + "\\"";
		}
		Save(m, "hiddenSelectionsTextures[]", "{" + all + "}");
	}
}
`;
  }

  // ---------------------------------------------------------------- adding the in-game changes to the project (the app)
  // "4510.00 300.50 10210.00" -> "4510 300.5 10210"
  function cleanVec(s) {
    const n = String(s || '').trim().split(/\s+/).map(Number);
    if (n.length < 3 || n.some((x) => !Number.isFinite(x))) return '';
    return n.slice(0, 3).map((x) => String(Math.round(x * 100) / 100)).join(' ');
  }
  const cleanNum = (x, d) => { const n = Number(x); return Number.isFinite(n) ? Math.round(n * 10 ** d) / 10 ** d : null; };
  const unquote = (v) => String(v).trim().replace(/^"([\s\S]*)"$/, '$1').replace(/""/g, '"');
  const numList = (v) => String(v).replace(/[{}]/g, ' ').split(/[\s,]+/).filter(Boolean).map(Number).filter(Number.isFinite);
  const strList = (v) => [...String(v).matchAll(/"([^"]*)"/g)].map((m) => m[1]);
  const keyRe = (key) => new RegExp('^\\s*' + key.replace(/[[\]\\/.*+?^${}()|]/g, '\\$&') + '\\s*=.*$', 'm');
  // a "key = value;" line in config text: replaced if it's there, added if not
  function setLine(text, key, value) {
    const line = `${key} = ${value};`;
    const t = String(text || '').replace(/\r/g, '');
    if (keyRe(key).test(t)) return t.replace(keyRe(key), line);
    return (t.trim() ? t.replace(/\s*$/, '\n') : '') + line;
  }
  // the mod's own texture as the project has it (data/x.paa); vanilla paths and colours stay as they are
  function projectTex(mod, t) {
    const s = String(t || '').trim();
    const pre = mod.toLowerCase() + '\\';
    return s.toLowerCase().startsWith(pre) ? s.slice(pre.length).replace(/\\/g, '/') : s;
  }

  // one config value from the Edit item tab on one of the mod's own items
  function editOwnItem(it, mod, key, value) {
    const n = (v) => { const x = Number(unquote(v)); return Number.isFinite(x) ? String(x) : String(unquote(v)); };
    switch (key) {
      case 'weight': it.weight = n(value); return true;
      case 'heatIsolation': it.heat = n(value); return true;
      case 'varQuantityMax': it.quantMax = n(value); return true;
      case 'health': it.health = n(value); return true;
      case 'displayName': it.displayName = unquote(value); return true;
      case 'descriptionShort': it.description = unquote(value); return true;
      case 'itemSize[]': { const a = numList(value); if (a.length < 2) return false; it.sizeW = String(a[0]); it.sizeH = String(a[1]); return true; }
      case 'itemsCargoSize[]': { const a = numList(value); if (a.length < 2) return false; it.cargoW = String(a[0]); it.cargoH = String(a[1]); return true; }
      case 'hiddenSelectionsTextures[]': {
        const a = strList(value).map((t) => projectTex(mod, t));
        if (!a.length) return false;
        it.textures = a;
        return true;
      }
      default: break;
    }
    const nut = /^Nutrition\/(energy|water|fullnessIndex|toxicity)$/.exec(key);
    if (nut) {
      it.nutrition = it.nutrition || { energy: '', water: '', fullness: '', toxicity: '' };
      it.nutrition[nut[1] === 'fullnessIndex' ? 'fullness' : nut[1]] = n(value);
      return true;
    }
    if (!/^[A-Za-z_][A-Za-z0-9_]*(\[\])?$/.test(key)) return false;
    it.extra = setLine(it.extra, key, value);
    return true;
  }

  /**
   * Adds profiles\<mod>_Test\changes.json (what the server saved) to a project.
   * opts: { mod, newOverride(), last: {session, seq} of the previous import }.
   * Returns { ok, why, done (imported.json for the server), lines (what changed), count }.
   */
  function mergeChanges(p, data, opts) {
    const mod = opts.mod;
    const res = { ok: false, why: '', done: null, lines: [], count: 0 };
    if (!data || typeof data !== 'object') { res.why = 'The save file is empty.'; return res; }
    if (String(data.mod || '').toLowerCase() !== mod.toLowerCase()) { res.why = `The save file is for ${data.mod || 'another mod'}, not ${mod}.`; return res; }
    const last = opts.last || {};
    if (last.session && last.session === data.session && Number(data.seq) <= Number(last.seq)) { res.why = 'Already added.'; res.ok = true; res.done = { session: data.session, seq: data.seq, ids: [], rows: [], remap: null }; return res; }
    p.objects = p.objects || [];
    p.removals = p.removals || [];
    p.overrides = p.overrides || [];
    const rows = p.objects;
    const deleted = new Set((data.deleted || []).filter((k) => Number.isInteger(k) && k >= 0 && k < rows.length));
    let moved = 0;
    const added = [];
    for (const so of data.objects || []) {
      const type = String(so.type || '').trim();
      const pos = cleanVec(so.pos);
      if (!type || !pos) continue;
      const row = { type, pos, ori: cleanVec(so.ypr) || '0 0 0', scale: cleanNum(so.scale, 2) || 1, exact: true };
      if (Number.isInteger(so.src) && so.src >= 0 && so.src < rows.length && !deleted.has(so.src)) {
        Object.assign(rows[so.src], row);
        moved++;
      } else added.push({ id: so.id, row });
    }
    const remap = [];
    const kept = [];
    rows.forEach((r, k) => { if (deleted.has(k)) remap.push(-1); else { remap.push(kept.length); kept.push(r); } });
    const ids = [];
    const newRows = [];
    for (const a of added) { ids.push(a.id); newRows.push(kept.length); kept.push(a.row); }
    p.objects = kept;
    if (added.length) res.lines.push(`${added.length} new object${added.length === 1 ? '' : 's'} in the Map editor`);
    if (moved) res.lines.push(`${moved} object${moved === 1 ? '' : 's'} moved, turned or resized`);
    if (deleted.size) res.lines.push(`${deleted.size} object${deleted.size === 1 ? '' : 's'} deleted`);

    let removals = 0;
    for (const r of data.removed || []) {
      const pos = cleanVec(r.pos);
      if (!pos) continue;
      const type = String(r.type || '').trim();
      p.removals.push({ type, pos, radius: cleanNum(r.radius, 2) || (type ? 0.5 : 20), what: !type && r.what === 'nature' ? 'nature' : '' });
      removals++;
    }
    if (removals) res.lines.push(`${removals} map removal${removals === 1 ? '' : 's'} (Map editor)`);

    let own = 0;
    let vanilla = 0;
    const skipped = [];
    for (const e of data.edits || []) {
      const cls = String(e.cls || '').trim();
      const key = String(e.key || '').trim();
      const value = String(e.value == null ? '' : e.value).trim();
      if (!cls || !key || !value) continue;
      const it = (p.items || []).find((x) => String(x.cls || '').toLowerCase() === cls.toLowerCase());
      if (it) {
        if (editOwnItem(it, mod, key, value)) own++; else skipped.push(`${cls} ${key}`);
        continue;
      }
      if (!/^[A-Za-z_][A-Za-z0-9_]*(\[\])?$/.test(key) || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(cls)) { skipped.push(`${cls} ${key}`); continue; }
      const section = ['CfgVehicles', 'CfgWeapons', 'CfgMagazines'].includes(e.section) ? e.section : 'CfgVehicles';
      const blank = (s) => { const t = String(s || '').trim(); return t === '-' ? '' : t; };
      let o = p.overrides.find((x) => String(x.cls || '').toLowerCase() === cls.toLowerCase() && (x.section || 'CfgVehicles') === section);
      if (!o) {
        o = Object.assign(opts.newOverride(), { cls, parent: blank(e.parent), section, addon: blank(e.addon) });
        p.overrides.push(o);
      }
      if (!String(o.parent || '').trim() && blank(e.parent)) o.parent = blank(e.parent);
      if (!String(o.addon || '').trim() && blank(e.addon)) o.addon = blank(e.addon);
      o.props = setLine(o.props, key, value);
      vanilla++;
    }
    if (own) res.lines.push(`${own} change${own === 1 ? '' : 's'} to your own items`);
    if (vanilla) res.lines.push(`${vanilla} change${vanilla === 1 ? '' : 's'} to vanilla items (Change vanilla)`);
    if (skipped.length) res.lines.push(`Skipped (not a config value the app can write): ${skipped.join(', ')}`);
    res.count = added.length + moved + deleted.size + removals + own + vanilla;
    res.ok = true;
    res.done = { session: data.session, seq: data.seq, ids, rows: newRows, remap: deleted.size ? remap : null };
    return res;
  }

  root.DZTestBuild = { buildC, builderC, BUILD_CATS, EDIT_CATS, COLOURS, SETTINGS, colourTex, mergeChanges, cleanVec, setLine };
})(typeof window !== 'undefined' ? window : globalThis);
