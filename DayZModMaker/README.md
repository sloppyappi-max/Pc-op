# DayZ Mod Maker

A Windows program for making DayZ (PC) mods without setting up a modding toolchain. Fill in what you
want, click **Build mod**, and you get a ready-to-use `@YourMod` folder with a packed `.pbo`.
Then test it in DayZ on your own PC from inside the program.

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
| **New items** | Clothing, backpacks, food, drinks, medical, tools, containers, melee, firearms and magazines based on a vanilla item (or any class you type). Name, description, weight, inventory size, cargo space, health, warmth, stack size, food values, textures and loot spawns. Raw config lines for anything else. |
| **Change vanilla** | Change config values of items already in the game, and/or their loot spawns. |
| **Crafting** | Two-ingredient recipes. Each ingredient can be used up, lose some quantity, or be kept as a tool. |
| **Spawn loadout** | What fresh spawns get, including items inside items and a weapon with attachments in hands. |
| **Gameplay & server** | Unlimited stamina, no hunger/thirst, kill feed, welcome message, rotating server messages, locked weather. |
| **World objects** | Place buildings and props. Paste exports from DayZ Editor (init.c or JSON). |
| **Custom code** | Your own Enforce Script for `3_Game`, `4_World` and `5_Mission`, with example snippets. This is how you make anything the other pages don't cover. |
| **Files & textures** | Add `.paa`, `.rvmat`, `.p3d`, `.ogg` or any file. **Convert PNG/TGA/JPG to .paa** with one click (needs DayZ Tools). |
| **Build & export** | Checks for mistakes, builds the mod into a folder, signs it for public servers, or exports a `.zip`. |
| **Test in DayZ** | Installs the mod (and its loot settings) on your local DayZ Server, copies it to your game, sets the server up for local testing, starts the server and the game, and shows script errors from the newest logs. |

Templates (**New from template…**) give a working starting point: clothing pack, PvP server essentials,
survival food & crafting, loot rebalance, and map edits.

## Projects and files

- **Save** (Ctrl+S) writes a `.dzmod.json` project file. **Ctrl+Shift+S** saves a copy elsewhere.
  **Open…** (Ctrl+O) opens one. Recent projects are listed on **Mod details**.
  Textures and other files you added are stored inside the project file.
- The window title shows ● when there are unsaved changes, and closing asks whether to save.
  Work is also autosaved, so nothing is lost if the PC crashes.
- Builds go to `Documents\DayZ Mod Maker\<YourMod>` (change it on **Build & export**):

```
YourMod\
  @YourMod\addons\YourMod.pbo   the packed mod
  @YourMod\mod.cpp              launcher info
  @YourMod\keys\YourMod.bikey   after signing: server owners need this file
  source\YourMod\               config.cpp, scripts, data: the unpacked mod
  server\types.xml              loot settings + cfgeconomycore snippet
  README.txt                    install, test, sign and publish steps
  YourMod.dzmod.json            copy of the project
```

- Your private signing key is kept in `%AppData%\DayZModMaker\keys`, never in the mod folder. Back it up:
  you need the same key to sign updates for servers that already have your `.bikey`.
- Settings (your DayZ folders, recent projects) are in `%AppData%\DayZModMaker\settings.json`.

## What the program changes on your PC

Only when you click the button for it:

- **Install on server**: copies `@YourMod` and its key into the DayZ Server folder, copies `types.xml` into
  the mission folder, and adds one `<ce>` entry to its `cfgeconomycore.xml` (a dated backup is made first).
- **Copy to DayZ**: copies `@YourMod` into the DayZ game folder.
- **Set up for local testing**: sets `verifySignatures = 0` and `BattlEye = 0` in `serverDZ.cfg`
  (a dated backup is made first). Undo this before letting other players join that server.

## Things to know

- **Textures** must be `.paa`, with sizes that are powers of two (512, 1024, 2048…).
- **Vanilla class and addon names** in the item catalog come from DayZ's config. If a game update renames
  something, the log on **Test in DayZ** names it; change it on the item's page or under
  Mod details → Extra required addons.
- **Generated scripts** use DayZ's vanilla script API (`modded class PlayerBase`, `MissionServer`,
  `PluginRecipesManager`, …). If an update changes one of those, the logs show the file and line.

## For developers

| Folder | What it is |
| --- | --- |
| `ui/` | The editor (HTML/CSS/JS): mod generator, PBO and ZIP packer, all pages. Built into the .exe. Also opens in a browser on its own, with zip download instead of the PC features. |
| `Desktop/` | The Windows program (WPF + WebView2). `Bridge.cs` handles the editor's requests: dialogs, files, Steam folders, DayZ Tools, launching DayZ. |
| `Core/` | File, Steam, server-config, signing and log logic, with no UI. |
| `Core.Tests/` | Tests for `Core` (`dotnet test DayZModMaker/Core.Tests`). |
| `tests/smoke.js` | Builds every template and checks the PBOs (`node DayZModMaker/tests/smoke.js`). |

Build the program on Windows:

```
dotnet publish DayZModMaker/Desktop -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -o publish
```
