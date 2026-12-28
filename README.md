# Kinetic

A PC-first single-player parkour sandbox with five modes, an original procedural soundtrack, a course editor and wave-based combat. Use a keyboard, mouse and desktop browser with WebGL 2. A CPU fallback supports basic rendering at lower frame rates.

## Quick start

Use Node.js 22 or newer, npm and Python 3.10 or newer. No npm packages, build service, database or API keys are required. Three.js, fonts and their license notices ship in `src/`.

```sh
npm test
npm run dev
```

Open [localhost on port 5173](http://127.0.0.1:5173/). Click the world to capture the mouse and start audio. Press Esc to release it. Opening the HTML directly from disk can block module loading.

| Command | Result |
| --- | --- |
| `npm run dev` | Serve editable source on loopback. Refresh after changes. |
| `npm test` | Run the Node test suite with no network or GPU dependency. |
| `npm run build` | Replace generated `dist/` with the static site. Keep edits in `src/`. |
| `npm run export` | Rebuild and create `dist/Kinetic.zip` with source, tests, scripts, license notices and this guide. |

## Explore

- **Hub** — Walk into a portal or press M. Take the glowing Skyline start pad to the right, follow the roof markers through four checkpoints, and finish above the Wardrobe. R returns to the last pad. Entering a portal cancels a live run.
- **Events** — Open Hub events in the pause menu to choose Classic, Lantern Festival, Winter Frost or Void Eclipse. Collect 15 eggs per batch from 73 anchors. The bonus rotates every ten minutes. Finish a batch for 30 extra Essence or refresh at the Event Plaza pedestal for one extra per egg already collected. Lifetime milestones unlock titles and trails.
- **Training** — Five lessons cover vaults, climbs, precision landings, hanging and acrobatics.
- **Play** — Run Summit or a saved course. The timer starts with movement. Finish to record a personal best.
- **Creative** — Snap up to 400 pieces to a grid. Place two gates in order, save locally, then choose your course in Play. Export and import course JSON from pause.
- **Adventure** — Hunt monsters in a vertical arena. Climb for supplies, watch for incoming attacks and spend earned Essence at the Hub Forge. Rest between waves restores some health.

## Controls

| Input | Action |
| --- | --- |
| WASD, Shift | Move, shimmy or balance, hold Shift to sprint |
| Mouse, V | Look, switch first and third person |
| Space | Jump, wall kick or pull up. Press again in the air for a front flip |
| Double-tap A or D, or Shift + C + direction | Dash in any slot, 1.2 s recharge |
| E | Pick up nearby loot, interact, vault, grab, climb or wall-run |
| C | Crouch, tuck, drop from a ledge or roll before a heavy landing |
| 1, then RMB + Space / A or D / C | Empty hands, backflip / cartwheel / handstand |
| Number keys or wheel | Select a build or Adventure slot |
| Creative 2–9 | Stone, rail, short wall, precision pillar, wall panel, landing mat, checkpoint, gate |
| Creative RMB / LMB / Q | Place, remove, rotate |
| Creative rapid double Space | Toggle flight within 300 ms. Wait longer between presses to front-flip. Space ascends, C descends |
| R / M / U / B | Respawn, modes, wardrobe, show or hide controls |
| Esc | Pause, mixer, profiles, courses, Hub Forge and events |

Jump input buffers for 140 ms. You have 100 ms of grace at an edge. Landing, grabbing and wall-running refresh the double jump. Hold C just before impact to redirect fall energy into a roll. The simulation uses substeps of at most 1/120 s.

## Combat and progression

Press E to collect an item under its rarity beam. Chain a vault, wall-run, dash or front flip to restore Flow faster. The controls panel folds during runs and waves. B overrides it for the current mode.

| Slot | Left mouse | Right mouse | Flow |
| --- | --- | --- | --- |
| 1 · Empty hands | — | Acrobatics modifier | 0 |
| 2 · Gale Shortbow | Hold to draw, release to fire | Three-arrow fan with higher airborne crit chance | 30 |
| 3 · Valkyrie Spear | Piercing thrust | Hold and release to throw. Two charges refill after 2.4 s | 25 |
| 4 · Blink Blade | Slash | Blink up to 6 m, stopping at walls. Gain speed for 2 s | 35 |
| 5 · Tonic | Heal up to 45 HP | — | 0 |

Wards activate on pickup for six seconds. Stalkers crouch before lunging, Sentinels charge an orb and Golems raise their arms before a 6.65 m shockwave. Jump over the moving ring. Higher waves introduce Void Stalkers, Arcane Sentinels and Obsidian Brutes. Gold numbers mark critical hits.

Visit the eastern stall with E or choose **Armory · Forge** in the Hub menu. Equip one starting weapon and one set. Purchases auto-equip. Select Equipped to remove an item. Ranks go from Common through Uncommon, Rare and Epic to Legendary. Each upgrade adds 15% of base weapon damage or three points of full-set defense. Gear collected in the ruins lasts for the current hunt. Forge unlocks persist.

| Full set | Bonus |
| --- | --- |
| Windrunner | 25% more wall time, stronger double jumps and dashes |
| Vanguard | Heavy defense with a movement penalty. A high landing roll sends a stunning shockwave |
| Shadowstalker | Next hit within three seconds of a vault, flip or dash is critical |

## Architecture

| Modules in src/ | Responsibility |
| --- | --- |
| game, modeManager, input | Render loop, menus, transitions, pointer capture and key routing |
| physics, animation, avatarRenderer | Collisions, movement, camera springs, poses, weapon rigs and armor |
| world, software | Three.js scene, lighting, instancing and CPU fallback |
| hub, plaza, hubEvents, hubActivities | Portals, landmarks, themes, egg decks, splits and rewards |
| course, building | Validation, placement, editing, checkpoints and JSON |
| combatSystem, rpgLoot, armory | Waves, projectiles, hit effects, attack phases, loot, set rules and purchases |
| profileService, profileUI | Local profiles, course saves, wardrobe, records and backups |
| audioService | Web Audio synthesis, adaptive music, mixer and combat cues |

Guest and named profiles are stored in browser localStorage per origin. A PIN gates local access. This is a single-player save system with editable client data. Export a profile before clearing storage or moving domains. Import under a new username and choose a new PIN. Backups exclude the PIN verifier. Audio preferences are browser-wide.

## GitHub Pages and static hosting

1. Unpack the export and commit its contents at your repository root. Leave generated dist out of Git. Keep the three bundled license notices.
2. For branch-based GitHub Pages, run `npm run build`. Copy the contents of dist into a dedicated `docs/` directory. Add an empty `docs/.nojekyll` file. Commit and push docs.
3. In repository Settings → Pages, choose deployment from a branch, select the branch containing docs and choose the /docs folder. Save. Rebuild and refresh docs on subsequent releases.
4. For an artifact-based pipeline or other static host, run `npm test && npm run build` and publish dist as the site root. Use HTTPS and serve JS modules with a JavaScript MIME type. Relative asset paths support a project subdirectory. Use the build command alone to omit the source ZIP.

## Release checks

The suite exercises all modes, the Skyline route, event preview, egg persistence, forged equipment, timing, projectiles, set bonuses, simulated pointer capture, audio scheduling and mode changes. DOM and Web Audio tests use test doubles. Before a hardware release, check the browser console, capture and release the pointer repeatedly, switch profiles, listen for audio interruptions and inspect the frame-time graph in a crowded wave. The 60 FPS target corresponds to roughly 16.7 ms per frame. Hardware and browser settings affect results.
