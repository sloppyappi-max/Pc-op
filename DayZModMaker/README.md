# DayZ Mod Maker

A Windows program for making DayZ (PC) mods without setting up a modding toolchain. Fill in what you
want, click **Build mod**, and you get a ready-to-use `@YourMod` folder with a packed `.pbo`.
Then test it in DayZ on your own PC from inside the program, edit the map, park ready-to-drive vehicles, run
airdrops, give yourself admin commands, tune events and the economy, or set up a modded server. In game, an
**F8 Test menu** lets you spawn anything, build bunkers, buildings and rock hills, change how items look and
work, and save all of it back into your mod.

![Every page of DayZ Mod Maker](docs/overview.png)

## Get it

1. On GitHub, open the repo's **Actions** tab → **DayZ Mod Maker** → the newest run.
2. Download **DayZModMaker-windows-x64** at the bottom, unzip it, and run `DayZModMaker.exe`.

It's one file and needs nothing installed (it uses the Microsoft Edge WebView2 Runtime that comes with
Windows 10 and 11). Put it anywhere, for example on your desktop.

For testing, also install these free programs from **Steam → Library → Tools**:
**DayZ Server** (to run your mod locally) and **DayZ Tools** (to sign mods and convert textures).
DayZ Mod Maker finds them and DayZ itself through Steam automatically.

## What you can make

| Page | What it does |
| --- | --- |
| **New items** | Clothing, backpacks, food, drinks, medical, tools, containers, melee, firearms and magazines based on a searchable list of about 85 vanilla items (or any class you type). Name, description, weight, inventory size, cargo space, health, warmth, stack size, food values, textures and loot spawns. Food and drinks can heal, add blood, reduce shock, cure sickness or stop bleeding. **Colour variants** makes a copy per colour with its own texture in one click. Raw config lines for anything else. |
| **Change vanilla** | Change config values of items already in the game, their loot spawns, and what they **spawn with** (a gun with a magazine, a bag with supplies; written to `cfgspawnabletypes.xml`). |
| **Loot editor** | Load your server's `types.xml` and edit any item's amount, minimum, lifetime, restock, spawn places and tier in a searchable table. Bulk actions on everything listed: multiply amounts, set lifetime, stop spawning, reset. Only the items you change go into your mod. |
| **Crafting** | Two-ingredient recipes. Each ingredient can be used up, lose some quantity, or be kept as a tool. |
| **Spawn loadout** | What fresh spawns get, including items inside items and a weapon with attachments in hands, custom **spawn points**, and starting fed and hydrated. |
| **Gameplay** | **Safe zones** (no damage, enter/leave messages, clear infected and animals), **airdrops** (a crate of loot lands at one of your drop points on a timer, with red smoke and an announcement; loot presets for military, medical, food, base building and car repair), kill feed with the weapon, join/leave messages, indestructible base walls and tents, restart warnings, unlimited stamina, no hunger/thirst, always the same time of day, locked weather, welcome message, rotating server messages. |
| **Vehicles** | **Ready-to-drive** cars and trucks at spots you choose (Ada 4x4, Olga 24, Gunter 2, Sarka 120, M1025, M3S truck, or any modded vehicle with your own parts list): every wheel, door and part fitted and every fluid full. Each spot gets a new one at server start when it's empty. |
| **Admin tools** | Chat commands for the Steam IDs you list: `/heal`, `/god`, `/tp x z`, `/goto`, `/bring`, `/spawn`, `/car`, `/time`, `/day`, `/night`, `/clear`, `/rain`, `/msg`, `/players`, `/pos`, `/kick`. Switch any of them off. Server only; every use is logged with the admin's Steam ID. |
| **Events** | Load your server's `events.xml` and change how many vehicles, helicopter crashes, wrecks, infected and animals spawn, their lifetime, or turn events off. Search, filter by kind, and change everything listed at once. Only the events you change go into your mod. |
| **Server settings** | `serverDZ.cfg` settings: server name, passwords, slots, first person only, crosshair, day and night speed, voice chat, respawn time. **Economy** settings from the mission's `globals.xml`: most infected and animals, login/logout timers, how long bodies and ruined items stay, flag timers, wear on new loot. **Load from** and **Save to** your local server. |
| **Map editor** | A zoomable map of Chernarus, Livonia, Sakhal or any other map. **Place** buildings and props (rocks and trees by model file, with size and exact height, so they can sit
sunk into the ground), **remove** map objects by class name or model, **clear an area** of trees, bushes, rocks and buildings, park **vehicles**, and add or drag **safe zones**, **spawn points** and **airdrop points**. **Q / E** turn the selected object or vehicle, **Ctrl+D** duplicates it, and **Measure** shows the distance between two points. Add a picture of the map once to see the terrain under the grid. Import placed and deleted objects from DayZ Editor (init.c or .json), or copy your placed objects back out as init.c. Changes are applied every time the server starts; the map's own files are never touched. |
| **Modded server** | Run a server with Workshop mods plus yours. Pick the map, add mods by Workshop link or from **the mods you've downloaded in Steam**, set the load order and which ones players need. **Set up my server** builds your mod and links each Workshop mod into the server folder (so Workshop updates reach the server), copies their keys, sets the map in `serverDZ.cfg` and writes a `start_server.bat` (port, CPU cores, restart after a crash or every few hours). Then **Start** it and **Play** on it from here. |
| **Custom code** | Your own Enforce Script for `3_Game`, `4_World` and `5_Mission`, with example snippets. This is how you make anything the other pages don't cover. |
| **Files & textures** | Add `.paa`, `.rvmat`, `.p3d`, `.ogg` or any file. **Convert PNG/TGA/JPG to .paa** with one click (needs DayZ Tools). |
| **Build & export** | Checks for mistakes (including misspelled class names once a `types.xml` is loaded), builds the mod into a folder, signs it for public servers, exports a `.zip`, or opens the DayZ Tools **Publisher** for the Steam Workshop. |
| **Test in DayZ** | **Quick test** does everything in one click: build, install on your local DayZ Server (with loot settings) and in your game, set the server up for local testing, restart the server, then start DayZ and join. Or do each step yourself. **Stop server**, live-refreshing logs with script errors picked out, and **Undo server changes** (puts the backups back). Your test server also gets the **in-game Test menu** (below). |

Templates (**New from template…**) give a working starting point: clothing pack, PvP server essentials,
survival food & crafting, loot & stack rebalance, safe zone hub server, hardcore survival server,
medical & food effects pack, map edits, a modded server starter, vehicles + airdrops + admin, and a car meet server.

The menu is grouped: **Mod** (what goes in the mod), **Server** (how the server plays), **Map** and **Finish**
(build and test).

## The in-game Test menu

When you start your test server from DayZ Mod Maker (**Quick test**, or **Start server** and **Play** on
**Test in DayZ** or **Modded server**), a second small mod, `@YourMod_Test`, is loaded with yours. In game,
press **F8** to open a menu with the same idea as this program, so you can try your mod while you play:

| Tab | What you can do |
| --- | --- |
| **Spawn** | Your mod's items, every weapon, magazine, piece of clothing, food, tool, vehicle, infected, animal and building in the game, from every map (Livonia and Sakhal ones are marked), with search. Put it in your hands, in your inventory, on the ground or where you're looking. Vehicles come with every part and full fluids. |
| **Player & world** | Heal, god mode, stop bleeding, cure sickness, food and water, lose health or blood, fix legs, empty your inventory, kill yourself to test respawns. Set the time and weather (or freeze it). Teleport to where you look, to coordinates, to your safe zones, drop points, vehicle spots and spawn points, and back. Repair, damage, ruin, fill, empty, start or delete what you look at. Clear infected, animals, bodies, items or vehicles around you. |
| **Your mod** | Switch each of your mod's features off and on **live** (safe zones, airdrops, kill feed, admin commands, stamina, loadout, messages, locked time and weather and so on), and run things now instead of waiting for their timer: an airdrop, the restart warning, a server message, re-spawning the vehicles. |
| **Reset** | Put everything back **without restarting**: delete everything you spawned, time and weather back to normal, heal you and turn god mode off, turn all your features back on. Or all of it at once. |
| **Stats** | Exact numbers from the server for you and for what you're looking at, updated twice a second. |
| **Damage log** | Every hit you take or give: who, which body part, with what weapon and ammo, how much health, blood and shock it took, the distance, and what's left. |
| **Build** | Build on the map while you play. **Bunkers & military**, **Buildings**, **Walls & fences**, **Wrecks** and **Other objects** list every building and object in the game, from every map (Livonia and Sakhal ones are marked), with search. **Rocks & cliffs** and **Trees & bushes** list the game's rock and plant models. **Build it** shows a see-through copy that follows your aim; close the menu and steer it: arrow keys turn it and raise it or **sink it into the ground**, `[` `]` tilt, `;` `'` lean, `-` `=` make it smaller or bigger (5% to 20 times), Shift for fine moves, **Insert** places it (again for another copy), **Delete** stops. **Move**, **copy** or **delete** whatever you look at, yours or part of the map, **clear** trees, bushes and rocks (or everything) around you, and **undo**. |
| **Edit item** | Change what you hold or look at. **Looks**: pick a part of it and give it a colour, the texture of another version of the item (another hoodie colour, a gun's camo) or one of your mod's textures, live. **Condition**: pristine to ruined, quantity, hot to frozen, wet or dry, food stage, battery, live. **Settings for my mod**: weight, inventory size, room inside, capacity, stack size, magazine size, warmth, water absorbency, name, description, health and food values of your own items, or any other config value. |

**The stats overlay** stays on screen while you play (switch it with the button in the menu):

- **You**: health, blood (and blood type), shock, food, water, stamina, energy, heat comfort, wetness, bleeding
  wounds, broken legs, sicknesses and the effects working on you, god mode, what's in your hands (health,
  chamber, magazine), and your position.
- **What you look at**, up to 80 m away (players, infected, animals, vehicles, items, buildings): class name,
  distance, health of every damage zone and which zone you're aiming at, attachments and their health, items
  inside, quantity, temperature, wetness, food stage, when it despawns, and for vehicles speed, engine rpm, fuel,
  oil, coolant and brake fluid.
- **Last hits**: the newest lines of the damage log.

Only you can use it: the program reads your Steam ID from Steam on this PC (add more people's Steam64 IDs on
**Test in DayZ**). Everything is done by the server, so the numbers are the real ones. Config changes (an item's
weight or textures, loot settings) take a restart to show up; **Edit item** saves them for your mod and Quick test
does the restart. Turn it off on **Test in DayZ** if you don't want it. **Never put `@YourMod_Test` on a public server**: it
is only for your own test server, and the program only adds it there.

### Building and editing in game, saved to your mod

Everything you build, move, delete or clear with **Build**, and every setting and look you save with **Edit
item**, is saved on your server straight away (`profiles\YourMod_Test\changes.json` in the server folder) and
put back if the server restarts before you've added it. **Test in DayZ** shows it under **Changes made in game**:
**Add to my mod** puts new objects (with their exact position, angle, size and height) in the **Map editor**,
removed map objects in its removals, your own items' settings and textures on **New items**, and changes to
vanilla items on **Change vanilla**. **Quick test** and **Build mod** add them for you, so the next build has
them. **Discard** throws them away.

Make hills, cliffs and mountains out of big rocks: build one, make it bigger, tilt it and sink it into the
ground, then overlap a few. Clear an area first to make room for a base or a bunker.

**What a mod can't change:** the ground itself. Its height, the holes and slopes, rivers, lakes and the painted
roads are baked into the map's own files (made with DayZ's Terrain Builder from the map's source). No mod can
raise or dig the ground of Chernarus, Livonia or Sakhal while the game runs, so this program doesn't pretend
to. What you can do instead is above: rocks shaped into hills and cliffs, sunk to any depth, cleared areas, and
any building, wall or bunker from any map. Roads made of objects (concrete slabs, runway pieces) can be placed
like any other object if you find one in the Buildings list.

Rocks, trees and bushes are placed by their model file (like `DZ\rocks\stone5.p3d`): DayZ only lets mods place
models from its own rocks and plants folders, so other buildings and props go in by class name. Changed
settings and textures on items, like any config change, need a restart (Quick test does it).

## Projects and files

- **Save** (Ctrl+S) writes a `.dzmod` project file. **Ctrl+Shift+S** saves a copy elsewhere.
  **Open…** (Ctrl+O) opens one (older `.dzmod.json` files open too). Recent projects are listed on **Mod details**,
  where one click makes Windows open `.dzmod` files with DayZ Mod Maker when you double-click them.
  Textures and other files you added are stored inside the project file.
- **Undo / Redo** (Ctrl+Z / Ctrl+Y, or the buttons at the top) step back through every change. Inside a
  text box, Ctrl+Z undoes typing as usual.
- The window title shows ● when there are unsaved changes, and closing asks whether to save.
  Work is also autosaved, so nothing is lost if the PC crashes.
- Builds go to `Documents\DayZ Mod Maker\<YourMod>` (change it on **Build & export**):

```
YourMod\
  @YourMod\addons\YourMod.pbo   the packed mod
  @YourMod\mod.cpp              launcher info
  @YourMod\keys\YourMod.bikey   after signing: server owners need this file
  source\YourMod\               config.cpp, scripts, data: the unpacked mod
  server\types.xml              loot settings
  server\cfgspawnabletypes.xml  what items spawn with
  server\events.xml             changed events (vehicles, crashes, infected, animals)
  server\globals_changes.xml    economy settings for the mission's globals.xml
  server\cfgeconomycore_snippet.xml, serverDZ_settings.cfg   for installing by hand
  server\start_server.bat       modded server: starts it with every mod in load order
  README.txt                    install, test, sign and publish steps
  YourMod.dzmod                 copy of the project
```

- Your private signing key is kept in `%AppData%\DayZModMaker\keys`, never in the mod folder. Back it up:
  you need the same key to sign updates for servers that already have your `.bikey`.
- Settings (your DayZ folders, recent projects) are in `%AppData%\DayZModMaker\settings.json`.

## What the program changes on your PC

Only when you click the button for it:

- **Install on server**: copies `@YourMod` and its key into the DayZ Server folder, copies the loot files
  (`types.xml`, `cfgspawnabletypes.xml`, `events.xml`) into `mpmissions\<mission>\yourmod_ce`, registers them in the
  mission's `cfgeconomycore.xml`, and changes the economy values you set in `mpmissions\<mission>\db\globals.xml`
  (a dated backup of each file is made first).
- **Copy to DayZ**: copies `@YourMod` into the DayZ game folder.
- **Set up for local testing** (also part of Quick test): sets `verifySignatures = 0` and `BattlEye = 0` in
  `serverDZ.cfg` (a dated backup is made first). Undo this before letting other players join that server.
- **Server settings → Save to my server**: writes the settings you filled in to `serverDZ.cfg`, and the economy
  settings to the mission's `db\globals.xml` (only values already in the file; backup first).
- **Modded server → Set up my server**: links each Workshop mod into the DayZ Server folder as `@ModName` (a
  directory junction to Steam's download folder; nothing is copied, and a real folder of the same name is left
  alone), copies each mod's `.bikey` into the server's `keys` folder, writes `start_server.bat` (an older one that
  differs is backed up), and sets `template` in `serverDZ.cfg` to the map you picked (backup first).
- **Undo server changes**: puts the newest backups of `serverDZ.cfg`, `cfgeconomycore.xml` and `globals.xml` back.
  Every change keeps its own dated backup, so clicking it again goes back one more change.
- **Stop server**: closes the DayZ Server started from your server folder.
- **Add to my mod** (also part of Build mod and Quick test): reads `profiles\YourMod_Test\changes.json` in the
  server folder, which the Test menu writes; then deletes it (server stopped) or writes `imported.json` next to it
  so the running server knows those changes are in the mod now. **Discard** does the same without adding them.
- **Open .dzmod files with DayZ Mod Maker**: adds the file type for your Windows user only
  (`HKEY_CURRENT_USER\Software\Classes`).

## Things to know

- **Textures** must be `.paa`, with sizes that are powers of two (512, 1024, 2048…).
- **Map edits**: placed objects only need the server, but removing or clearing map objects runs on both the
  server and each player's game (map objects are part of every PC's copy of the map), so a mod with removals
  becomes client + server. Class names to remove come from DayZ Editor, which shows them when you select an
  object. A cleared area keeps players, loot, vehicles and player-built bases.
- **Map pictures** are not included with the program. Add any top-down picture of the whole map (north up,
  edge to edge); it is kept on your PC per map.
- **Modded server**: players subscribe to the Workshop mods marked "Players need it". If your server checks
  signatures (`verifySignatures = 2`), sign your own mod first; Workshop mods come signed. To let friends join
  over the internet, forward UDP ports 2302–2305 and 27016 (or your port and the three after it) to your PC.
- **Loot editor** changes are written as a separate `types.xml` in your mod's own `_ce` folder, which overrides
  the server's entries for the same items. The server's own `db\types.xml` is never edited.
- **Vehicles** are saved by the server like everything else. One that's driven away stays where it was left; its
  spot gets a new vehicle at the next restart (the check runs a minute after the server starts, once saved vehicles
  have loaded). The vanilla random vehicles still come from `events.xml`.
- **Airdrops** use a sea chest by default (any container class works) and disappear after the time you set.
- **Admin commands** are read from chat on the server and only work for the Steam64 IDs you list (17 digits,
  starting 7656119). If two players share a name with an admin, nothing happens.
- **Events** you change are written to your mod's own `events.xml` in its `_ce` folder; the server's
  `db\events.xml` is never edited. Each event keeps everything you didn't change (children, positions, flags).
- **Safe zones and restart warnings** are checked by the server on a timer (every 2 seconds and from server
  start). The actual restart still comes from your host or restart tool.
- **Vanilla class and addon names** in the item catalog come from DayZ's config. If a game update renames
  something, the log on **Test in DayZ** names it; change it on the item's page or under
  Mod details → Extra required addons.
- **Generated scripts** use DayZ's vanilla script API (`modded class PlayerBase`, `MissionServer`,
  `PluginRecipesManager`, …). If an update changes one of those, the logs show the file and line.

## For developers

| Folder | What it is |
| --- | --- |
| `ui/` | The editor (HTML/CSS/JS): mod generator, PBO and ZIP packer, the map view (`js/map.js`), all pages. Built into the .exe. Also opens in a browser on its own, with zip download instead of the PC features. |
| `Desktop/` | The Windows program (WPF + WebView2). `Bridge.cs` handles the editor's requests: dialogs, files, Steam folders, DayZ Tools, launching DayZ. |
| `Core/` | File, Steam, Workshop, server-config, signing and log logic, with no UI. |
| `Core.Tests/` | Tests for `Core` (`dotnet test DayZModMaker/Core.Tests`). |
| `tests/smoke.js` | Builds every template and checks the PBOs, the generated scripts and files, and the Test menu's messages (`node DayZModMaker/tests/smoke.js`). |

Build the program on Windows:

```
dotnet publish DayZModMaker/Desktop -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -o publish
```
