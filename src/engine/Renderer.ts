/**
 * Renderer.ts — WebGL renderer locked to a small internal resolution.
 * The canvas is CSS-scaled up with pixelated filtering for the PS1-style look.
 */
import * as THREE from 'three';
import { CAMERA } from '../config';
import { RENDER } from '../theme';

export class Renderer3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: RENDER.antialias,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(1);
    // false = do not write CSS size; CSS in style.css scales the canvas up.
    this.renderer.setSize(RENDER.internalWidth, RENDER.internalHeight, false);
    this.renderer.shadowMap.enabled = false;

    this.camera = new THREE.PerspectiveCamera(
      CAMERA.fovDeg,
      RENDER.internalWidth / RENDER.internalHeight,
      CAMERA.near,
      CAMERA.far,
    );
  }

  setFog(color: number, density: number): void {
    this.scene.fog = new THREE.FogExp2(color, density);
    this.scene.background = new THREE.Color(color);
  }

  setBackground(color: number): void {
    this.scene.background = new THREE.Color(color);
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  /** Frees GPU resources. Call only when the app is torn down. */
  dispose(): void {
    this.renderer.dispose();
  }
}
