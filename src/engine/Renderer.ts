/**
 * Renderer.ts — WebGL renderer that fills the whole window.
 * Handles resize, quality tiers (shadows + bloom), the procedural sky dome and clouds.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { CAMERA } from '../config';
import { RENDER } from '../theme';
import { Settings, type Quality } from './Settings';

const SKY_RADIUS = 450;

export class Renderer3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;

  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private gradePass: ShaderPass | null = null;
  private readonly cloudSea = new THREE.Group();
  private quality: Quality = 'high';
  private readonly sky: THREE.Mesh;
  private readonly skyUniforms = {
    top: { value: new THREE.Color(0x3f86d6) },
    horizon: { value: new THREE.Color(0xcfe9d8) },
    sunDir: { value: new THREE.Vector3(0, 1, 0) },
    sunColor: { value: new THREE.Color(0xffe8b0) },
  };
  private readonly clouds = new THREE.Group();
  private cloudTime = 0;
  private sun: THREE.DirectionalLight | null = null;

  constructor(canvas: HTMLCanvasElement, quality: Quality) {
    // Try the preferred context first, then progressively plainer ones (some Chrome setups
    // refuse a high-performance or antialiased context).
    let made: THREE.WebGLRenderer | null = null;
    let lastErr: unknown = null;
    for (const opts of [
      { antialias: RENDER.antialias, powerPreference: 'high-performance' as const },
      { antialias: false },
      { antialias: false, failIfMajorPerformanceCaveat: false, powerPreference: 'low-power' as const },
    ]) {
      try {
        made = new THREE.WebGLRenderer({ canvas, ...opts });
        break;
      } catch (e) {
        lastErr = e;
      }
    }
    if (!made) throw new Error(`WebGL is unavailable in this browser (${String(lastErr)}). Enable hardware acceleration in chrome://settings/system.`);
    this.renderer = made;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.camera = new THREE.PerspectiveCamera(CAMERA.fovDeg, 16 / 9, CAMERA.near, CAMERA.far);

    // Sky dome: vertical gradient plus a sun glow, drawn behind everything.
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `varying vec3 vDir;
        void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vDir; uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunColor;
        void main(){
          float h = clamp(vDir.y, 0.0, 1.0);
          vec3 col = mix(horizon, top, pow(h, 0.55));
          float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
          col += sunColor * (pow(s, 600.0) * 3.0 + pow(s, 24.0) * 0.35);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(SKY_RADIUS, 24, 16), skyMat);
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
    this.buildClouds();
    this.scene.add(this.clouds);
    this.buildCloudSea();
    this.scene.add(this.cloudSea);

    this.setQuality(quality);
    window.addEventListener('resize', this.resize);
    window.addEventListener('orientationchange', this.resize);
    document.addEventListener('fullscreenchange', this.resize);
    window.visualViewport?.addEventListener('resize', this.resize);
    this.resize();
  }

  private buildClouds(): void {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(0.6, 'rgba(255,255,255,0.35)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    for (let i = 0; i < 26; i++) {
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, opacity: 0.55 });
      const s = new THREE.Sprite(mat);
      const a = Math.random() * Math.PI * 2;
      const r = 250 + Math.random() * 120;
      s.position.set(Math.cos(a) * r, 40 + Math.random() * 110, Math.sin(a) * r);
      const w = 90 + Math.random() * 120;
      s.scale.set(w, w * 0.35, 1);
      s.userData.a = a;
      s.userData.r = r;
      s.userData.speed = 0.002 + Math.random() * 0.004;
      this.clouds.add(s);
    }
  }

  /** A layer of clouds far below the player, for the sky stage. */
  private buildCloudSea(): void {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
      g.addColorStop(0, 'rgba(255,240,225,0.95)');
      g.addColorStop(0.6, 'rgba(255,225,205,0.45)');
      g.addColorStop(1, 'rgba(255,225,205,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    for (let i = 0; i < 40; i++) {
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.75 });
      const s = new THREE.Sprite(mat);
      const a = Math.random() * Math.PI * 2;
      const r = 40 + Math.random() * 260;
      s.position.set(Math.cos(a) * r, -26 - Math.random() * 22, Math.sin(a) * r);
      const w = 70 + Math.random() * 90;
      s.scale.set(w, w * 0.3, 1);
      this.cloudSea.add(s);
    }
    this.cloudSea.visible = false;
  }

  /** Per-zone look: the sky stage shows a cloud sea; High quality gets colour grading. */
  setZoneLook(sky: boolean, grade: { sat: number; contrast: number; tint: [number, number, number]; vignette: number }): void {
    this.cloudSea.visible = sky;
    this.grade = grade;
    this.applyGrade();
  }
  private grade = { sat: 1, contrast: 1, tint: [1, 1, 1] as [number, number, number], vignette: 0 };
  private applyGrade(): void {
    const u = this.gradePass?.uniforms;
    if (!u) return;
    u.sat.value = this.grade.sat;
    u.contrast.value = this.grade.contrast;
    (u.tint.value as THREE.Vector3).set(...this.grade.tint);
    u.vignette.value = this.grade.vignette;
  }

  readonly resize = (): void => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const cap = this.quality === 'high' ? 2 : 1.25;
    const ratio = Math.min(window.devicePixelRatio || 1, cap);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer?.setPixelRatio(ratio);
    this.composer?.setSize(w, h);
    const aspect = w / h;
    this.camera.aspect = aspect;
    // Keep the horizontal view from collapsing on tall/narrow windows.
    const base = (Settings.fov * Math.PI) / 180;
    const minAspect = 1.5;
    const fov = aspect >= minAspect ? base : 2 * Math.atan(Math.tan(base / 2) * (minAspect / aspect));
    this.camera.fov = Math.min(100, (fov * 180) / Math.PI);
    this.camera.updateProjectionMatrix();
  };

  /** Switch between the high (bloom + big shadows) and low (direct render) tiers. */
  setQuality(q: Quality): void {
    this.quality = q;
    const high = q === 'high';
    this.renderer.shadowMap.enabled = true;
    if (high && !this.composer) {
      try {
        this.buildComposer();
      } catch (e) {
        // Post-processing is optional: fall back to direct rendering.
        console.warn('Post-processing unavailable, using direct rendering', e);
        this.composer = null;
        this.bloom = null;
        this.gradePass = null;
      }
    } else if (!high && this.composer) {
      this.composer.dispose();
      this.composer = null;
      this.bloom = null;
      this.gradePass = null;
    }
    this.afterQuality();
  }

  private buildComposer(): void {
      const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
      this.composer = new EffectComposer(this.renderer, target);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.55, 0.8);
      this.composer.addPass(this.bloom);
      this.gradePass = new ShaderPass({
        uniforms: {
          tDiffuse: { value: null },
          sat: { value: 1 },
          contrast: { value: 1 },
          tint: { value: new THREE.Vector3(1, 1, 1) },
          vignette: { value: 0 },
        },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float sat; uniform float contrast; uniform vec3 tint; uniform float vignette;
          void main(){
            vec4 c = texture2D(tDiffuse, vUv);
            float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
            vec3 col = mix(vec3(l), c.rgb, sat) * tint;
            col = (col - 0.18) * contrast + 0.18;
            vec2 d = vUv - 0.5;
            col *= 1.0 - vignette * smoothstep(0.25, 0.8, dot(d, d) * 2.0);
            gl_FragColor = vec4(max(col, 0.0), c.a);
          }`,
      });
      this.composer.addPass(this.gradePass);
      this.applyGrade();
      this.composer.addPass(new OutputPass());
  }

  private afterQuality(): void {
    this.applyShadowSize();
    this.resize();
  }

  private applyShadowSize(): void {
    if (!this.sun) return;
    const size = this.quality === 'high' ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
      this.sun.shadow.mapSize.set(size, size);
    }
  }

  /** Register the sun so it casts shadows and drives the sky glow. */
  setSun(sun: THREE.DirectionalLight): void {
    this.sun = sun;
    sun.castShadow = true;
    const cam = sun.shadow.camera;
    cam.left = -34;
    cam.right = 34;
    cam.top = 34;
    cam.bottom = -34;
    cam.near = 1;
    cam.far = 160;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.04;
    this.applyShadowSize();
  }

  setSky(top: number, horizon: number, sunColor: number, sunPos: [number, number, number]): void {
    this.skyUniforms.top.value.setHex(top);
    this.skyUniforms.horizon.value.setHex(horizon);
    this.skyUniforms.sunColor.value.setHex(sunColor);
    this.skyUniforms.sunDir.value.set(sunPos[0], sunPos[1], sunPos[2]).normalize();
  }

  setFog(color: number, density: number): void {
    this.scene.fog = new THREE.FogExp2(color, density);
  }

  setBackground(color: number): void {
    this.renderer.setClearColor(color);
  }

  render(dt: number): void {
    this.sky.position.copy(this.camera.position);
    this.clouds.position.copy(this.camera.position);
    this.cloudSea.position.set(this.camera.position.x, 0, this.camera.position.z);
    this.cloudSea.rotation.y += dt * 0.004;
    this.cloudTime += dt;
    for (const c of this.clouds.children) {
      const a = (c.userData.a as number) + this.cloudTime * (c.userData.speed as number);
      const r = c.userData.r as number;
      c.position.x = Math.cos(a) * r;
      c.position.z = Math.sin(a) * r;
    }
    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    window.removeEventListener('resize', this.resize);
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
