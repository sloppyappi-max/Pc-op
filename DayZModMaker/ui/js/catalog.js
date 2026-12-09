// Reference data for DayZ Mod Maker: vanilla base classes, loot tags, code snippets and starter templates.
(function (root) {
  'use strict';

  // [group, label, base class, config section, CfgPatches addon it comes from, kind, hiddenSelectionsTextures slots]
  const BASES = [
    ['Clothing: tops', 'T-shirt', 'TShirt_ColorBase', 'CfgVehicles', 'DZ_Characters_Tops', 'clothing', 3],
    ['Clothing: tops', 'Hoodie', 'Hoodie_ColorBase', 'CfgVehicles', 'DZ_Characters_Tops', 'clothing', 3],
    ['Clothing: tops', 'Bomber jacket', 'BomberJacket_ColorBase', 'CfgVehicles', 'DZ_Characters_Tops', 'clothing', 3],
    ['Clothing: tops', 'M65 jacket', 'M65Jacket_ColorBase', 'CfgVehicles', 'DZ_Characters_Tops', 'clothing', 3],
    ['Clothing: tops', 'Tactical shirt', 'TacticalShirt_ColorBase', 'CfgVehicles', 'DZ_Characters_Tops', 'clothing', 3],
    ['Clothing: pants', 'Jeans', 'Jeans_ColorBase', 'CfgVehicles', 'DZ_Characters_Pants', 'clothing', 3],
    ['Clothing: pants', 'Cargo pants', 'CargoPants_ColorBase', 'CfgVehicles', 'DZ_Characters_Pants', 'clothing', 3],
    ['Clothing: head', 'Baseball cap', 'BaseballCap_ColorBase', 'CfgVehicles', 'DZ_Characters_Headgear', 'clothing', 3],
    ['Clothing: head', 'Beanie', 'BeanieHat_ColorBase', 'CfgVehicles', 'DZ_Characters_Headgear', 'clothing', 3],
    ['Clothing: face', 'Balaclava (3 holes)', 'Balaclava3Holes_ColorBase', 'CfgVehicles', 'DZ_Characters_Masks', 'clothing', 3],
    ['Clothing: vest', 'Plate carrier', 'PlateCarrierVest', 'CfgVehicles', 'DZ_Characters_Vests', 'clothing', 3],
    ['Clothing: feet', 'Military boots', 'MilitaryBoots_ColorBase', 'CfgVehicles', 'DZ_Characters_Shoes', 'clothing', 3],
    ['Clothing: feet', 'Athletic shoes', 'AthleticShoes_ColorBase', 'CfgVehicles', 'DZ_Characters_Shoes', 'clothing', 3],
    ['Clothing: hands', 'Work gloves', 'WorkingGloves_ColorBase', 'CfgVehicles', 'DZ_Characters_Gloves', 'clothing', 3],
    ['Backpacks', 'Mountain backpack', 'MountainBag_ColorBase', 'CfgVehicles', 'DZ_Characters_Backpacks', 'backpack', 3],
    ['Backpacks', 'Assault backpack', 'AssaultBag_ColorBase', 'CfgVehicles', 'DZ_Characters_Backpacks', 'backpack', 3],
    ['Backpacks', 'Taloon backpack', 'TaloonBag_ColorBase', 'CfgVehicles', 'DZ_Characters_Backpacks', 'backpack', 3],
    ['Food & drink', 'Apple', 'Apple', 'CfgVehicles', 'DZ_Gear_Food', 'food', 1],
    ['Food & drink', 'Baked beans can', 'BakedBeansCan', 'CfgVehicles', 'DZ_Gear_Food', 'food', 1],
    ['Food & drink', 'Soda can', 'SodaCan_ColorBase', 'CfgVehicles', 'DZ_Gear_Drinks', 'drink', 1],
    ['Medical', 'Bandage', 'BandageDressing', 'CfgVehicles', 'DZ_Gear_Medical', 'medical', 1],
    ['Tools', 'Hammer', 'Hammer', 'CfgVehicles', 'DZ_Gear_Tools', 'tool', 1],
    ['Tools', 'Hatchet', 'Hatchet', 'CfgVehicles', 'DZ_Gear_Tools', 'tool', 1],
    ['Containers', 'Sea chest', 'SeaChest', 'CfgVehicles', 'DZ_Gear_Camping', 'container', 1],
    ['Containers', 'Wooden crate', 'WoodenCrate', 'CfgVehicles', 'DZ_Gear_Camping', 'container', 1],
    ['Containers', 'Barrel', 'Barrel_ColorBase', 'CfgVehicles', 'DZ_Gear_Camping', 'container', 1],
    ['Melee', 'Baseball bat', 'BaseballBat', 'CfgVehicles', 'DZ_Weapons_Melee', 'melee', 1],
    ['Firearms', 'M4-A1', 'M4A1', 'CfgWeapons', 'DZ_Weapons_Firearms', 'weapon', 1],
    ['Firearms', 'KA-M', 'AKM', 'CfgWeapons', 'DZ_Weapons_Firearms', 'weapon', 1],
    ['Firearms', 'Mosin 91/30', 'Mosin9130', 'CfgWeapons', 'DZ_Weapons_Firearms', 'weapon', 1],
    ['Firearms', 'SKS', 'SKS', 'CfgWeapons', 'DZ_Weapons_Firearms', 'weapon', 1],
    ['Firearms', 'FX-45 pistol', 'FNX45', 'CfgWeapons', 'DZ_Weapons_Firearms', 'weapon', 1],
    ['Magazines', 'STANAG 30 rnd', 'Mag_STANAG_30Rnd', 'CfgMagazines', 'DZ_Weapons_Magazines', 'magazine', 1],
  ].map(([group, label, base, section, addon, kind, tex]) => ({ group, label, base, section, addon, kind, tex }));

  const KIND_CATEGORY = {
    clothing: 'clothes', backpack: 'clothes', food: 'food', drink: 'food', medical: 'tools',
    tool: 'tools', container: 'containers', melee: 'weapons', weapon: 'weapons', magazine: 'weapons', other: 'tools',
  };

  const SECTIONS = ['CfgVehicles', 'CfgWeapons', 'CfgMagazines', 'CfgAmmo', 'CfgNonAIVehicles'];
  const KINDS = ['clothing', 'backpack', 'food', 'drink', 'medical', 'tool', 'container', 'melee', 'weapon', 'magazine', 'other'];
  const CATEGORIES = ['clothes', 'containers', 'explosives', 'food', 'tools', 'weapons', 'books', 'lootdispatch'];
  const USAGES = ['Military', 'Police', 'Medic', 'Firefighter', 'Industrial', 'Farm', 'Coast', 'Town', 'Village',
    'Hunting', 'Office', 'School', 'Prison', 'Lunapark', 'SeasonalEvent', 'ContaminatedArea', 'Historical'];
  const VALUES = ['Tier1', 'Tier2', 'Tier3', 'Tier4', 'Unique'];

  // Code snippets for the Custom code editors. {MOD} is replaced with the mod's class prefix.
  const SNIPPETS = {
    game: [
      ['Settings class (constants)', `// 3_Game loads first: put constants, enums and settings here.
class {MOD}_Settings
{
	static const float LOOT_MULTIPLIER = 1.0;
	static const string SERVER_NAME = "My Server";
}
`],
      ['Modded class template', `modded class ClassNameHere
{
	// override a method here, and call super to keep vanilla behaviour
}
`],
    ],
    world: [
      ['Run code when an item enters a player inventory', `modded class ItemBase
{
	override void OnInventoryEnter(Man player)
	{
		super.OnInventoryEnter(player);
		// runs when this item is picked up or moved into a player's inventory
	}
}
`],
      ['Script class for one of your new items', `// The class name must match the item's class name on the "New items" page.
class {MOD}_MyItem extends ItemBase
{
	override void OnInventoryEnter(Man player)
	{
		super.OnInventoryEnter(player);
		PlayerBase pb = PlayerBase.Cast(player);
		if (pb && GetGame().IsServer())
		{
			// example: heal the player a little when they pick it up
			pb.AddHealth("", "Health", 10);
		}
	}
}
`],
      ['Heal player fully when they spawn', `modded class PlayerBase
{
	override void OnConnect()
	{
		super.OnConnect();
		if (GetGame().IsServer())
		{
			SetHealth("", "Health", GetMaxHealth("", "Health"));
			SetHealth("", "Blood", GetMaxHealth("", "Blood"));
		}
	}
}
`],
      ['Modded PlayerBase template', `modded class PlayerBase
{
	override void EEKilled(Object killer)
	{
		super.EEKilled(killer);
		// runs when a player dies
	}
}
`],
    ],
    mission: [
      ['Run code when the server starts', `modded class MissionServer
{
	override void OnInit()
	{
		super.OnInit();
		Print("[{MOD}] Server started");
	}
}
`],
      ['Run code when a player connects', `modded class MissionServer
{
	override void InvokeOnConnect(PlayerBase player, PlayerIdentity identity)
	{
		super.InvokeOnConnect(player, identity);
		if (identity)
			Print("[{MOD}] " + identity.GetName() + " connected");
	}
}
`],
      ['Send a chat message to a player', `// Call this from server code, for example inside InvokeOnConnect
void {MOD}_Tell(PlayerBase player, string text)
{
	if (player)
		GetGame().ChatMP(player, text, "colorAction");
}
`],
      ['Client: run code when a player loads in', `modded class MissionGameplay
{
	override void OnInit()
	{
		super.OnInit();
		// client side: UI, keybinds, local effects
	}
}
`],
    ],
  };

  const LOADOUT_PRESETS = {
    'Fresh spawn': ['TShirt_Grey', 'Jeans_Blue', 'AthleticShoes_Black', 'BandageDressing', 'Apple', 'Chemlight_White'],
    'Geared survivor': ['Hoodie_Green', 'CargoPants_Green', 'MilitaryBoots_Black', 'MountainBag_Green',
      'BandageDressing', 'BandageDressing', 'WaterBottle', 'BakedBeansCan', 'KitchenKnife', 'Matchbox'],
    'Military (PvP)': ['TacticalShirt_Olive', 'CargoPants_Green', 'MilitaryBoots_Black', 'PlateCarrierVest',
      'AssaultBag_Green', 'BandageDressing', 'BandageDressing', 'Mag_STANAG_30Rnd', 'Mag_STANAG_30Rnd'],
  };
  const LOADOUT_HANDS = { 'Fresh spawn': '', 'Geared survivor': '', 'Military (PvP)': 'M4A1: Mag_STANAG_30Rnd, M4_OEBttstck, M4_PlasticHndgrd' };

  function spawnDefaults(kind) {
    return {
      enabled: true, nominal: 10, min: 5, lifetime: 14400, restock: 0, quantmin: -1, quantmax: -1, cost: 100,
      category: KIND_CATEGORY[kind] || (CATEGORIES.includes(kind) ? kind : 'tools'),
      usage: ['Town'], value: ['Tier1', 'Tier2'],
    };
  }

  function blankProject() {
    return {
      v: 1,
      meta: { name: 'MyFirstMod', author: '', version: '1.0', description: '', extraAddons: '', addonsOverride: '' },
      items: [],
      overrides: [],
      recipes: [],
      loadout: { enabled: false, clear: false, items: [], hands: '' },
      features: {
        noStamina: false, noVitals: false, killfeed: false, weather: 'dynamic',
        welcome: { enabled: false, title: 'Welcome', text: 'Hi {name}, welcome to the server. Good luck out there.', seconds: 12 },
        broadcast: { enabled: false, minutes: 20, title: 'Server', messages: [] },
      },
      objects: [],
      scripts: { game: '', world: '', mission: '' },
      assets: [],
    };
  }

  function makeItem(baseEntry, cls) {
    const b = baseEntry || BASES[0];
    return {
      cls, base: b.base, section: b.section, addon: b.addon, kind: b.kind, custom: false,
      displayName: '', description: '', weight: '', sizeW: '', sizeH: '', cargoW: '', cargoH: '',
      health: '', quantMax: '', stackable: false, heat: '', textures: Array(b.tex).fill(''),
      nutrition: { energy: '', water: '', fullness: '', toxicity: '' }, extra: '',
      spawn: spawnDefaults(b.kind),
    };
  }
  const baseOf = (name) => BASES.find((b) => b.base === name);

  const TEMPLATES = {
    'Blank mod': () => blankProject(),
    'Clothing pack (retextures)': () => {
      const p = blankProject();
      p.meta.name = 'MyClothingPack';
      p.meta.description = 'Custom coloured clothing.';
      const a = makeItem(baseOf('Hoodie_ColorBase'), 'MyClothingPack_Hoodie_Camo');
      a.displayName = 'Camo Hoodie'; a.description = 'A hoodie in a custom woodland camo.';
      a.textures = ['data/hoodie_camo_co.paa', 'data/hoodie_camo_co.paa', 'data/hoodie_camo_co.paa'];
      a.heat = '0.6'; a.spawn.usage = ['Town', 'Village']; a.spawn.value = ['Tier1', 'Tier2'];
      const b = makeItem(baseOf('MountainBag_ColorBase'), 'MyClothingPack_Backpack_Camo');
      b.displayName = 'Camo Mountain Backpack'; b.description = 'Big pack, custom camo.';
      b.textures = ['data/backpack_camo_co.paa', 'data/backpack_camo_co.paa', 'data/backpack_camo_co.paa'];
      b.cargoW = '10'; b.cargoH = '10'; b.spawn.usage = ['Hunting', 'Military']; b.spawn.value = ['Tier2', 'Tier3'];
      p.items.push(a, b);
      return p;
    },
    'PvP server essentials': () => {
      const p = blankProject();
      p.meta.name = 'MyServerTweaks';
      p.meta.description = 'No stamina, kill feed, welcome message, clear weather and a starter kit.';
      Object.assign(p.features, { noStamina: true, killfeed: true, weather: 'clear' });
      p.features.welcome.enabled = true;
      p.features.broadcast = { enabled: true, minutes: 20, title: 'Server', messages: ['Join our Discord for events and rules.', 'Restarts every 4 hours.'] };
      p.loadout = { enabled: true, clear: true, items: LOADOUT_PRESETS['Military (PvP)'].slice(), hands: LOADOUT_HANDS['Military (PvP)'] };
      return p;
    },
    'Survival food & crafting': () => {
      const p = blankProject();
      p.meta.name = 'MySurvivalPack';
      const f = makeItem(baseOf('BakedBeansCan'), 'MySurvivalPack_Stew');
      f.displayName = 'Hunter\'s Stew'; f.description = 'Thick canned stew. Very filling.';
      f.nutrition = { energy: '600', water: '100', fullness: '3', toxicity: '0' };
      f.spawn.usage = ['Town', 'Village', 'Hunting'];
      p.items.push(f);
      p.recipes.push({
        name: 'Craft torch from rag and stick', instant: false, seconds: 4, result: 'Torch', count: 1,
        ing: [{ items: 'Rag', use: 'amount', amount: 1 }, { items: 'WoodenStick, LongWoodenStick', use: 'destroy', amount: 1 }],
      });
      return p;
    },
    'Loot & stack rebalance': () => {
      const p = blankProject();
      p.meta.name = 'MyRebalance';
      const tools = Object.assign(spawnDefaults('tools'), { nominal: 40, min: 25, usage: ['Industrial', 'Town', 'Village'], value: [] });
      p.overrides.push({ cls: 'Hatchet', parent: '', section: 'CfgVehicles', addon: '', props: '', spawn: tools });
      const rare = Object.assign(spawnDefaults('weapons'), { nominal: 3, min: 1, lifetime: 28800, usage: ['Military'], value: ['Tier4'] });
      p.overrides.push({ cls: 'AKM', parent: '', section: 'CfgWeapons', addon: '', props: '', spawn: rare });
      return p;
    },
    'Base / map edit': () => {
      const p = blankProject();
      p.meta.name = 'MyMapEdits';
      p.objects.push(
        { type: 'Land_Mil_Tent_Big1_1', pos: '6560.0 6.0 2440.0', ori: '0 0 0' },
        { type: 'Land_Container_1Bo', pos: '6575.0 6.0 2440.0', ori: '90 0 0' },
      );
      return p;
    },
  };

  root.DZCatalog = {
    BASES, KIND_CATEGORY, SECTIONS, KINDS, CATEGORIES, USAGES, VALUES, SNIPPETS,
    LOADOUT_PRESETS, LOADOUT_HANDS, TEMPLATES, blankProject, makeItem, spawnDefaults, baseOf,
  };
})(typeof window !== 'undefined' ? window : globalThis);
