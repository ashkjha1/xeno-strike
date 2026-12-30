# Xeno Strike

A third-person run-and-gun shooter built with Three.js, TypeScript and Vite. Two stages: a jungle-to-base push guarded by troopers, turrets, snipers, drones and a gunship, then a sky bridge ending in a flying Sky Carrier boss. Plays full-window on desktop and on touch devices. Live: https://ashkjha1.github.io/xeno-strike/
Everything (dependencies, dev server, build) lives inside this folder.

## Commands

Run these from the project root. Dependencies install into `./node_modules` only.

```bash
npm install
npm run dev
npm run build
```

- `npm install` installs the project-local toolchain into `./node_modules`. Run it once, or again after deleting `node_modules`.
- `npm run dev` starts the dev server at http://127.0.0.1:5173.
- `npm run build` typechecks (`tsc --noEmit`) and writes a production bundle to `./dist`.
- `npm run typecheck` runs the typecheck alone.

If the game screen stays black, turn on hardware acceleration in Chrome (`chrome://settings/system`, then relaunch). Without it Chrome refuses WebGL and the game shows an error box.

Node.js 18+ must be installed on the machine. It is the only system-level tool. No global npm packages are used.

## Controls

| Input | Action |
| --- | --- |
| Click canvas / overlay | Start, resume (enables Pointer Lock) |
| Mouse | Aim camera and crosshair (if the browser refuses Pointer Lock, hold LMB and drag to aim) |
| LMB (hold) | Fire current weapon |
| W A S D | Move relative to camera |
| Space | Jump (variable height, no flip) |
| Shift / Right-click | Dodge roll (brief invulnerability) |
| C / Ctrl | Crouch (hold) |
| F | Fullscreen |
| Hold FIRE + drag (touch) | Aim while shooting |
| V | Toggle CRT filter (off by default) |
| P / Esc | Pause and free the mouse |
| ` (Backquote) | 3D debug mode |
| G (debug mode only) | God mode |
| R / Enter (game over) | Restart |

## Features

- Fills the whole browser window; F or the corner button toggles browser fullscreen.
- Modern rendering: soft shadows, bloom, procedural sky and clouds. Pause menu has a High/Low graphics switch (Low is the default on phones), volume and mouse sensitivity (saved in localStorage).
- Easy / Normal / Hard on the title screen; best score is saved per difficulty.
- Combo multiplier, hit markers, hit-stop on kills, shield, extra-life and weapon-upgrade capsules (shoot them), coyote time and jump buffering, stage progress strip.
- Settings panel (title or pause menu): mouse and touch sensitivity, invert Y, aim assist, FOV, screen shake, touch layout. FPS counter available; rendering is capped at 60 FPS.
- Touch controls with on-screen stick and buttons; page zoom is disabled so taps never distort the view.
- Scenery: grass fields and fireflies in the jungle, scrolling river with a waterfall, lamps and steam vents in the base, drifting debris and a cloud sea on the sky bridge, per-zone colour grading on High quality.
- Enemies: runner, turret, sniper, drone (dives), gunship (aimed bursts); bosses: Defense Core (stage 1) and Sky Carrier (stage 2).

## Weapons

Pick a starting weapon on the title screen: **Pistol**, **Bow & Arrow** or **Crossbow**. Each has three tiers; gold UP capsules (shoot them) upgrade the weapon you hold, and losing a life drops one tier. Sustained single-target DPS stays at or below 8 for every tier (`weaponDps` in `src/config.ts`).

| Line | Tier 1 | Tier 2 | Tier 3 |
| --- | --- | --- | --- |
| Pistol | 1 dmg / 0.28 s | Dual, 0.22 s | Auto, 0.15 s |
| Bow | 2 dmg / 0.55 s, arcing arrow | Twin arrows | Fire arrows x3 |
| Crossbow | 3 dmg / 0.8 s, pierces 1 | Pierces 2 | 4 dmg, pierces 3 |

Damaged enemies show a small health bar, and a red arc on the ring around the crosshair points toward whatever hurt you (cyan if the shield absorbed it). Steam vents on both stages pulse and deal 10 damage.

## Health and damage

The player has 100 HP. At 0 HP you lose a life and respawn at the checkpoint with full HP; falling into water or off the bridge still costs a life at once. A shield capsule absorbs one whole hit. Health packs (green medkit, walk over it) restore 20 HP. Enemies drop them rarely (runner 4%, drone 3%, gunship 20%; doubled below 40 HP, never above 80 HP), and drops fall to the ground before they can be collected. Damage per hit on Normal (Easy x0.7, Hard x1.3), tunable in `src/config.ts`:

| Source | Damage |
| --- | --- |
| Turret bullet | 10 |
| Gunship bullet | 12 |
| Runner touch | 20 |
| Defense Core ring / aimed | 20 / 25 |
| Drone dive | 25 |
| Sky Carrier fan / aimed | 25 / 30 |
| Sniper shot | 30 |
| Gunship touch | 30 |

On touch devices, hold FIRE and drag the same finger to aim while shooting. All aim, view and touch-layout options are in SETTINGS (title or pause menu).

## Project layout

```
src/
  config.ts          gameplay tuning: physics, camera, aim assist, weapons, enemies, debug colors
  theme.ts           visuals: render resolution, CRT settings, biome fog/lights, palette, procedural textures
  style.css          HUD, menus, CRT overlay
  main.ts            entry point
  game/Game.ts       fixed-step loop, state machine, combat rules, HUD and debug wiring
  engine/            Renderer, Input (keyboard + Pointer Lock), Collision (AABB), CameraRig,
                     AimSolver (soft aim assist), DebugRenderer3D, meshUtil
  entities/          Entity3D base, Player3D + PlayerModel, Enemy3D base, RunnerEnemy, TurretEnemy,
                     ProjectileSystem, ParticleSystem3D, WeaponModels, PowerUp3D, GameWorld (interface)
  levels/            types.ts (level schema), LevelBuilder.ts (data -> meshes/colliders), level1.ts, level2.ts
  tools/launch.json  dev-server preview config (Claude Code expects it at .claude/launch.json; symlink it there)
  audio/Sfx.ts       procedural Web Audio sound effects (no audio files)
  ui/                Hud.ts (DOM HUD + menus + hit indicator), EnemyBars.ts, TouchControls.ts, CrtOverlay.ts
```

## Adding content later

- **Weapon:** add a line to `WEAPONS` in `src/config.ts` (three tiers), a mesh builder in `src/entities/WeaponModels.ts`, and a card entry in `WEAPON_INFO`.
- **Enemy:** extend `Enemy3D` in `src/entities/`, add its tuning to `config.ts`, and handle it in `Game.spawnEnemy`.
- **Level:** write a new `LevelDef` in `src/levels/` (plain data) and pass it to `Game` in place of `level1`.
- **Look:** change `src/theme.ts` (palette, materials, fog, CRT). Gameplay code uses material keys, not hex values.

## Status

Shipped: two stages (jungle-to-base with the Defense Core, sky bridge with flyers and the Sky Carrier), three weapon lines with three tiers each, power-ups and health packs, enemy health bars, directional hit indicator, settings, touch controls, GitHub Pages deploy.

Not done yet: a check on a real phone (touch buttons, High-quality FPS on mobile GPUs) and a human playthrough for balance feel.
