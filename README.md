# Xeno Strike (Phase 1)

A third-person run-and-gun shooter inspired by *Contra*, built with Three.js, TypeScript and Vite.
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

Node.js 18+ must be installed on the machine. It is the only system-level tool. No global npm packages are used.

## Controls

| Input | Action |
| --- | --- |
| Click canvas / overlay | Start, resume (enables Pointer Lock) |
| Mouse | Aim camera and crosshair |
| LMB (hold) | Fire current weapon |
| W A S D | Move relative to camera |
| Space | Jump (variable height, somersault) |
| Shift / Right-click | Dodge roll (brief invulnerability) |
| C / Ctrl | Crouch (hold) |
| V | Toggle CRT filter |
| P / Esc | Pause and free the mouse |
| ` (Backquote) | 3D debug mode |
| G, 1, 2 (debug mode only) | God mode, Rifle, Spread |
| R / Enter (game over) | Restart |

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
                     ProjectileSystem, ParticleSystem3D, GameWorld (interface)
  levels/            types.ts (level schema), LevelBuilder.ts (data -> meshes/colliders), level1.ts
  audio/Sfx.ts       procedural Web Audio sound effects (no audio files)
  ui/                Hud.ts (DOM HUD + menus), CrtOverlay.ts
```

## Adding content later

- **Weapon:** add an entry to `WEAPONS` in `src/config.ts`, plus a `WeaponId` value and a visual branch in `PlayerModel.setWeapon`.
- **Enemy:** extend `Enemy3D` in `src/entities/`, add its tuning to `config.ts`, and handle it in `Game.spawnEnemy`.
- **Level:** write a new `LevelDef` in `src/levels/` (plain data) and pass it to `Game` in place of `level1`.
- **Look:** change `src/theme.ts` (palette, materials, fog, CRT). Gameplay code uses material keys, not hex values.

## Phase 1 status

Implemented: Vite/TypeScript/Three.js setup; pixel-scaled renderer; procedural textures; CRT overlay (V); fog and biome lighting; Pointer Lock third-person camera with crosshair; articulated player with headband ribbon, somersault jump, roll with i-frames, crouch; Rifle and Spread weapons with soft aim assist and lock-on bracket; Runner and Turret enemies; blocky explosions, hit flashes, camera shake; Level 1 (jungle, river bridge, base perimeter, placeholder stage-end wall); lives, score, checkpoints, game over; 3D debug mode.

Not in Phase 1 (planned later): power-up capsules, Machine Gun and Laser, Sniper enemy, full stage-end boss.
