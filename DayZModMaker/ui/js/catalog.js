// Reference data for DayZ Mod Maker: vanilla base classes, loot tags, code snippets and starter templates.
(function (root) {
  'use strict';

  // [group, label, base class, config section, CfgPatches addon it comes from, kind, hiddenSelectionsTextures slots]
  // Addon names: the vanilla CfgPatches class that defines the base. Where the exact name isn't certain,
  // DZ_Data is used: it always exists and loads before mods.
  const BASES = [
    ['Clothing: tops', 'T-shirt', 'TShirt_ColorBase', 'CfgVehicles', 'DZ_Characters_Tops', 'clothing', 3],
    ['Clothing: tops', 'Hoodie', 'Hoodie_ColorBase', 'CfgVehicles', 'DZ_Characters_Tops', 'clothing', 3],
    ['Clothing: tops', 'Bomber jacket', 'BomberJacket_ColorBase', 'CfgVehicles', 'DZ_Characters_Tops', 'clothing', 3],
    ['Clothing: tops', 'M65 jacket', 'M65Jacket_ColorBase', 'CfgVehicles', 'DZ_Characters_Tops', 'clothing', 3],
    ['Clothing: tops', 'Tactical shirt', 'TacticalShirt_ColorBase', 'CfgVehicles', 'DZ_Characters_Tops', 'clothing', 3],
    ['Clothing: tops', 'Raincoat', 'Raincoat_ColorBase', 'CfgVehicles', 'DZ_Characters_Tops', 'clothing', 3],
    ['Clothing: tops', 'Track suit jacket', 'TrackSuitJacket_ColorBase', 'CfgVehicles', 'DZ_Characters_Tops', 'clothing', 3],
    ['Clothing: tops', 'Riders jacket', 'RidersJacket_ColorBase', 'CfgVehicles', 'DZ_Characters_Tops', 'clothing', 3],
    ['Clothing: tops', 'Wool coat', 'WoolCoat_ColorBase', 'CfgVehicles', 'DZ_Characters_Tops', 'clothing', 3],
    ['Clothing: tops', 'Paramedic jacket', 'ParamedicJacket_ColorBase', 'CfgVehicles', 'DZ_Characters_Tops', 'clothing', 3],
    ['Clothing: pants', 'Jeans', 'Jeans_ColorBase', 'CfgVehicles', 'DZ_Characters_Pants', 'clothing', 3],
    ['Clothing: pants', 'Cargo pants', 'CargoPants_ColorBase', 'CfgVehicles', 'DZ_Characters_Pants', 'clothing', 3],
    ['Clothing: pants', 'Track suit pants', 'TrackSuitPants_ColorBase', 'CfgVehicles', 'DZ_Characters_Pants', 'clothing', 3],
    ['Clothing: pants', 'Slacks', 'SlacksPants_ColorBase', 'CfgVehicles', 'DZ_Characters_Pants', 'clothing', 3],
    ['Clothing: pants', 'Jean shorts', 'ShortJeans_ColorBase', 'CfgVehicles', 'DZ_Characters_Pants', 'clothing', 3],
    ['Clothing: head', 'Baseball cap', 'BaseballCap_ColorBase', 'CfgVehicles', 'DZ_Characters_Headgear', 'clothing', 3],
    ['Clothing: head', 'Beanie', 'BeanieHat_ColorBase', 'CfgVehicles', 'DZ_Characters_Headgear', 'clothing', 3],
    ['Clothing: head', 'Ushanka', 'Ushanka_ColorBase', 'CfgVehicles', 'DZ_Characters_Headgear', 'clothing', 3],
    ['Clothing: head', 'Boonie hat', 'BoonieHat_ColorBase', 'CfgVehicles', 'DZ_Characters_Headgear', 'clothing', 3],
    ['Clothing: head', 'Motorbike helmet', 'MotoHelmet_ColorBase', 'CfgVehicles', 'DZ_Characters_Headgear', 'clothing', 3],
    ['Clothing: head', 'Ballistic helmet', 'BallisticHelmet_ColorBase', 'CfgVehicles', 'DZ_Characters_Headgear', 'clothing', 3],
    ['Clothing: face', 'Balaclava (3 holes)', 'Balaclava3Holes_ColorBase', 'CfgVehicles', 'DZ_Characters_Masks', 'clothing', 3],
    ['Clothing: vest', 'Plate carrier', 'PlateCarrierVest', 'CfgVehicles', 'DZ_Characters_Vests', 'clothing', 3],
    ['Clothing: vest', 'Press vest', 'PressVest_ColorBase', 'CfgVehicles', 'DZ_Characters_Vests', 'clothing', 3],
    ['Clothing: feet', 'Military boots', 'MilitaryBoots_ColorBase', 'CfgVehicles', 'DZ_Characters_Shoes', 'clothing', 3],
    ['Clothing: feet', 'Athletic shoes', 'AthleticShoes_ColorBase', 'CfgVehicles', 'DZ_Characters_Shoes', 'clothing', 3],
    ['Clothing: feet', 'Hiking boots (low)', 'HikingBootsLow_ColorBase', 'CfgVehicles', 'DZ_Characters_Shoes', 'clothing', 3],
    ['Clothing: feet', 'Sneakers', 'Sneakers_ColorBase', 'CfgVehicles', 'DZ_Characters_Shoes', 'clothing', 3],
    ['Clothing: hands', 'Work gloves', 'WorkingGloves_ColorBase', 'CfgVehicles', 'DZ_Characters_Gloves', 'clothing', 3],
    ['Clothing: hands', 'Tactical gloves', 'TacticalGloves_ColorBase', 'CfgVehicles', 'DZ_Characters_Gloves', 'clothing', 3],
    ['Backpacks', 'Mountain backpack', 'MountainBag_ColorBase', 'CfgVehicles', 'DZ_Characters_Backpacks', 'backpack', 3],
    ['Backpacks', 'Assault backpack', 'AssaultBag_ColorBase', 'CfgVehicles', 'DZ_Characters_Backpacks', 'backpack', 3],
    ['Backpacks', 'Taloon backpack', 'TaloonBag_ColorBase', 'CfgVehicles', 'DZ_Characters_Backpacks', 'backpack', 3],
    ['Backpacks', 'Child backpack', 'ChildBag_ColorBase', 'CfgVehicles', 'DZ_Characters_Backpacks', 'backpack', 3],
    ['Backpacks', 'Dry bag', 'DryBag_ColorBase', 'CfgVehicles', 'DZ_Characters_Backpacks', 'backpack', 3],
    ['Food', 'Apple', 'Apple', 'CfgVehicles', 'DZ_Gear_Food', 'food', 1],
    ['Food', 'Banana', 'Banana', 'CfgVehicles', 'DZ_Gear_Food', 'food', 1],
    ['Food', 'Orange', 'Orange', 'CfgVehicles', 'DZ_Gear_Food', 'food', 1],
    ['Food', 'Baked beans can', 'BakedBeansCan', 'CfgVehicles', 'DZ_Gear_Food', 'food', 1],
    ['Food', 'Peaches can', 'PeachesCan', 'CfgVehicles', 'DZ_Gear_Food', 'food', 1],
    ['Food', 'Sardines can', 'SardinesCan', 'CfgVehicles', 'DZ_Gear_Food', 'food', 1],
    ['Food', 'Tuna can', 'TunaCan', 'CfgVehicles', 'DZ_Gear_Food', 'food', 1],
    ['Drinks', 'Soda can', 'SodaCan_ColorBase', 'CfgVehicles', 'DZ_Gear_Drinks', 'drink', 1],
    ['Drinks', 'Water bottle', 'WaterBottle', 'CfgVehicles', 'DZ_Gear_Drinks', 'drink', 1],
    ['Drinks', 'Canteen', 'Canteen', 'CfgVehicles', 'DZ_Gear_Drinks', 'drink', 1],
    ['Medical', 'Bandage', 'BandageDressing', 'CfgVehicles', 'DZ_Gear_Medical', 'medical', 1],
    ['Medical', 'Morphine', 'Morphine', 'CfgVehicles', 'DZ_Gear_Medical', 'medical', 1],
    ['Medical', 'Epinephrine', 'Epinephrine', 'CfgVehicles', 'DZ_Gear_Medical', 'medical', 1],
    ['Medical', 'Painkillers', 'PainkillerTablets', 'CfgVehicles', 'DZ_Gear_Medical', 'medical', 1],
    ['Medical', 'Vitamins', 'VitaminBottle', 'CfgVehicles', 'DZ_Gear_Medical', 'medical', 1],
    ['Medical', 'First aid kit', 'FirstAidKit', 'CfgVehicles', 'DZ_Gear_Medical', 'container', 1],
    ['Tools', 'Hammer', 'Hammer', 'CfgVehicles', 'DZ_Gear_Tools', 'tool', 1],
    ['Tools', 'Hatchet', 'Hatchet', 'CfgVehicles', 'DZ_Gear_Tools', 'tool', 1],
    ['Tools', 'Shovel', 'Shovel', 'CfgVehicles', 'DZ_Gear_Tools', 'tool', 1],
    ['Tools', 'Pickaxe', 'Pickaxe', 'CfgVehicles', 'DZ_Gear_Tools', 'tool', 1],
    ['Tools', 'Crowbar', 'Crowbar', 'CfgVehicles', 'DZ_Gear_Tools', 'tool', 1],
    ['Tools', 'Pliers', 'Pliers', 'CfgVehicles', 'DZ_Gear_Tools', 'tool', 1],
    ['Tools', 'Screwdriver', 'Screwdriver', 'CfgVehicles', 'DZ_Gear_Tools', 'tool', 1],
    ['Tools', 'Wrench', 'Wrench', 'CfgVehicles', 'DZ_Gear_Tools', 'tool', 1],
    ['Tools', 'Lockpick', 'Lockpick', 'CfgVehicles', 'DZ_Gear_Tools', 'tool', 1],
    ['Tools', 'Flashlight', 'Flashlight', 'CfgVehicles', 'DZ_Data', 'tool', 1],
    ['Containers', 'Sea chest', 'SeaChest', 'CfgVehicles', 'DZ_Data', 'container', 1],
    ['Containers', 'Wooden crate', 'WoodenCrate', 'CfgVehicles', 'DZ_Data', 'container', 1],
    ['Containers', 'Barrel', 'Barrel_ColorBase', 'CfgVehicles', 'DZ_Data', 'container', 1],
    ['Containers', 'Ammo box', 'AmmoBox', 'CfgVehicles', 'DZ_Data', 'container', 1],
    ['Containers', 'Protector case', 'SmallProtectorCase', 'CfgVehicles', 'DZ_Data', 'container', 1],
    ['Melee', 'Baseball bat', 'BaseballBat', 'CfgVehicles', 'DZ_Data', 'melee', 1],
    ['Melee', 'Machete', 'Machete', 'CfgVehicles', 'DZ_Data', 'melee', 1],
    ['Melee', 'Combat knife', 'CombatKnife', 'CfgVehicles', 'DZ_Data', 'melee', 1],
    ['Melee', 'Fire axe', 'FireAxe', 'CfgVehicles', 'DZ_Data', 'melee', 1],
    ['Firearms', 'M4-A1', 'M4A1', 'CfgWeapons', 'DZ_Data', 'weapon', 1],
    ['Firearms', 'KA-M (AKM)', 'AKM', 'CfgWeapons', 'DZ_Data', 'weapon', 1],
    ['Firearms', 'KA-74', 'AK74', 'CfgWeapons', 'DZ_Data', 'weapon', 1],
    ['Firearms', 'VSD (SVD)', 'SVD', 'CfgWeapons', 'DZ_Data', 'weapon', 1],
    ['Firearms', 'Mosin 91/30', 'Mosin9130', 'CfgWeapons', 'DZ_Data', 'weapon', 1],
    ['Firearms', 'SKS', 'SKS', 'CfgWeapons', 'DZ_Data', 'weapon', 1],
    ['Firearms', 'M70 Tundra', 'Winchester70', 'CfgWeapons', 'DZ_Data', 'weapon', 1],
    ['Firearms', 'CR-527', 'CZ527', 'CfgWeapons', 'DZ_Data', 'weapon', 1],
    ['Firearms', 'SG5-K (MP5K)', 'MP5K', 'CfgWeapons', 'DZ_Data', 'weapon', 1],
    ['Firearms', 'USG-45 (UMP)', 'UMP45', 'CfgWeapons', 'DZ_Data', 'weapon', 1],
    ['Firearms', 'BK-133 shotgun', 'Mp133Shotgun', 'CfgWeapons', 'DZ_Data', 'weapon', 1],
    ['Firearms', 'FX-45 pistol', 'FNX45', 'CfgWeapons', 'DZ_Data', 'weapon', 1],
    ['Firearms', 'Mlock-91 pistol', 'Glock19', 'CfgWeapons', 'DZ_Data', 'weapon', 1],
    ['Firearms', 'Deagle', 'Deagle', 'CfgWeapons', 'DZ_Data', 'weapon', 1],
    ['Magazines', 'STANAG 30 rnd', 'Mag_STANAG_30Rnd', 'CfgMagazines', 'DZ_Data', 'magazine', 1],
    ['Magazines', 'AKM 30 rnd', 'Mag_AKM_30Rnd', 'CfgMagazines', 'DZ_Data', 'magazine', 1],
  ].map(([group, label, base, section, addon, kind, tex]) => ({ group, label, base, section, addon, kind, tex }));

  // Common vanilla class names, for autocomplete. Loading your server's types.xml (Loot editor) adds every lootable item.
  const CLASS_NAMES = `
TShirt_Black TShirt_White TShirt_Grey TShirt_Red TShirt_Green TShirt_Blue TShirt_Beige TShirt_OrangeWhiteStripes TShirt_RedBlackStripes
Hoodie_Black Hoodie_Blue Hoodie_Brown Hoodie_Green Hoodie_Grey Hoodie_Red Jeans_Black Jeans_Blue Jeans_BlueDark Jeans_Brown Jeans_Green Jeans_Grey
CargoPants_Beige CargoPants_Black CargoPants_Blue CargoPants_Green CargoPants_Grey TacticalShirt_Black TacticalShirt_Grey TacticalShirt_Olive TacticalShirt_Tan
M65Jacket_Black M65Jacket_Khaki M65Jacket_Olive M65Jacket_Tan BomberJacket_Black BomberJacket_Brown BomberJacket_Olive BomberJacket_Grey
MilitaryBoots_Beige MilitaryBoots_Black MilitaryBoots_Bluerock MilitaryBoots_Brown MilitaryBoots_Redpunk AthleticShoes_Black AthleticShoes_Blue AthleticShoes_Brown AthleticShoes_Green AthleticShoes_Grey
BaseballCap_Beige BaseballCap_Black BaseballCap_Blue BaseballCap_Camo BaseballCap_Olive BaseballCap_Red BeanieHat_Beige BeanieHat_Black BeanieHat_Blue BeanieHat_Brown BeanieHat_Green BeanieHat_Grey BeanieHat_Red
WorkingGloves_Beige WorkingGloves_Black WorkingGloves_Brown WorkingGloves_Yellow TacticalGloves_Black TacticalGloves_Green Balaclava3Holes_Beige Balaclava3Holes_Black Balaclava3Holes_Blue Balaclava3Holes_Green
PlateCarrierVest PressVest_Blue PressVest_LightBlue BallisticHelmet_Black BallisticHelmet_Green BallisticHelmet_UN
MountainBag_Blue MountainBag_Green MountainBag_Orange MountainBag_Red AssaultBag_Black AssaultBag_Green AssaultBag_Ttsko TaloonBag_Blue TaloonBag_Green TaloonBag_Orange TaloonBag_Violet ChildBag_Blue ChildBag_Green ChildBag_Red
Apple Banana Orange Pear Plum Kiwi BakedBeansCan PeachesCan SardinesCan TunaCan SpaghettiCan TacticalBaconCan Rice PowderedMilk
SodaCan_Cola SodaCan_Pipsi SodaCan_Spite SodaCan_Kvass WaterBottle Canteen
BandageDressing Rag Morphine Epinephrine SalineBagIV BloodBagEmpty BloodTestKit PainkillerTablets CharcoalTablets TetracyclineAntibiotics VitaminBottle
DisinfectantSpray DisinfectantAlcohol IodineTincture FirstAidKit Splint
Hammer Hatchet Shovel Pickaxe Crowbar Pliers Screwdriver Wrench SledgeHammer Lockpick Hacksaw HandSaw WoodAxe FireAxe Machete KitchenKnife CombatKnife HuntingKnife Sickle
Matchbox Flashlight Heatpack Chemlight_White Chemlight_Red Chemlight_Green Chemlight_Blue Chemlight_Yellow Compass Binoculars Rope DuctTape SewingKit LeatherSewingKit
WeaponCleaningKit EpoxyPutty CanOpener NailBox MetalWire WoodenStick LongWoodenStick Stone Torch Paper BurlapSack Battery9V
FenceKit WatchtowerKit ShelterKit CodeLock CombinationLock CombinationLock4 MediumTent LargeTent CarTent WoodenLog WoodenPlank
SeaChest WoodenCrate Barrel_Blue Barrel_Green Barrel_Red Barrel_Yellow AmmoBox SmallProtectorCase
OffroadHatchback CivilianSedan Hatchback_02 Sedan_02 Offroad_02 Truck_01_Covered HatchbackWheel HatchbackDoors_Driver HatchbackDoors_CoDriver HatchbackHood HatchbackTrunk CivSedanWheel CivSedanDoors_Driver CivSedanDoors_CoDriver CivSedanDoors_BackLeft CivSedanDoors_BackRight CivSedanHood CivSedanTrunk Hatchback_02_Wheel Hatchback_02_Door_1_1 Hatchback_02_Door_1_2 Hatchback_02_Door_2_1 Hatchback_02_Door_2_2 Hatchback_02_Hood Hatchback_02_Trunk Sedan_02_Wheel Sedan_02_Door_1_1 Sedan_02_Door_1_2 Sedan_02_Door_2_1 Sedan_02_Door_2_2 Sedan_02_Hood Sedan_02_Trunk Offroad_02_Wheel Offroad_02_Door_1_1 Offroad_02_Door_1_2 Offroad_02_Door_2_1 Offroad_02_Door_2_2 Offroad_02_Hood Offroad_02_Trunk GlowPlug Truck_01_Wheel Truck_01_WheelDouble Truck_01_Door_1_1 Truck_01_Door_2_1 Truck_01_Hood
AmmoBox_556x45_20Rnd NVGoggles BDUJacket BDUPants BloodBagIV BarbedWire EngineOil LugWrench M18SmokeGrenade_Red
M4A1 AKM AK74 AKS74U AK101 SVD SKS Mosin9130 Winchester70 CZ527 CZ550 MP5K UMP45 CZ61 FNX45 Glock19 MakarovIJ70 Magnum Deagle Mp133Shotgun Saiga Izh18 Izh43Shotgun Repeater Ruger1022 B95 Scout VSS FAL M16A2 M79
Mag_STANAG_30Rnd Mag_STANAG_60Rnd Mag_AKM_30Rnd Mag_AKM_Drum75Rnd Mag_AK74_30Rnd Mag_SVD_10Rnd Mag_FNX45_15Rnd Mag_Glock_15Rnd Mag_MP5_30Rnd Mag_UMP_25Rnd Mag_CZ527_5rnd
Ammo_556x45 Ammo_762x39 Ammo_762x54 Ammo_545x39 Ammo_9x19 Ammo_45ACP Ammo_308Win Ammo_12gaPellets Ammo_12gaSlug Ammo_22 Ammo_357
M4_OEBttstck M4_PlasticHndgrd M4_MPBttstck M4_RISHndgrd M4_CarryHandleOptic ACOGOptic M68Optic PSO1Optic KashtanOptic ReflexOptic HuntingOptic
PistolSuppressor M4_Suppressor AK_Suppressor AK_WoodBttstck AK_WoodHndgrd AK_PlasticBttstck AK_RailHndgrd UniversalLight TLRLight
RGD5Grenade M67Grenade FlashGrenade LandMineTrap CarBattery TruckBattery SparkPlug CarRadiator HeadlightH7 TireRepairKit CanisterGasoline
`.trim().split(/\s+/);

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
      usage: ['Town'], value: ['Tier1', 'Tier2'], attach: [], cargo: [],
    };
  }

  // [id, name, world size in metres, mission folder on the server]. Other maps: pick "Another map" and type them.
  const MAPS = [
    ['chernarusplus', 'Chernarus', 15360, 'dayzOffline.chernarusplus'],
    ['enoch', 'Livonia', 12800, 'dayzOffline.enoch'],
    ['sakhal', 'Sakhal', 15360, 'dayzOffline.sakhal'],
    ['custom', 'Another map', 15360, ''],
  ].map(([id, name, size, mission]) => ({ id, name, size, mission }));

  function blankProject() {
    return {
      v: 1,
      meta: { name: 'MyFirstMod', author: '', version: '1.0', description: '', extraAddons: '', addonsOverride: '' },
      items: [],
      overrides: [],
      recipes: [],
      loadout: { enabled: false, clear: false, items: [], hands: '', points: [], fullStats: false },
      features: {
        noStamina: false, noVitals: false, killfeed: false, weather: 'dynamic',
        joinLeave: false, baseNoDamage: false, tentsNoDamage: false,
        time: { mode: 'normal', hour: 12 },
        restart: { enabled: false, hours: 4, warnings: '30, 15, 5, 1' },
        zones: { enabled: false, god: true, message: true, clearAI: false, list: [] },
        welcome: { enabled: false, title: 'Welcome', text: 'Hi {name}, welcome to the server. Good luck out there.', seconds: 12 },
        broadcast: { enabled: false, minutes: 20, title: 'Server', messages: [] },
        airdrop: { enabled: false, minutes: 60, points: [], container: 'SeaChest', items: [], count: 8, smoke: true, lifetime: 45, message: 'A supply crate landed at' },
      },
      vehicles: [],
      admin: { enabled: false, ids: [], commands: {} },
      events: {},
      globals: {},
      testMenu: { enabled: true, ids: '', imported: { session: '', seq: 0 } },
      objects: [],
      removals: [],
      world: { map: 'chernarusplus', mission: 'dayzOffline.chernarusplus', size: 15360 },
      modded: { enabled: false, mods: [], port: 2302, cpu: '', autoRestart: true, scheduled: false },
      scripts: { game: '', world: '', mission: '' },
      assets: [],
      loot: {},
      server: {},
    };
  }

  function makeItem(baseEntry, cls) {
    const b = baseEntry || BASES[0];
    return {
      cls, base: b.base, section: b.section, addon: b.addon, kind: b.kind, custom: false,
      displayName: '', description: '', weight: '', sizeW: '', sizeH: '', cargoW: '', cargoH: '',
      health: '', quantMax: '', stackable: false, heat: '', textures: Array(b.tex).fill(''),
      nutrition: { energy: '', water: '', fullness: '', toxicity: '' }, extra: '',
      effects: { health: '', blood: '', shock: '', cure: false, bleeding: false },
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
    'Safe zone hub server': () => {
      const p = blankProject();
      p.meta.name = 'MyHubServer';
      p.meta.description = 'A safe trading hub, spawn points, kill feed, join/leave messages and restart warnings.';
      Object.assign(p.features, { killfeed: true, joinLeave: true });
      p.features.welcome.enabled = true;
      p.features.welcome.text = 'Hi {name}! The safe zone at Green Mountain is marked on our Discord map.';
      p.features.restart.enabled = true;
      p.features.zones = { enabled: true, god: true, message: true, clearAI: true,
        list: [{ name: 'Green Mountain', pos: '3700 5985', radius: 150 }] };
      p.loadout = { enabled: true, clear: false, items: ['BandageDressing', 'Apple', 'Chemlight_White'], hands: '',
        points: ['6550 2500', '10300 2300', '12800 9600'], fullStats: true };
      return p;
    },
    'Hardcore survival server': () => {
      const p = blankProject();
      p.meta.name = 'MyHardcore';
      p.meta.description = 'First person only, dark nights, rarer military loot and unbreakable bases.';
      p.features.baseNoDamage = true;
      p.features.restart.enabled = true;
      p.server = { disable3rdPerson: true, disableCrosshair: true, lightingConfig: 1, serverTimeAcceleration: 4, serverNightTimeAcceleration: 1 };
      const rare = (cls, section) => ({ cls, parent: '', section, addon: '', props: '',
        spawn: Object.assign(spawnDefaults('weapons'), { nominal: 2, min: 1, lifetime: 28800, usage: ['Military'], value: ['Tier4'] }) });
      p.overrides.push(rare('M4A1', 'CfgWeapons'), rare('SVD', 'CfgWeapons'), rare('AKM', 'CfgWeapons'));
      return p;
    },
    'Medical & food effects pack': () => {
      const p = blankProject();
      p.meta.name = 'MyMedPack';
      const tea = makeItem(baseOf('SodaCan_ColorBase'), 'MyMedPack_HerbalTea');
      tea.displayName = 'Herbal Tea'; tea.description = 'Settles the stomach. Cures sickness.';
      tea.effects = { health: '10', blood: '', shock: '', cure: true, bleeding: false };
      tea.spawn.usage = ['Medic', 'Town'];
      const ration = makeItem(baseOf('TunaCan'), 'MyMedPack_FieldRation');
      ration.displayName = 'Field Ration'; ration.description = 'Military ration. Restores health and blood.';
      ration.nutrition = { energy: '800', water: '50', fullness: '2', toxicity: '0' };
      ration.effects = { health: '25', blood: '500', shock: '', cure: false, bleeding: false };
      ration.spawn.usage = ['Military']; ration.spawn.value = ['Tier2', 'Tier3', 'Tier4'];
      const kit = makeItem(baseOf('FirstAidKit'), 'MyMedPack_TraumaKit');
      kit.displayName = 'Trauma Kit'; kit.description = 'Comes stocked with bandages and morphine.';
      kit.spawn.usage = ['Medic', 'Military']; kit.spawn.attach = []; kit.spawn.cargo = ['BandageDressing', 'BandageDressing', 'Morphine, 50'];
      p.items.push(tea, ration, kit);
      return p;
    },
    'Base / map edit': () => {
      const p = blankProject();
      p.meta.name = 'MyMapEdits';
      p.meta.description = 'Clears a spot by the coast and builds a small camp on it.';
      p.removals.push({ type: '', pos: '6560 0 2440', radius: 25 });
      p.objects.push(
        { type: 'Land_Mil_Tent_Big1_1', pos: '6560 0 2440', ori: '0 0 0' },
        { type: 'Land_Container_1Bo', pos: '6575 0 2440', ori: '90 0 0' },
      );
      return p;
    },
    'Modded server starter': () => {
      const p = blankProject();
      p.meta.name = 'MyServerPack';
      p.meta.description = 'Server-side settings for a modded server: safe trader zone, kill feed, restart warnings.';
      p.modded.enabled = true;
      p.modded.scheduled = true;
      // Community Framework: many popular mods need it, so it loads first
      p.modded.mods.push({ name: '@CF', id: '1559212036', client: true, on: true });
      Object.assign(p.features, { killfeed: true, joinLeave: true });
      p.features.restart = { enabled: true, hours: 4, warnings: '30, 15, 5, 1' };
      p.features.zones = { enabled: true, god: true, message: true, clearAI: true, list: [{ name: 'Trader', pos: '11900 12400', radius: 150 }] };
      p.server = { hostname: 'My modded server', maxPlayers: '60' };
      return p;
    },
    'Vehicles, airdrops & admin': () => {
      const p = blankProject();
      p.meta.name = 'MyServerFun';
      p.meta.description = 'Ready-to-drive cars by the coast, an airdrop every 45 minutes, admin chat commands and more infected.';
      const car = (type, pos, yaw) => ({ type, pos, ori: String(yaw), parts: '' });
      p.vehicles.push(car('OffroadHatchback', '6620 2470', 90), car('CivilianSedan', '10450 2280', 0),
        car('Hatchback_02', '12850 9650', 180), car('Truck_01_Covered', '4790 10200', 45));
      p.features.airdrop = { enabled: true, minutes: 45, container: 'SeaChest', count: 8, smoke: true, lifetime: 45,
        message: 'A supply crate landed at',
        points: ['4600 10300 NWAF', '4950 2450 Balota airstrip', '12000 12550 Krasnostav airstrip', '6100 7700 Stary Sobor', '9550 8800 Gorka'],
        items: AIRDROP_PRESETS['Military'].slice() };
      // add your own Steam64 ID on the Admin tools page
      p.admin = { enabled: true, ids: [], commands: {} };
      p.globals = { ZombieMaxCount: 1500, TimeLogin: 10, TimeLogout: 10 };
      Object.assign(p.features, { killfeed: true, joinLeave: true });
      return p;
    },
    'Car meet server': () => {
      const p = blankProject();
      p.meta.name = 'MyCarMeet';
      p.meta.description = 'A row of ready-to-drive cars at Balota airfield, always midday and clear, unlimited stamina, and /car for admins.';
      const types = ['OffroadHatchback', 'CivilianSedan', 'Hatchback_02', 'Sedan_02', 'Offroad_02', 'Truck_01_Covered'];
      types.forEach((type, n) => p.vehicles.push({ type, pos: `${4700 + n * 12} 2480`, ori: '0', parts: '' }));
      Object.assign(p.features, { noStamina: true, weather: 'clear' });
      p.features.time = { mode: 'fixed', hour: 12 };
      p.features.zones = { enabled: true, god: true, message: true, clearAI: true, list: [{ name: 'Car meet', pos: '4730 2480', radius: 120 }] };
      p.loadout = { enabled: true, clear: false, items: ['WaterBottle', 'TacticalBaconCan'], hands: '', points: ['4730 2450'], fullStats: true };
      p.admin = { enabled: true, ids: [], commands: { kick: true } };
      return p;
    },
  };

  // what goes in an airdrop crate, ready to paste
  const AIRDROP_PRESETS = {
    'Military': ['M4A1', 'Mag_STANAG_30Rnd', 'Mag_STANAG_30Rnd', 'AmmoBox_556x45_20Rnd', 'PlateCarrierVest', 'BallisticHelmet_Green', 'NVGoggles', 'Battery9V', 'MilitaryBoots_Black', 'BDUJacket', 'BDUPants'],
    'Medical': ['BandageDressing', 'BandageDressing', 'Morphine', 'Epinephrine', 'SalineBagIV', 'BloodBagIV', 'TetracyclineAntibiotics', 'CharcoalTablets', 'VitaminBottle', 'FirstAidKit'],
    'Food & water': ['BakedBeansCan', 'BakedBeansCan', 'TacticalBaconCan', 'TacticalBaconCan', 'PeachesCan', 'SpaghettiCan', 'WaterBottle', 'Canteen', 'CanOpener'],
    'Base building': ['NailBox', 'NailBox', 'Hammer', 'Hatchet', 'Shovel', 'Pliers', 'CombinationLock4', 'MetalWire', 'BarbedWire', 'FenceKit'],
    'Car repair': ['CarBattery', 'SparkPlug', 'CarRadiator', 'HeadlightH7', 'TireRepairKit', 'CanisterGasoline', 'EngineOil', 'Wrench', 'LugWrench'],
  };

  root.DZCatalog = {
    BASES, CLASS_NAMES, KIND_CATEGORY, SECTIONS, KINDS, CATEGORIES, USAGES, VALUES, SNIPPETS, MAPS,
    LOADOUT_PRESETS, LOADOUT_HANDS, TEMPLATES, blankProject, makeItem, spawnDefaults, baseOf, AIRDROP_PRESETS,
  };
})(typeof window !== 'undefined' ? window : globalThis);
