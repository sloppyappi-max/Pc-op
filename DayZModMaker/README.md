# DayZ Mod Maker

Make DayZ (PC) mods without setting up a modding toolchain. Fill in what you want, and it builds a
ready-to-use `@YourMod` folder with a packed `.pbo`, plus the editable source, server loot files,
signing scripts and step-by-step instructions.

## Start it

Open `index.html` in Chrome, Edge or Firefox. Nothing to install, and it works offline.
Your project is autosaved in the browser. **Save project** downloads a `.dzmod.json` you can open again later.

## What you can make

| Page | What it does |
| --- | --- |
| **New items** | Clothing, backpacks, food, drinks, medical, tools, containers, melee, firearms and magazines based on a vanilla item (or any class you type). Set the name, description, weight, inventory size, cargo space, health, warmth, stack size, food values, textures and loot spawns. Raw config lines are allowed for anything else. |
| **Change vanilla** | Change config values of items already in the game (stack size, weight, cargo, …), and/or their loot spawns (how many, where, which tier). |
| **Crafting** | Two-ingredient recipes. Each ingredient can be used up, lose some quantity, or be kept as a tool. |
| **Spawn loadout** | What fresh spawns get, including items inside items and a weapon with attachments in hands. Works with any mission `init.c`. |
| **Gameplay & server** | Unlimited stamina, no hunger/thirst, kill feed, welcome message, rotating server messages, locked weather. |
| **World objects** | Place buildings and props. Paste exports from DayZ Editor (init.c or JSON). |
| **Custom code** | Your own Enforce Script for `3_Game`, `4_World` and `5_Mission`, with example snippets. This is how you make anything the other pages don't cover. |
| **Files & textures** | `.paa`, `.rvmat`, `.p3d`, `.ogg` or any other file, packed into the PBO under `data/`. |
| **Build & export** | Checks for mistakes, then downloads the mod as a `.zip`. |

Templates (top bar) give a working starting point: clothing pack, PvP server essentials,
survival food & crafting, loot rebalance, and map edits.

## What's in the zip

```
YourMod/
  @YourMod/addons/YourMod.pbo   packed mod (unsigned)
  @YourMod/mod.cpp              launcher info
  @YourMod/keys/                put your .bikey here after signing
  source/YourMod/               config.cpp, scripts, data: the unpacked mod
  server/types.xml              loot settings + cfgeconomycore snippet
  build_pbo.bat                 re-pack source/ with DayZ Tools Addon Builder
  sign_mod.bat                  create a key and sign the PBO with DayZ Tools
  README.txt                    install, test, sign and publish steps
  YourMod.dzmod.json            the project, to keep editing
```

## Things to know

- **Textures** must be `.paa`. Convert `.png`/`.tga` with DayZ Tools → ImageToPAA.
- **Signing**: the PBO is unsigned. That's fine for local testing and servers with
  `verifySignatures = 0`. For public servers, run `sign_mod.bat` (needs DayZ Tools from Steam).
- **Vanilla class names and addon names** in the catalog come from DayZ's config. If a game update
  renames something, the game log names the missing class or addon. Change it on the item's page
  ("Other vanilla or modded class") or under Mod details → Extra required addons.
- **Generated scripts** use DayZ's vanilla script API (`modded class PlayerBase`, `MissionServer`,
  `PluginRecipesManager`, …). If a DayZ update changes one of those methods, the script log
  (`%LocalAppData%\DayZ\*.RPT` / `script*.log`) shows the file and line.

## Development

```
node DayZModMaker/tests/smoke.js [output-folder]
```

Builds every template, packs and reads back each PBO (SHA-1 checksum, prefix, entries) and checks
the generated code's brackets. With an output folder it also writes the PBOs and zips there.

| File | What it is |
| --- | --- |
| `js/pack.js` | SHA-1, CRC-32, PBO writer/reader, ZIP writer |
| `js/catalog.js` | Vanilla base items, loot tags, code snippets, loadout presets, templates |
| `js/generate.js` | Project → config.cpp, scripts, types.xml, mod.cpp, README, .bat files |
| `js/app.js` | The editor UI |
