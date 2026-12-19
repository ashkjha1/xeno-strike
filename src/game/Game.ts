/**
 * Game.ts — orchestrates the run: fixed-step simulation, render loop, state machine
 * (title / playing / paused / gameover), spawning, combat resolution, HUD and debug.
 *
 * The simulation runs on a fixed step (config GAME.fixedStep); rendering runs every
 * animation frame. The 3D loop never depends on the UI overlay.
 */
import * as THREE from 'three';
import { Sfx } from '../audio/Sfx';
import { AIM_ASSIST, PLAYER, BOSS, SKY_BOSS, CAMERA, CONTROLS, DEBUG, DIFFICULTY, FEEL, GAME, MOUSE, RUNNER, SNIPER, TURRET, type DifficultyDef } from '../config';
import { AimSolver } from '../engine/AimSolver';
import { CameraRig } from '../engine/CameraRig';
import { type Collider, raycastSolids } from '../engine/Collision';
import { DebugRenderer3D } from '../engine/DebugRenderer3D';
import { Input } from '../engine/Input';
import { Renderer3D } from '../engine/Renderer';
import { Settings } from '../engine/Settings';
import type { Enemy3D } from '../entities/Enemy3D';
import type { GameWorld } from '../entities/GameWorld';
import { BossCore } from '../entities/BossCore';
import { DroneEnemy } from '../entities/DroneEnemy';
import { GunshipEnemy } from '../entities/GunshipEnemy';
import { SkyBossEnemy } from '../entities/SkyBossEnemy';
import { ParticleSystem3D } from '../entities/ParticleSystem3D';
import { Player3D } from '../entities/Player3D';
import { PowerUp3D, type PowerUpKind } from '../entities/PowerUp3D';
import { ProjectileHost, ProjectileSystem } from '../entities/ProjectileSystem';
import { RunnerEnemy } from '../entities/RunnerEnemy';
import { SniperEnemy } from '../entities/SniperEnemy';
import { TurretEnemy } from '../entities/TurretEnemy';
import { buildLevel, type LevelRuntime } from '../levels/LevelBuilder';
import { LEVELS } from '../levels';
import type { EnemySpawnDef, LevelDef, Vec3 } from '../levels/types';
import { CrtOverlay } from '../ui/CrtOverlay';
import { EnemyBars } from '../ui/EnemyBars';
import { Hud } from '../ui/Hud';
import { TouchControls } from '../ui/TouchControls';
import { ZONE_THEMES, type ZoneThemeId } from '../theme';

type GameState = 'title' | 'playing' | 'paused' | 'gameover' | 'cleared';

const DEG = Math.PI / 180;
const UP = new THREE.Vector3(0, 1, 0);
const NO_COLLIDERS: Collider[] = [];

/** Mark opaque meshes as shadow casters/receivers. */
export function enableShadows(obj: THREE.Object3D): void {
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = m.material as THREE.Material;
    if (mat.transparent || mat.blending === THREE.AdditiveBlending) return;
    if (m.userData.noShadow) {
      m.receiveShadow = true;
      return;
    }
    m.castShadow = true;
    m.receiveShadow = true;
  });
}

export class Game implements GameWorld {
  readonly player = new Player3D();
  readonly sfx = new Sfx();
  diff: DifficultyDef = DIFFICULTY[Settings.difficulty];
  readonly fx: ParticleSystem3D;
  /** Z where the current stage ends. */
  get stageEndZ(): number {
    return this.levelDef.endZ;
  }
  readonly projectiles: ProjectileSystem;

  private readonly canvas: HTMLCanvasElement;
  private readonly gfx: Renderer3D;
  private readonly rig: CameraRig;
  private readonly input: Input;
  private readonly hud = new Hud();
  private readonly crt = new CrtOverlay();
  private readonly debug = new DebugRenderer3D();
  private readonly aim = new AimSolver();
  private readonly ambient: THREE.HemisphereLight;
  private readonly sun: THREE.DirectionalLight;

  private level!: LevelRuntime;
  private stageIndex = 0;
  private levelDef: LevelDef = LEVELS[0];
  private stageStartScore = 0;
  private nextExtraLife: number = FEEL.extraLifeEvery;
  private combo = 0;
  private comboTimer = 0;
  private hitStop = 0;
  private enemies: Enemy3D[] = [];
  private powerUps: PowerUp3D[] = [];
  /** The live defense core, or null before it spawns and after it is destroyed. */
  private readonly tmpFwdUi = new THREE.Vector3();
  private readonly tmpRgtUi = new THREE.Vector3();
  private readonly tmpBar = new THREE.Vector3();
  private readonly enemyBars = new EnemyBars(document.getElementById('ebars') as HTMLElement);
  private introPending = false;
  private zoneThemeId: ZoneThemeId = 'jungle';
  private moteTimer = 0;
  private boss: (Enemy3D & { hpFraction: number }) | null = null;
  /** Counts down after the core dies, so its explosion plays before the results screen. */
  private clearTimer = -1;
  /** On-screen controls, created only on touch devices. */
  private touch: TouchControls | null = null;
  private state: GameState = 'title';
  private lives: number = DIFFICULTY[Settings.difficulty].lives;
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
  private nextFrameMs = 0;
  private fpsFrames = 0;
  private fpsAccum = 0;
  private debugTextTimer = 0;

  private readonly sunOffset = new THREE.Vector3(-30, 60, 20);
  private readonly tmpV = new THREE.Vector3();
  private readonly tmpMuzzle = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpCam = new THREE.Vector3();
  private readonly tmpEye = new THREE.Vector3();
  private readonly tmpProj = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.gfx = new Renderer3D(canvas, Settings.quality);
    this.rig = new CameraRig(this.gfx.camera);
    this.input = new Input(canvas);
    this.fx = new ParticleSystem3D(this.gfx.scene);
    this.projectiles = new ProjectileSystem(this.gfx.scene);
    this.projectiles.enemySpeedScale = this.diff.shotSpeed;

    this.ambient = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.gfx.setSun(this.sun);
    this.gfx.scene.add(this.ambient, this.sun, this.sun.target, this.debug.group, this.player.group);
    enableShadows(this.player.group);

    this.wireInput();
    this.wireHud();
    this.applyTouchLayout();
    Settings.subscribe((key) => {
      if (key === 'fov') this.gfx.resize();
      if (key === 'weapon') {
        this.player.setWeapon(Settings.weapon, 0);
        this.setWeaponHud();
      }
      if (key === 'touchScale' || key === 'touchOpacity' || key === 'leftHanded') this.applyTouchLayout();
    });
    this.player.setWeapon(Settings.weapon, 0);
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
    // Frame cap: skip display refreshes until the next 1/maxFps slot is due (1 ms jitter allowance).
    const interval = 1000 / GAME.maxFps;
    if (nowMs < this.nextFrameMs - 1) {
      requestAnimationFrame(this.frame);
      return;
    }
    this.nextFrameMs = nowMs - this.nextFrameMs > interval * 3 ? nowMs + interval : this.nextFrameMs + interval;
    const realDt = Math.min(GAME.maxFrameDt, Math.max(0, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    this.fpsAccum += realDt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsAccum);
      this.hud.setFps(this.fps);
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }

    let simDt = realDt;
    if (this.hitStop > 0) {
      this.hitStop -= realDt;
      simDt = realDt * FEEL.hitStopScale;
    }
    this.accumulator += simDt;
    let steps = 0;
    while (this.accumulator >= GAME.fixedStep && steps < 8) {
      this.step(GAME.fixedStep);
      this.accumulator -= GAME.fixedStep;
      steps++;
    }
    if (steps === 8) this.accumulator = 0;

    this.updateView(realDt);
    this.followSun();
    this.gfx.render(realDt);
    requestAnimationFrame(this.frame);
  };

  /** One fixed simulation step. */
  private step(dt: number): void {
    this.elapsed += dt;
    const inp = this.input;

    this.touch?.setVisible(this.state === 'playing');
    if (inp.wasPressed(CONTROLS.crt)) this.toggleCrt();
    if (inp.wasPressed(CONTROLS.fullscreen)) this.toggleFullscreen();
    if (inp.wasPressed(CONTROLS.debug)) this.toggleDebug();

    if (inp.wasPressed(CONTROLS.pause)) {
      if (this.state === 'playing') this.pause();
      else if (this.state === 'paused') this.resume();
    }
    if ((this.state === 'gameover' || this.state === 'cleared') && inp.wasPressed(CONTROLS.restart)) {
      this.onRestartKey();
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
    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
      this.refreshCombo();
    }
    this.hud.setRoll(this.player.rollCharge);
    this.hud.setHealth(this.player.health, PLAYER.maxHealth);
    this.hud.setProgress(this.stageProgress());
    const m = this.input.consumeMouse();
    this.rig.look(m.dx, m.dy);

    if (this.respawnTimer >= 0) {
      this.respawnTimer -= dt;
      if (this.respawnTimer < 0) this.respawn();
    }

    if (this.player.alive) {
      this.player.update(dt, this.input, this.rig, this.colliders, this);
      this.afterPlayerMove();
      this.checkHazards();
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
    this.collectWalkOverPacks();
    this.powerUps = this.powerUps.filter((p) => {
      if (p.alive) return true;
      p.dispose();
      return false;
    });

    this.projectiles.update(dt, this.projectileHost());
    this.fx.update(dt);
    this.spawnMotes(dt);
    this.level.animate(dt, this.elapsed, this.fx);
  }

  /* ------------------------------------------------------------------ */
  /* World rules                                                         */
  /* ------------------------------------------------------------------ */

  /** Fireflies in the jungle, dust in the base, wind-blown specks on the sky bridge. */
  private spawnMotes(dt: number): void {
    this.moteTimer -= dt;
    if (this.moteTimer > 0 || !this.player.alive) return;
    this.moteTimer = Settings.quality === 'high' ? 0.09 : 0.22;
    const p = this.player.body.position;
    const a = Math.random() * Math.PI * 2;
    const r = 3 + Math.random() * 14;
    const at = this.tmpV.set(p.x + Math.cos(a) * r, p.y + 0.4 + Math.random() * 3.5, p.z + Math.sin(a) * r);
    if (this.zoneThemeId === 'jungle') this.fx.mote(at, 0xe8ff7a, 0.07, 3 + Math.random() * 2);
    else if (this.zoneThemeId === 'base') this.fx.mote(at, 0xd8d2c4, 0.05, 3);
    else this.fx.mote(at, 0xfff0d8, 0.06, 2.5);
  }

  /** Steam vents: one hit per burst when the player stands on an active vent. */
  private checkHazards(): void {
    const pp = this.player.body.position;
    for (const h of this.level.hazards) {
      if (h.state(this.elapsed) !== 'burst') continue;
      const cycle = h.cycle(this.elapsed);
      if (h.hitCycle === cycle) continue;
      if (Math.hypot(pp.x - h.pos.x, pp.z - h.pos.z) < h.def.radius && Math.abs(pp.y - h.pos.y) < 1.5 && this.playerHurtable()) {
        h.hitCycle = cycle;
        this.damagePlayer(h.def.damage, 'steam', h.pos);
      }
    }
  }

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
    this.killPlayer(cause);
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
    if (spec.type === 'skyboss') {
      this.spawnSkyBoss(at);
      return;
    }
    this.addEnemy(this.makeEnemy(spec.type, at, spec.yaw ?? 0));
  }

  private makeEnemy(type: EnemySpawnDef['type'], at: THREE.Vector3, yaw = 0): Enemy3D {
    switch (type) {
      case 'runner': return new RunnerEnemy(at);
      case 'turret': return new TurretEnemy(at, yaw);
      case 'sniper': return new SniperEnemy(at, yaw);
      case 'drone': return new DroneEnemy(at);
      case 'gunship': return new GunshipEnemy(at);
      default: throw new Error(`Unsupported enemy type ${type}`);
    }
  }

  private addEnemy(enemy: Enemy3D): void {
    this.enemies.push(enemy);
    enableShadows(enemy.group);
    this.gfx.scene.add(enemy.group);
  }

  /** GameWorld: spawn a flyer (the carrier launches drones through this). */
  spawnFlyer(type: 'drone' | 'gunship', at: { x: number; y: number; z: number }): Enemy3D {
    const enemy = this.makeEnemy(type, new THREE.Vector3(at.x, at.y, at.z));
    this.addEnemy(enemy);
    return enemy;
  }

  /** The Sky Carrier plus its two hardpoint turrets. */
  private spawnSkyBoss(core: THREE.Vector3): void {
    const guards = SKY_BOSS.guardOffsets.map(([x, y, z]) => new TurretEnemy(core.clone().add(new THREE.Vector3(x, y, z)), 0));
    const boss = new SkyBossEnemy(core, guards);
    this.boss = boss;
    for (const e of [...guards, boss]) this.addEnemy(e);
    this.hud.setBossBar(1, this.levelDef.bossLabel);
    this.hud.showZone(this.levelDef.bossLabel, GAME.zoneBannerSeconds);
  }

  /** The defense core plus its two guard turrets, spawned together. */
  private spawnBoss(core: THREE.Vector3): void {
    const guards = BOSS.guardOffsets.map(([x, y, z]) => {
      const at = core.clone().add(new THREE.Vector3(x, y, z));
      return new TurretEnemy(at, 0);
    });
    const boss = new BossCore(core, guards);
    this.boss = boss;
    for (const e of [...guards, boss]) this.addEnemy(e);
    this.hud.setBossBar(1, this.levelDef.bossLabel);
    this.hud.showZone(this.levelDef.bossLabel, GAME.zoneBannerSeconds);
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
    this.ambient.groundColor.setHex(t.hemiGround);
    this.ambient.intensity = t.ambient.intensity;
    this.sun.color.setHex(t.sun.color);
    this.sun.intensity = t.sun.intensity;
    this.sunOffset.set(t.sun.position[0], t.sun.position[1], t.sun.position[2]).normalize().multiplyScalar(80);
    this.gfx.setSky(t.skyTop, t.skyHorizon, t.sun.color, t.sun.position);
    this.gfx.setZoneLook(id === 'sky', t.grade);
    this.zoneThemeId = id;
  }

  /** Keep the shadow-casting sun centred on the player so shadows stay sharp. */
  private followSun(): void {
    const p = this.player.body.position;
    this.sun.target.position.copy(p);
    this.sun.position.copy(p).add(this.sunOffset);
    this.sun.target.updateMatrixWorld();
  }

  /** GameWorld: may the player take damage right now? */
  playerHurtable(): boolean {
    return this.player.alive && !this.player.invulnerable && !this.godMode && this.respawnTimer < 0;
  }

  /** GameWorld: an enemy body touched the player. */
  onPlayerTouched(sourceLabel: string, damage: number, from?: THREE.Vector3): void {
    this.damagePlayer(damage, sourceLabel, from);
  }

  /** GameWorld: add camera shake. */
  shake(amount: number): void {
    this.rig.addTrauma(amount);
  }

  /** Apply enemy damage (scaled by difficulty). Shield absorbs the whole hit; 0 HP costs a life. */
  private damagePlayer(amount: number, cause: string, from?: THREE.Vector3): void {
    if (!this.playerHurtable()) return;
    const absorbed = this.player.shield;
    if (from) this.hud.addHitIndicator(from.x, from.z, absorbed ? 15 : amount * this.diff.damage, absorbed ? 'shield' : 'hit');
    if (this.player.shield) {
      this.player.shield = false;
      this.hud.setShield(false);
      this.player.grantInvulnerability(FEEL.shieldInvuln);
      this.fx.explosion(this.player.centre(this.tmpV), 0.5);
      this.hud.flashDamage();
      this.rig.addTrauma(CAMERA.shakeHurt * 0.6);
      this.sfx.play('pickup');
      return;
    }
    const dmg = Math.max(1, Math.round(amount * this.diff.damage));
    this.player.health = Math.max(0, this.player.health - dmg);
    this.combo = 0;
    this.hud.setCombo(1, 0);
    this.hud.setHealth(this.player.health, PLAYER.maxHealth);
    this.hud.flashDamage();
    this.rig.addTrauma(CAMERA.shakeHurt * Math.min(1, Math.max(0.35, dmg / 30)));
    this.sfx.play('hurt');
    if (this.player.health <= 0) this.loseLife(cause);
    else this.player.grantInvulnerability(PLAYER.hitInvuln);
  }

  /** Instant death (river, fall). Ignores shield, health and i-frames, not god mode. */
  private killPlayer(cause: string): void {
    if (!(this.player.alive && !this.godMode && this.respawnTimer < 0)) return;
    this.player.health = 0;
    this.hud.setHealth(0, PLAYER.maxHealth);
    this.loseLife(cause);
  }

  private loseLife(cause: string): void {
    this.lastDeath = cause;
    this.player.kill();
    this.player.downgradeWeapon();
    this.lives -= 1;
    this.hud.setLives(this.lives);
    this.hud.flashDamage();
    this.rig.addTrauma(CAMERA.shakeHurt);
    this.fx.explosion(this.player.centre(this.tmpV), 0.6);
    this.sfx.play('hurt');

    if (this.lives <= 0) {
      this.state = 'gameover';
      Settings.submitScore(Settings.difficulty, this.score);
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
    this.hud.setShield(false);
    this.setWeaponHud();
  }

  private loadLevel(def: LevelDef): void {
    this.level?.dispose();
    for (const e of this.enemies) e.dispose();
    this.enemies = [];
    this.enemyBars.clear();
    for (const p of this.powerUps) p.dispose();
    this.powerUps = [];
    this.boss = null;
    this.clearTimer = -1;
    this.hud.setBossBar(null);
    this.projectiles.clear();
    this.fx.clear();

    this.levelDef = def;
    this.hud.setProgressMarks(
      def.triggers.filter((t) => t.checkpoint).map((t) => (def.spawn[2] - (t.checkpoint as Vec3)[2]) / (def.spawn[2] - def.endZ)),
    );
    this.introPending = true;
    this.level = buildLevel(def, this.gfx.scene);
    enableShadows(this.level.root);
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

  /** Enter / the results button: continue to the next stage, or start over after the last. */
  private onRestartKey(): void {
    if (this.state === 'cleared' && this.stageIndex < LEVELS.length - 1) this.nextStage();
    else if (this.state === 'cleared') this.restartLevel(true);
    else this.restartLevel(false);
  }

  private setDifficulty(d: keyof typeof DIFFICULTY): void {
    this.diff = DIFFICULTY[d];
    this.projectiles.enemySpeedScale = this.diff.shotSpeed;
    if (this.state === 'title') {
      this.lives = this.diff.lives;
      this.hud.setLives(this.lives);
    }
  }

  /** Load the following stage, keep score and lives, and drop into the pause card to resume. */
  private nextStage(): void {
    this.stageIndex += 1;
    this.stageStartScore = this.score;
    this.hud.setStageClear(false);
    this.loadLevel(LEVELS[this.stageIndex]);
    this.state = 'paused';
    this.hud.setPause(true);
    this.input.exitLock();
  }

  private restartLevel(full = false): void {
    this.lives = this.diff.lives;
    if (full) {
      this.stageIndex = 0;
      this.stageStartScore = 0;
    }
    this.score = this.stageStartScore;
    this.nextExtraLife = (Math.floor(this.score / FEEL.extraLifeEvery) + 1) * FEEL.extraLifeEvery;
    this.combo = 0;
    this.hud.setCombo(1, 0);
    this.hud.setLives(this.lives);
    this.hud.setScore(this.score);
    this.hud.setGameOver(false);
    this.hud.setStageClear(false);
    this.player.setWeapon(Settings.weapon, 0);
    this.loadLevel(LEVELS[this.stageIndex]);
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
    const w = this.player.stats;
    if (!this.input.mouseDown(MOUSE.fire) || !this.player.canFire()) return;
    this.player.startCooldown();

    const muzzle = this.player.muzzle(this.tmpMuzzle);
    const camDir = this.gfx.camera.getWorldDirection(this.tmpCam);
    const target = this.tmpDir.copy(this.aim.result.point);
    if (w.gravity > 0) {
      // Lift the aim point by the drop over the flight time so arrows land on the crosshair.
      const t = muzzle.distanceTo(target) / w.speed;
      target.y += 0.5 * w.gravity * t * t;
    }
    const baseDir = this.tmpDir.sub(muzzle);
    if (baseDir.lengthSq() < 0.01 || baseDir.dot(camDir) <= 0) baseDir.copy(camDir);
    baseDir.normalize();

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
        pierce: w.pierce,
        gravity: w.gravity,
      });
    }
    if (w.line === 'pistol') this.fx.muzzleFlash(muzzle, baseDir);
    this.sfx.play(w.line === 'pistol' ? 'shotPistol' : w.line === 'bow' ? 'shotBow' : 'shotCrossbow');
    this.rig.addTrauma(w.shake);
  }

  /** Player bullet hit a power-up capsule: unlock its weapon or apply its pickup. */
  private collectPowerUp(kind: PowerUpKind, point: THREE.Vector3, capsule: PowerUp3D): void {
    capsule.collect();
    this.fx.explosion(point, 0.4);
    this.sfx.play('pickup');
    let label: string;
    if (kind === 'shield') {
      this.player.shield = true;
      this.hud.setShield(true);
      label = 'SHIELD';
    } else if (kind === 'health') {
      this.healPlayer(point);
      return;
    } else if (kind === 'life') {
      this.lives += 1;
      this.hud.setLives(this.lives);
      label = '1UP';
    } else if (this.player.upgradeWeapon()) {
      this.setWeaponHud();
      label = `${this.player.stats.label}!`;
    } else {
      this.addScore(1000);
      label = 'MAX +1000';
    }
    const s = this.worldToScreen(point);
    if (s) this.hud.popup(label, s.x, s.y);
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
      onPlayerImpact: (_p, damage, from) => this.damagePlayer(damage, 'bullet', from),
    };
  }

  private onEnemyHit(enemy: Enemy3D, point: THREE.Vector3, damage: number): void {
    if (!enemy.maxHp) enemy.maxHp = enemy.hitPoints;
    enemy.lastHitAt = this.elapsed;
    const result = enemy.takeDamage(damage, point);
    if (result !== 'blocked') this.hud.showHitMarker(result === 'killed');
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
    this.combo += 1;
    this.comboTimer = FEEL.comboWindow;
    const mult = this.comboMultiplier();
    const points = enemy.score * mult;
    this.addScore(points);
    this.refreshCombo();
    const centre = enemy.hitbox.getCenter(this.tmpV);
    const big = enemy.isBoss;
    this.fx.explosion(centre, big ? 2.5 : enemy instanceof TurretEnemy ? 1.5 : 1);
    this.sfx.play('explode');
    this.rig.addTrauma(big ? CAMERA.shakeExplosion * 2 : CAMERA.shakeExplosion);
    const s = this.worldToScreen(centre);
    if (s) this.hud.popup(mult > 1 ? `+${points} x${mult}` : `+${points}`, s.x, s.y);
    this.hitStop = Math.max(this.hitStop, big ? FEEL.hitStopBoss : FEEL.hitStopKill);
    this.maybeDrop(enemy, centre);

    if (enemy === this.boss) {
      this.boss = null;
      this.hud.setBossBar(null);
      this.clearTimer = enemy instanceof SkyBossEnemy ? SKY_BOSS.clearDelay : BOSS.clearDelay;
    }
  }

  private comboMultiplier(): number {
    return Math.min(FEEL.comboMax, 1 + Math.floor(this.combo / FEEL.comboStep));
  }

  private refreshCombo(): void {
    this.hud.setCombo(this.combo > 0 ? this.comboMultiplier() : 1, this.comboTimer / FEEL.comboWindow);
  }

  private addScore(points: number): void {
    this.score += points;
    this.hud.setScore(this.score);
    while (this.score >= this.nextExtraLife) {
      this.nextExtraLife += FEEL.extraLifeEvery;
      this.lives += 1;
      this.hud.setLives(this.lives);
      this.sfx.play('pickup');
      this.hud.showZone('EXTRA LIFE', 1.6);
    }
  }

  /** Enemies sometimes drop a capsule or a health pack. Drops always fall to the ground. */
  private maybeDrop(enemy: Enemy3D, centre: THREE.Vector3): void {
    let kind: PowerUpKind | null = null;
    const hp = this.player.health;
    const lowBoost = hp < 40 ? 2 : 1;
    const healthOk = hp <= 80;
    if (enemy.dropKind) {
      kind = enemy.dropKind;
      if (kind === 'health' && !healthOk) kind = null;
    } else if (enemy instanceof RunnerEnemy && Math.random() < FEEL.runnerDropChance) kind = 'shield';
    else if (enemy instanceof RunnerEnemy && healthOk && Math.random() < FEEL.runnerHealthChance * lowBoost) kind = 'health';
    else if (enemy instanceof DroneEnemy && healthOk && Math.random() < FEEL.droneHealthChance * lowBoost) kind = 'health';
    if (!kind) return;
    this.spawnPowerUp(kind, centre.clone(), true);
  }

  /** Health packs are collected by walking into them (and kept for later at full HP). */
  private collectWalkOverPacks(): void {
    if (!this.player.alive) return;
    const pc = this.player.centre(this.tmpV);
    for (const p of this.powerUps) {
      if (!p.alive || p.pickup !== 'walk') continue;
      const pos = p.group.position;
      const near = Math.hypot(pc.x - pos.x, pc.z - pos.z) < 1.3 && Math.abs(pc.y - pos.y) < 1.9;
      if (!near || this.player.health >= PLAYER.maxHealth) continue;
      this.healPlayer(pos);
      p.collect();
    }
  }

  private healPlayer(at: THREE.Vector3): void {
    const gained = this.player.heal(FEEL.healthPackHeal);
    this.hud.setHealth(this.player.health, PLAYER.maxHealth);
    this.fx.flashBlob(at, 0x58ff8a, 1.2, 0.35);
    this.sfx.play('pickup');
    const s = this.worldToScreen(at);
    if (s) this.hud.popup(`+${gained} HP`, s.x, s.y);
  }

  /** Rest height above the floor under `at`; falls back to the player's floor over gaps. */
  private dropRestPoint(at: THREE.Vector3, kind: PowerUpKind): number {
    const rest = kind === 'health' ? 0.9 : 1.6;
    const down = new THREE.Vector3(0, -1, 0);
    const from = new THREE.Vector3(at.x, at.y + 0.5, at.z);
    const hit = raycastSolids(from, down, 80, this.colliders);
    if (hit) return from.y - hit.distance + rest;
    // Nothing below (river / off the bridge): drop it where the player can reach it.
    const pp = this.player.body.position;
    at.x = pp.x;
    at.z = pp.z;
    const hit2 = raycastSolids(new THREE.Vector3(pp.x, pp.y + 1, pp.z), down, 80, this.colliders);
    return (hit2 ? pp.y + 1 - hit2.distance : pp.y) + rest;
  }

  private spawnPowerUp(kind: PowerUpKind, at: THREE.Vector3, settle = false): void {
    let restY = 0;
    if (settle) {
      restY = this.dropRestPoint(at, kind);
      at.y = Math.max(at.y, restY);
    }
    const capsule = new PowerUp3D(kind, at);
    if (settle) capsule.fallTo(restY);
    this.powerUps.push(capsule);
    this.gfx.scene.add(capsule.group);
  }

  /** 0..1 progress along the stage, for the HUD strip. */
  private stageProgress(): number {
    const start = this.levelDef.spawn[2];
    const end = this.levelDef.endZ;
    return (start - this.player.body.position.z) / (start - end);
  }

  /** Stop the action and show the results screen. */
  private showStageClear(): void {
    this.clearTimer = -1;
    this.state = 'cleared';
    this.input.exitLock();
    const final = this.stageIndex >= LEVELS.length - 1;
    const newBest = final ? Settings.submitScore(Settings.difficulty, this.score) : false;
    this.hud.setStageClear(true, this.score, {
      title: final ? 'MISSION COMPLETE' : `STAGE ${this.stageIndex + 1} CLEAR`,
      button: final ? 'PLAY AGAIN (ENTER)' : 'NEXT STAGE (ENTER)',
      best: Settings.best(Settings.difficulty),
      newBest,
    });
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
    if (this.introPending) {
      this.introPending = false;
      this.hud.showStageIntro(this.levelDef.intro.title, this.levelDef.intro.sub);
    }
    this.hud.setPause(false);
    this.hud.showTitle(false);
  }

  private setWeaponHud(): void {
    const w = this.player.stats;
    this.hud.setWeapon(w.label, w.badge);
  }

  private toggleFullscreen(): void {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => undefined);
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
  }

  private wireInput(): void {
    this.input.onLockChange = (locked) => {
      if (locked) {
        if (this.state === 'title' || this.state === 'paused') this.enterPlay();
      } else if (this.state === 'playing') {
        this.pause();
      }
    };
    // Chrome can refuse Pointer Lock (e.g. re-locking right after Esc, or some embedded
    // contexts). Rather than leave the player stuck on the title, play with drag-to-aim.
    this.input.onLockFailed = () => {
      if (this.state !== 'title' && this.state !== 'paused') return;
      this.input.dragAim = true;
      this.enterPlay();
    };
    this.input.onKeyDown = () => this.sfx.unlock();
    if (this.input.touchMode) {
      this.touch = new TouchControls(this.input, () => this.sfx.unlock());
      document.body.classList.add('touch-mode');
    }
  }

  /** Touch button size, opacity and handedness come from settings via CSS variables. */
  private applyTouchLayout(): void {
    const root = document.documentElement.style;
    root.setProperty('--touch-scale', String(Settings.get('touchScale')));
    root.setProperty('--touch-opacity', String(Settings.get('touchOpacity')));
    document.body.classList.toggle('left-handed', Settings.get('leftHanded'));
  }

  private wireHud(): void {
    this.hud.onResume = () => this.resume();
    this.hud.onTitleClick = () => this.resume();
    this.hud.onRestart = () => this.restartLevel(false);
    this.hud.onClearButton = () => this.onRestartKey();
    this.hud.onDifficulty = (d) => this.setDifficulty(d);
    this.hud.onFullscreen = () => this.toggleFullscreen();
    this.hud.onQuality = (q) => this.gfx.setQuality(q);
    this.hud.onVolume = (v) => this.sfx.setVolume(v);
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
    const fwd = this.rig.forwardFlat(this.tmpFwdUi);
    const rgt = this.rig.rightFlat(this.tmpRgtUi);
    const pp = this.player.body.position;
    this.hud.updateHitIndicators(dt, fwd.x, fwd.z, rgt.x, rgt.z, pp.x, pp.z);
    this.enemyBars.update(this.enemies, this.elapsed, (e) => {
      const hb = e.hitbox;
      return this.worldToScreen(this.tmpBar.set((hb.min.x + hb.max.x) / 2, hb.max.y + 0.35, (hb.min.z + hb.max.z) / 2));
    });
    const locked = this.aim.result.locked;
    if (locked && this.state === 'playing' && AIM_ASSIST.enabled && Settings.aimAssist !== 'off') {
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
    const w = this.player.stats;
    return [
      `FPS ${this.fps}   ENT ${this.enemies.length}   PROJ ${this.projectiles.count}   FX ${this.fx.particleCount}`,
      `POS  x ${p.x.toFixed(2)}  y ${p.y.toFixed(2)}  z ${p.z.toFixed(2)}`,
      `STATE ${this.state}  WEAPON ${w.label} (T${w.tier})  GROUND ${this.player.isGrounded ? 'Y' : 'N'}  CROUCH ${this.player.isCrouched ? 'Y' : 'N'}`,
      `AIM ASSIST ${AIM_ASSIST.enabled ? 'on' : 'off'}  LOCK ${lock}`,
      `GOD ${this.godMode ? 'ON' : 'off'}  LIVES ${this.lives}  SCORE ${this.score}  LAST DEATH ${this.lastDeath}`,
      `POWER-UPS LEFT ${this.powerUps.length}`,
      '[`] debug  [G] god  [V] CRT  [P] pause  [R] restart',
    ].join('\n');
  }
}
