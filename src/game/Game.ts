/**
 * Game.ts — orchestrates the run: fixed-step simulation, render loop, state machine
 * (title / playing / paused / gameover), spawning, combat resolution, HUD and debug.
 *
 * The simulation runs on a fixed step (config GAME.fixedStep); rendering runs every
 * animation frame. The 3D loop never depends on the UI overlay.
 */
import * as THREE from 'three';
import { Sfx } from '../audio/Sfx';
import { AIM_ASSIST, BOSS, CAMERA, CONTROLS, DEBUG, GAME, MOUSE, RUNNER, SNIPER, TURRET, WEAPONS, type WeaponId } from '../config';
import { AimSolver } from '../engine/AimSolver';
import { CameraRig } from '../engine/CameraRig';
import { type Collider, raycastSolids, rayBox } from '../engine/Collision';
import { DebugRenderer3D } from '../engine/DebugRenderer3D';
import { Input } from '../engine/Input';
import { Renderer3D } from '../engine/Renderer';
import type { Enemy3D } from '../entities/Enemy3D';
import type { GameWorld } from '../entities/GameWorld';
import { BeamSystem } from '../entities/BeamSystem';
import { BossCore } from '../entities/BossCore';
import { ParticleSystem3D } from '../entities/ParticleSystem3D';
import { Player3D } from '../entities/Player3D';
import { PowerUp3D, type PowerUpKind } from '../entities/PowerUp3D';
import { ProjectileHost, ProjectileSystem } from '../entities/ProjectileSystem';
import { RunnerEnemy } from '../entities/RunnerEnemy';
import { SniperEnemy } from '../entities/SniperEnemy';
import { TurretEnemy } from '../entities/TurretEnemy';
import { buildLevel, type LevelRuntime } from '../levels/LevelBuilder';
import { level1 } from '../levels/level1';
import type { EnemySpawnDef, LevelDef, Vec3 } from '../levels/types';
import { CrtOverlay } from '../ui/CrtOverlay';
import { Hud } from '../ui/Hud';
import { TouchControls } from '../ui/TouchControls';
import { ZONE_THEMES, type ZoneThemeId } from '../theme';

type GameState = 'title' | 'playing' | 'paused' | 'gameover' | 'cleared';

const DEG = Math.PI / 180;
const UP = new THREE.Vector3(0, 1, 0);
const NO_COLLIDERS: Collider[] = [];

export class Game implements GameWorld {
  readonly player = new Player3D();
  readonly sfx = new Sfx();
  readonly fx: ParticleSystem3D;
  readonly projectiles: ProjectileSystem;
  private readonly beams: BeamSystem;

  private readonly canvas: HTMLCanvasElement;
  private readonly gfx: Renderer3D;
  private readonly rig: CameraRig;
  private readonly input: Input;
  private readonly hud = new Hud();
  private readonly crt = new CrtOverlay();
  private readonly debug = new DebugRenderer3D();
  private readonly aim = new AimSolver();
  private readonly ambient: THREE.AmbientLight;
  private readonly sun: THREE.DirectionalLight;

  private level!: LevelRuntime;
  private levelDef: LevelDef = level1;
  private enemies: Enemy3D[] = [];
  private powerUps: PowerUp3D[] = [];
  /** The live defense core, or null before it spawns and after it is destroyed. */
  private boss: BossCore | null = null;
  /** Counts down after the core dies, so its explosion plays before the results screen. */
  private clearTimer = -1;
  /** On-screen controls, created only on touch devices. */
  private touch: TouchControls | null = null;
  private state: GameState = 'title';
  private lives: number = GAME.startLives;
  private score = 0;
  private godMode: boolean = GAME.startGodMode;
  private debugOn: boolean = DEBUG.startEnabled;
  private readonly checkpoint = new THREE.Vector3();
  private respawnTimer = -1;
  private zoneIndex = -1;
  private lastDeath = 'none';
  private elapsed = 0;
  private accumulator = 0;
  private lastFrameMs = 0;
  private fps = 0;
  private fpsFrames = 0;
  private fpsAccum = 0;
  private debugTextTimer = 0;

  private readonly tmpV = new THREE.Vector3();
  private readonly tmpMuzzle = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpCam = new THREE.Vector3();
  private readonly tmpEye = new THREE.Vector3();
  private readonly tmpProj = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.gfx = new Renderer3D(canvas);
    this.rig = new CameraRig(this.gfx.camera);
    this.input = new Input(canvas);
    this.fx = new ParticleSystem3D(this.gfx.scene);
    this.projectiles = new ProjectileSystem(this.gfx.scene);
    this.beams = new BeamSystem(this.gfx.scene);

    this.ambient = new THREE.AmbientLight(0xffffff, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.gfx.scene.add(this.ambient, this.sun, this.debug.group, this.player.group);

    this.wireInput();
    this.wireHud();
    this.loadLevel(this.levelDef);
    this.hud.setLives(this.lives);
    this.hud.setScore(this.score);
    this.setWeaponHud();
    this.hud.showTitle(true);
    this.hud.syncToggles(this.crt.enabled, this.debugOn);
    this.hud.setDebugVisible(this.debugOn);
    this.debug.setVisible(this.debugOn);
  }

  /** Solid colliders of the active level (GameWorld). */
  get colliders(): readonly Collider[] {
    return this.level ? this.level.colliders : NO_COLLIDERS;
  }

  start(): void {
    this.lastFrameMs = performance.now();
    requestAnimationFrame(this.frame);
  }

  /* ------------------------------------------------------------------ */
  /* Loop                                                                */
  /* ------------------------------------------------------------------ */

  private readonly frame = (nowMs: number): void => {
    const realDt = Math.min(GAME.maxFrameDt, Math.max(0, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    this.fpsAccum += realDt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }

    this.accumulator += realDt;
    let steps = 0;
    while (this.accumulator >= GAME.fixedStep && steps < 8) {
      this.step(GAME.fixedStep);
      this.accumulator -= GAME.fixedStep;
      steps++;
    }
    if (steps === 8) this.accumulator = 0;

    this.updateView(realDt);
    this.gfx.render();
    requestAnimationFrame(this.frame);
  };

  /** One fixed simulation step. */
  private step(dt: number): void {
    this.elapsed += dt;
    const inp = this.input;

    this.touch?.setVisible(this.state === 'playing');
    if (inp.wasPressed(CONTROLS.crt)) this.toggleCrt();
    if (inp.wasPressed(CONTROLS.debug)) this.toggleDebug();

    if (inp.wasPressed(CONTROLS.pause)) {
      if (this.state === 'playing') this.pause();
      else if (this.state === 'paused') this.resume();
    }
    if ((this.state === 'gameover' || this.state === 'cleared') && inp.wasPressed(CONTROLS.restart)) {
      this.restartLevel();
    }

    if (this.state === 'playing') {
      if (this.debugOn) this.handleDebugHotkeys();
      this.updatePlaying(dt);
    } else {
      inp.consumeMouse();
    }

    // Camera always follows (also while paused, so the frame stays stable).
    this.rig.update(dt, this.player.body.position, this.player.isCrouched, this.colliders);
    inp.endStep();
  }

  private updatePlaying(dt: number): void {
    if (this.clearTimer >= 0) {
      this.clearTimer -= dt;
      if (this.clearTimer < 0) this.showStageClear();
    }
    const m = this.input.consumeMouse();
    this.rig.look(m.dx, m.dy);

    if (this.respawnTimer >= 0) {
      this.respawnTimer -= dt;
      if (this.respawnTimer < 0) this.respawn();
    }

    if (this.player.alive) {
      this.player.update(dt, this.input, this.rig, this.colliders, this);
      this.afterPlayerMove();
    }

    // Aim every step: drives the fire direction, lock-on bracket and debug rays.
    this.aim.solve(this.gfx.camera, this.colliders, this.enemies);
    if (this.player.alive) this.handleFire();

    for (const e of this.enemies) if (e.alive) e.update(dt, this);
    this.enemies = this.enemies.filter((e) => {
      if (e.alive) return true;
      e.dispose();
      return false;
    });

    if (this.boss) this.hud.setBossBar(this.boss.hpFraction);
    for (const p of this.powerUps) if (p.alive) p.update(dt);
    this.powerUps = this.powerUps.filter((p) => {
      if (p.alive) return true;
      p.dispose();
      return false;
    });

    this.projectiles.update(dt, this.projectileHost());
    this.beams.update(dt);
    this.fx.update(dt);
    this.level.animate(dt, this.elapsed, this.fx);
  }

  /* ------------------------------------------------------------------ */
  /* World rules                                                         */
  /* ------------------------------------------------------------------ */

  private afterPlayerMove(): void {
    const p = this.player.body.position;
    this.updateZone();

    for (const t of this.level.triggers) {
      if (!t.box.containsPoint(p)) continue;
      if (t.def.checkpoint) this.setCheckpoint(t.def.checkpoint);
      if (!t.fired && t.def.spawns) {
        t.fired = true;
        for (const s of t.def.spawns) this.spawnEnemy(s);
      }
    }

    for (const k of this.level.killBoxes) {
      if (k.containsPoint(p)) {
        this.environmentalDeath('river');
        return;
      }
    }
    if (p.y < GAME.killPlaneY) this.environmentalDeath('fell');
  }

  /**
   * Falling into a river or off the map. Ignores i-frames (rolling or blinking must not
   * let you fall through the level). In god mode it simply returns you to the checkpoint.
   */
  private environmentalDeath(cause: string): void {
    if (this.godMode) {
      this.respawn();
      return;
    }
    this.killPlayer(cause, true);
  }

  private setCheckpoint(c: Vec3): void {
    if (this.checkpoint.x === c[0] && this.checkpoint.y === c[1] && this.checkpoint.z === c[2]) return;
    this.checkpoint.set(c[0], c[1], c[2]);
    this.sfx.play('checkpoint');
  }

  private spawnEnemy(spec: EnemySpawnDef): void {
    const at = new THREE.Vector3(spec.at[0], spec.at[1], spec.at[2]);
    if (spec.type === 'boss') {
      this.spawnBoss(at);
      return;
    }
    const enemy: Enemy3D = spec.type === 'runner'
      ? new RunnerEnemy(at)
      : spec.type === 'turret'
        ? new TurretEnemy(at, spec.yaw ?? 0)
        : new SniperEnemy(at, spec.yaw ?? 0);
    this.enemies.push(enemy);
    this.gfx.scene.add(enemy.group);
  }

  /** The defense core plus its two guard turrets, spawned together. */
  private spawnBoss(core: THREE.Vector3): void {
    const guards = BOSS.guardOffsets.map(([x, y, z]) => {
      const at = core.clone().add(new THREE.Vector3(x, y, z));
      return new TurretEnemy(at, 0);
    });
    const boss = new BossCore(core, guards);
    this.boss = boss;
    for (const e of [...guards, boss]) {
      this.enemies.push(e);
      this.gfx.scene.add(e.group);
    }
    this.hud.setBossBar(1);
    this.hud.showZone('DEFENSE CORE', GAME.zoneBannerSeconds);
  }

  private updateZone(): void {
    const z = this.player.body.position.z;
    const zones = this.levelDef.zones;
    const idx = zones.findIndex((zn) => z <= zn.fromZ && z >= zn.toZ);
    if (idx < 0 || idx === this.zoneIndex) return;
    this.zoneIndex = idx;
    this.applyTheme(zones[idx].theme);
    this.hud.showZone(zones[idx].name, GAME.zoneBannerSeconds);
  }

  private applyTheme(id: ZoneThemeId): void {
    const t = ZONE_THEMES[id];
    this.gfx.setFog(t.fogColor, t.fogDensity);
    this.gfx.setBackground(t.background);
    this.ambient.color.setHex(t.ambient.color);
    this.ambient.intensity = t.ambient.intensity;
    this.sun.color.setHex(t.sun.color);
    this.sun.intensity = t.sun.intensity;
    this.sun.position.set(t.sun.position[0], t.sun.position[1], t.sun.position[2]);
  }

  /** GameWorld: may the player take damage right now? */
  playerHurtable(): boolean {
    return this.player.alive && !this.player.invulnerable && !this.godMode && this.respawnTimer < 0;
  }

  /** GameWorld: an enemy body touched the player. */
  onPlayerTouched(sourceLabel: string): void {
    this.killPlayer(sourceLabel);
  }

  /** GameWorld: add camera shake. */
  shake(amount: number): void {
    this.rig.addTrauma(amount);
  }

  private killPlayer(cause: string, environmental = false): void {
    const hurtable = environmental
      ? this.player.alive && !this.godMode && this.respawnTimer < 0
      : this.playerHurtable();
    if (!hurtable) return;
    this.lastDeath = cause;
    this.player.kill();
    this.lives -= 1;
    this.hud.setLives(this.lives);
    this.hud.flashDamage();
    this.rig.addTrauma(CAMERA.shakeHurt);
    this.fx.explosion(this.player.centre(this.tmpV), 0.6);
    this.sfx.play('hurt');

    if (this.lives <= 0) {
      this.state = 'gameover';
      this.input.exitLock();
      this.hud.setGameOver(true, this.score);
      this.sfx.play('gameOver');
    } else {
      this.respawnTimer = GAME.respawnDelay;
    }
  }

  private respawn(): void {
    this.player.respawnAt(this.checkpoint, GAME.respawnInvulnerability);
    this.rig.snapTo(this.player.body.position, false);
    this.projectiles.clear();
    this.setWeaponHud();
  }

  private loadLevel(def: LevelDef): void {
    this.level?.dispose();
    for (const e of this.enemies) e.dispose();
    this.enemies = [];
    for (const p of this.powerUps) p.dispose();
    this.powerUps = [];
    this.boss = null;
    this.clearTimer = -1;
    this.hud.setBossBar(null);
    this.projectiles.clear();
    this.beams.clear();
    this.fx.clear();

    this.levelDef = def;
    this.level = buildLevel(def, this.gfx.scene);
    this.checkpoint.set(def.spawn[0], def.spawn[1], def.spawn[2]);
    this.respawnTimer = -1;
    for (const s of this.level.staticEnemies) this.spawnEnemy(s);
    for (const pu of def.powerUps) {
      const capsule = new PowerUp3D(pu.type, new THREE.Vector3(pu.at[0], pu.at[1], pu.at[2]));
      this.powerUps.push(capsule);
      this.gfx.scene.add(capsule.group);
    }

    this.player.respawnAt(this.checkpoint, GAME.respawnInvulnerability);
    this.zoneIndex = -1;
    this.updateZone();
    this.rig.snapTo(this.player.body.position, false);
  }

  private restartLevel(): void {
    this.lives = GAME.startLives;
    this.score = 0;
    this.hud.setLives(this.lives);
    this.hud.setScore(this.score);
    this.hud.setGameOver(false);
    this.hud.setStageClear(false);
    this.loadLevel(this.levelDef);
    this.setWeaponHud();
    this.state = 'title';
    this.hud.setPause(false);
    this.hud.showTitle(true);
    this.input.exitLock();
  }

  /* ------------------------------------------------------------------ */
  /* Combat                                                              */
  /* ------------------------------------------------------------------ */

  private handleFire(): void {
    const w = WEAPONS[this.player.weapon];
    const wantsFire = w.automatic ? this.input.mouseDown(MOUSE.fire) : this.input.mouseWasPressed(MOUSE.fire);
    if (!wantsFire || !this.player.canFire()) return;
    this.player.startCooldown();

    const muzzle = this.player.muzzle(this.tmpMuzzle);
    const camDir = this.gfx.camera.getWorldDirection(this.tmpCam);
    const baseDir = this.tmpDir.copy(this.aim.result.point).sub(muzzle);
    if (baseDir.lengthSq() < 0.01 || baseDir.dot(camDir) <= 0) baseDir.copy(camDir);
    baseDir.normalize();

    if (w.style === 'beam') {
      this.fireBeam(w.damage, w.range ?? 100, muzzle, baseDir);
      this.rig.addTrauma(w.shake);
      return;
    }

    const n = w.pelletCount;
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : i / (n - 1) - 0.5;
      const dir = baseDir.clone().applyAxisAngle(UP, t * w.fanAngleDeg * DEG);
      this.projectiles.spawn({
        owner: 'player',
        style: w.style,
        origin: muzzle.clone(),
        dir,
        speed: w.speed,
        life: w.life,
        damage: w.damage,
      });
    }
    this.fx.muzzleFlash(muzzle, baseDir);
    this.sfx.play(w.id === 'rifle' ? 'shotRifle' : 'shotSpread');
    this.rig.addTrauma(w.shake);
  }

  /**
   * Laser: an instant piercing hitscan. It damages every live enemy along the ray
   * until the first solid wall, and draws a short glowing trail.
   */
  private fireBeam(damage: number, range: number, muzzle: THREE.Vector3, dir: THREE.Vector3): void {
    const wall = raycastSolids(muzzle, dir, range, this.colliders);
    const limit = wall ? wall.distance : range;
    const end = muzzle.clone().addScaledVector(dir, limit);

    const hits: Array<{ enemy: Enemy3D; t: number }> = [];
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const t = rayBox(muzzle, dir, limit, e.hitbox);
      if (t !== null) hits.push({ enemy: e, t });
    }
    hits.sort((a, b) => a.t - b.t);
    for (const h of hits) {
      if (!h.enemy.alive) continue;
      const point = muzzle.clone().addScaledVector(dir, h.t);
      this.onEnemyHit(h.enemy, point, damage);
    }

    this.beams.fire(muzzle, end);
    this.fx.muzzleFlash(muzzle, dir);
    this.sfx.play('shotSpread');
  }

  /** Player bullet hit a power-up capsule: unlock its weapon. */
  private collectPowerUp(kind: PowerUpKind, point: THREE.Vector3, capsule: PowerUp3D): void {
    capsule.collect();
    this.setWeapon(kind);
    this.fx.explosion(point, 0.4);
    this.sfx.play('pickup');
    const s = this.worldToScreen(point);
    if (s) this.hud.popup(WEAPONS[kind].label, s.x, s.y);
  }

  private projectileHost(): ProjectileHost {
    return {
      colliders: this.colliders,
      enemies: this.enemies,
      powerUps: this.powerUps,
      playerHitbox: this.playerHurtable() ? this.player.hitbox : null,
      onPowerUpImpact: (capsule, point) => this.collectPowerUp(capsule.kind, point, capsule),
      onSolidImpact: (point, normal, owner) => {
        this.fx.sparks(point, normal, owner === 'player' ? 5 : 3);
        if (owner === 'player') this.sfx.play('impactMetal');
      },
      onEnemyImpact: (enemy, point, damage) => this.onEnemyHit(enemy, point, damage),
      onPlayerImpact: () => this.killPlayer('bullet'),
    };
  }

  private onEnemyHit(enemy: Enemy3D, point: THREE.Vector3, damage: number): void {
    const result = enemy.takeDamage(damage, point);
    if (result === 'killed') {
      this.killEnemy(enemy);
    } else if (result === 'blocked') {
      this.fx.sparks(point, null, 7);
      this.sfx.play('impactMetal');
    } else {
      this.fx.flashBlob(point, 0xffe14d, 0.3, 0.08);
      this.sfx.play('impactFlesh');
    }
  }

  private killEnemy(enemy: Enemy3D): void {
    this.score += enemy.score;
    this.hud.setScore(this.score);
    const centre = enemy.hitbox.getCenter(this.tmpV);
    const big = enemy instanceof BossCore;
    this.fx.explosion(centre, big ? 2.5 : enemy instanceof TurretEnemy ? 1.5 : 1);
    this.sfx.play('explode');
    this.rig.addTrauma(big ? CAMERA.shakeExplosion * 2 : CAMERA.shakeExplosion);
    const s = this.worldToScreen(centre);
    if (s) this.hud.popup(`+${enemy.score}`, s.x, s.y);

    if (enemy === this.boss) {
      this.boss = null;
      this.hud.setBossBar(null);
      this.clearTimer = BOSS.clearDelay;
    }
  }

  /** Stop the action and show the results screen. */
  private showStageClear(): void {
    this.clearTimer = -1;
    this.state = 'cleared';
    this.input.exitLock();
    this.hud.setStageClear(true, this.score);
    this.sfx.play('checkpoint');
  }

  /* ------------------------------------------------------------------ */
  /* State machine                                                       */
  /* ------------------------------------------------------------------ */

  private pause(): void {
    this.state = 'paused';
    this.hud.setPause(true);
    this.input.exitLock();
  }

  private resume(): void {
    this.sfx.unlock();
    // Touch devices have no Pointer Lock, so start play directly.
    if (this.input.touchMode) this.enterPlay();
    else this.input.requestLock();
  }

  private enterPlay(): void {
    this.state = 'playing';
    this.hud.setPause(false);
    this.hud.showTitle(false);
  }

  private setWeapon(id: WeaponId): void {
    this.player.setWeapon(id);
    this.setWeaponHud();
  }

  private setWeaponHud(): void {
    const w = WEAPONS[this.player.weapon];
    this.hud.setWeapon(w.label, w.badge);
  }

  private toggleCrt(): void {
    this.crt.toggle();
    this.hud.syncToggles(this.crt.enabled, this.debugOn);
  }

  private toggleDebug(): void {
    this.debugOn = !this.debugOn;
    this.debug.setVisible(this.debugOn);
    this.hud.setDebugVisible(this.debugOn);
    this.hud.syncToggles(this.crt.enabled, this.debugOn);
  }

  private handleDebugHotkeys(): void {
    if (this.input.wasPressed(CONTROLS.godMode)) this.godMode = !this.godMode;
    if (this.input.wasPressed(CONTROLS.weapon1)) this.setWeapon('rifle');
    if (this.input.wasPressed(CONTROLS.weapon2)) this.setWeapon('spread');
    if (this.input.wasPressed(CONTROLS.weapon3)) this.setWeapon('machine');
    if (this.input.wasPressed(CONTROLS.weapon4)) this.setWeapon('laser');
  }

  private wireInput(): void {
    this.input.onLockChange = (locked) => {
      if (locked) {
        if (this.state === 'title' || this.state === 'paused') {
          this.state = 'playing';
          this.hud.setPause(false);
          this.hud.showTitle(false);
        }
      } else if (this.state === 'playing') {
        this.pause();
      }
    };
    this.input.onKeyDown = () => this.sfx.unlock();
    if (this.input.touchMode) {
      this.touch = new TouchControls(this.input, () => this.sfx.unlock());
    }
  }

  private wireHud(): void {
    this.hud.onResume = () => this.resume();
    this.hud.onTitleClick = () => this.resume();
    this.hud.onRestart = () => this.restartLevel();
    this.hud.onCrtToggle = () => this.toggleCrt();
    this.hud.onDebugToggle = () => this.toggleDebug();
  }

  /* ------------------------------------------------------------------ */
  /* View: crosshair bracket, debug overlay                              */
  /* ------------------------------------------------------------------ */

  private worldToScreen(p: THREE.Vector3): { x: number; y: number } | null {
    const cam = this.gfx.camera;
    const camPos = cam.getWorldPosition(this.tmpEye);
    const camDir = cam.getWorldDirection(this.tmpCam);
    if (this.tmpProj.copy(p).sub(camPos).dot(camDir) <= 0) return null;
    this.tmpProj.copy(p).project(cam);
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: rect.left + ((this.tmpProj.x + 1) / 2) * rect.width,
      y: rect.top + ((1 - this.tmpProj.y) / 2) * rect.height,
    };
  }

  private updateView(dt: number): void {
    const locked = this.aim.result.locked;
    if (locked && this.state === 'playing' && AIM_ASSIST.enabled) {
      const c = locked.hitbox.getCenter(this.tmpV);
      const s = this.worldToScreen(c);
      if (s) this.hud.setLockBracket(true, s.x, s.y);
      else this.hud.setLockBracket(false);
    } else {
      this.hud.setLockBracket(false);
    }

    if (this.debugOn) {
      this.drawDebug();
      this.debugTextTimer -= dt;
      if (this.debugTextTimer <= 0) {
        this.hud.setDebugText(this.debugText());
        this.debugTextTimer = 0.2;
      }
    }
  }

  private drawDebug(): void {
    const d = this.debug;
    const C = DEBUG.colors;
    d.begin();

    if (DEBUG.showLevelColliders) {
      for (const c of this.level.colliders) if (c.solid) d.box(c.box.min, c.box.max, C.levelCollider);
    }
    for (const k of this.level.killBoxes) d.box(k.min, k.max, C.killVolume);
    if (DEBUG.showTriggers) {
      for (const t of this.level.triggers) d.box(t.box.min, t.box.max, t.fired ? 0x335544 : C.trigger);
    }
    if (DEBUG.showCheckpoints) d.ring(this.checkpoint, 0.8, 0x00ff66);

    if (this.player.alive) {
      d.box(this.player.hitbox.min, this.player.hitbox.max, this.player.invulnerable ? C.playerIFrames : C.playerBox);
    }

    for (const e of this.enemies) {
      if (!e.alive) continue;
      d.box(e.hitbox.min, e.hitbox.max, C.enemyBox);
      if (DEBUG.showAggroRings) {
        if (e instanceof RunnerEnemy) d.ring(e.group.position, RUNNER.aggroRadius, C.aggroRing);
        if (e instanceof TurretEnemy) d.ring(e.group.position, TURRET.detectRange, C.aggroRing);
        if (e instanceof SniperEnemy) d.ring(e.group.position, SNIPER.detectRange, C.aggroRing);
      }
    }

    for (const pu of this.powerUps) {
      if (pu.alive) d.box(pu.hitbox.min, pu.hitbox.max, C.projectile);
    }

    this.projectiles.forEachPosition((p) => {
      d.box(
        this.tmpV.copy(p).subScalar(0.12),
        this.tmpMuzzle.copy(p).addScalar(0.12),
        C.projectile,
      );
    });

    const eye = this.gfx.camera.getWorldPosition(this.tmpEye);
    const camDir = this.gfx.camera.getWorldDirection(this.tmpCam);
    if (DEBUG.showAimRays) {
      d.line(eye, this.aim.result.rawPoint, C.aimRay);
      if (this.aim.result.locked) {
        const muzzle = this.player.muzzle(this.tmpMuzzle);
        d.line(muzzle, this.aim.result.point, C.muzzleLine);
      }
    }
    if (DEBUG.showAssistCone && AIM_ASSIST.enabled) {
      d.cone(eye, camDir, AIM_ASSIST.maxRange * 0.4, AIM_ASSIST.coneAngleDeg * DEG, this.aim.result.locked ? C.assistCone : 0x335544);
    }

    d.end();
  }

  private debugText(): string {
    const p = this.player.body.position;
    const locked = this.aim.result.locked;
    const lock = locked ? `${locked.label}#${locked.id}` : 'none';
    const w = WEAPONS[this.player.weapon];
    return [
      `FPS ${this.fps}   ENT ${this.enemies.length}   PROJ ${this.projectiles.count}   FX ${this.fx.particleCount}`,
      `POS  x ${p.x.toFixed(2)}  y ${p.y.toFixed(2)}  z ${p.z.toFixed(2)}`,
      `STATE ${this.state}  WEAPON ${w.label}  GROUND ${this.player.isGrounded ? 'Y' : 'N'}  CROUCH ${this.player.isCrouched ? 'Y' : 'N'}`,
      `AIM ASSIST ${AIM_ASSIST.enabled ? 'on' : 'off'}  LOCK ${lock}`,
      `GOD ${this.godMode ? 'ON' : 'off'}  LIVES ${this.lives}  SCORE ${this.score}  LAST DEATH ${this.lastDeath}`,
      `POWER-UPS LEFT ${this.powerUps.length}`,
      '[`] debug  [G] god  [1-4] weapon  [V] CRT  [P] pause  [R] restart',
    ].join('\n');
  }
}
