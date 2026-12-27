import * as THREE from "three";

/**
 * What every opened book of the Perpustakaan shares (the Bahasa atlas, the
 * Istilah Teknis tablet, the Rumus crafting table): how it lifts off its
 * sheet and lands back on it, its shadow, and the beam that rises from it.
 */

export const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
export const span = (t: number, start: number, length: number) => clamp01((t - start) / length);
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const easeOut = (t: number) => 1 - (1 - t) ** 3;
export const easeIn = (t: number) => t * t * t;

export function rgb(css: string): THREE.Color {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(css);
  return m ? new THREE.Color(parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255) : new THREE.Color(0.5, 0.8, 0.9);
}

export function canvasTexture(canvas: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.NoColorSpace; // shown as written, like the library
  t.anisotropy = 4;
  return t;
}

/** Registers something to dispose of with the scene. */
export type Keep = <T extends { dispose(): void }>(x: T) => T;

// ------------------------------------------------------------------ poses

export type Pose = { position: THREE.Vector3; quaternion: THREE.Quaternion; scale: number };
type Triple = readonly [number, number, number];

/**
 * The pose in which a closed book (its cover up, `height` deep, `thickness`
 * thick) covers a sheet's rect on screen, seen by the camera that watches it
 * arrive. `view` is the canvas's size.
 */
export function poseOnRect(
  rect: DOMRect,
  view: { width: number; height: number },
  camera: { fov: number; position: Triple; target: Triple },
  book: { height: number; thickness: number },
): Pose {
  const cam = new THREE.PerspectiveCamera(camera.fov, view.width / view.height, 0.05, 200);
  cam.position.set(...camera.position);
  cam.lookAt(new THREE.Vector3(...camera.target));
  cam.updateMatrixWorld(true);
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const depth = (book.height * view.height) / (2 * tanHalf * Math.max(1, rect.height));
  const ndc = new THREE.Vector3(((rect.left + rect.width / 2) / view.width) * 2 - 1, -(((rect.top + rect.height / 2) / view.height) * 2 - 1), 0.5);
  const dir = ndc.unproject(cam).sub(cam.position).normalize();
  const forward = new THREE.Vector3();
  cam.getWorldDirection(forward);
  const along = depth / Math.max(0.2, dir.dot(forward));
  const coverCentre = cam.position.clone().addScaledVector(dir, along);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
  const backward = forward.clone().negate();
  // Book axes: X along the sheet's width, +Y (the cover's face) toward the camera, -Z up the screen.
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, backward, up.clone().negate()));
  return { position: coverCentre.addScaledVector(backward, -book.thickness), quaternion, scale: 1 };
}

/** Without a sheet to come from: just above its resting place, tipped up. */
export function poseAbove(rest: Pose): Pose {
  return {
    position: rest.position.clone().add(new THREE.Vector3(0, 0.9, 0.6)),
    quaternion: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.9, 0, 0)),
    scale: rest.scale,
  };
}

/** Between two poses; `k` 0 is `from`, `arc` how high it swings on the way. */
export function placeBook(book: THREE.Object3D, from: Pose, to: Pose, k: number, arc: number) {
  book.position.lerpVectors(from.position, to.position, k);
  book.position.y += Math.sin(Math.PI * k) * arc;
  book.quaternion.slerpQuaternions(from.quaternion, to.quaternion, k);
  book.scale.setScalar(from.scale + (to.scale - from.scale) * k);
}

// ------------------------------------------------------------------ shadow

/** A soft shadow lying under the book; the scene moves, sizes and fades it. */
export function createShadow(keep: Keep) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, "rgba(0,0,0,0.38)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const material = keep(new THREE.MeshBasicMaterial({ map: keep(canvasTexture(canvas)), transparent: true, depthWrite: false }));
  const mesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), material);
  mesh.rotation.x = -Math.PI / 2;
  return { mesh, material };
}

// ------------------------------------------------------------------ page edges

/** Page edges: fine paper lines. */
export function pageEdges(paper: string, ink: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 8;
  canvas.height = 64;
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, 8, 64);
  ctx.fillStyle = ink;
  for (let y = 1; y < 64; y += 3) {
    ctx.globalAlpha = 0.05 + 0.05 * ((y * 7) % 3);
    ctx.fillRect(0, y, 8, 1);
  }
  return canvas;
}

// ------------------------------------------------------------------ beam

const BEAM_VERTEX = /* glsl */ `
  attribute float aRise;
  varying float vRise;
  varying vec2 vUv;
  void main() {
    vRise = aRise;
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BEAM_FRAGMENT = /* glsl */ `
  uniform vec3 uColour;
  uniform float uIntensity;
  uniform float uTime;
  varying float vRise;
  varying vec2 vUv;
  void main() {
    float fall = pow(1.0 - vRise, 1.6);
    float streaks = 0.65 + 0.35 * sin(vUv.x * 40.0 + uTime * 0.7) * sin(vUv.x * 13.0 - uTime * 0.4);
    float pulse = 0.8 + 0.2 * sin((vRise * 9.0 - uTime * 1.6) * 6.2831);
    gl_FragColor = vec4(uColour, fall * streaks * pulse * uIntensity);
  }
`;

/** Four walls of light from the book (`base`, going round) up to the hologram (`top`, matching corners). */
export function createBeam(base: readonly THREE.Vector3[], top: readonly THREE.Vector3[], colour: THREE.Color, keep: Keep) {
  const geometry = keep(new THREE.BufferGeometry());
  const shape = (low: readonly THREE.Vector3[], high: readonly THREE.Vector3[]) => {
    const positions: number[] = [];
    const rise: number[] = [];
    const uv: number[] = [];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const quad = [low[i], low[j], high[j], low[i], high[j], high[i]];
      const rises = [0, 0, 1, 0, 1, 1];
      const us = [i, i + 1, i + 1, i, i + 1, i];
      quad.forEach((p, k) => {
        positions.push(p.x, p.y, p.z);
        rise.push(rises[k]);
        uv.push(us[k] / 4, rises[k]);
      });
    }
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("aRise", new THREE.Float32BufferAttribute(rise, 1));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geometry.computeBoundingSphere();
  };
  shape(base, top);
  const uniforms = { uColour: { value: colour.clone() }, uIntensity: { value: 0 }, uTime: { value: 0 } };
  const material = keep(new THREE.ShaderMaterial({ vertexShader: BEAM_VERTEX, fragmentShader: BEAM_FRAGMENT, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  return { mesh: new THREE.Mesh(geometry, material), material, uniforms, shape };
}
