import * as THREE from "three";
import { TABLE_CONFIG } from "@/lib/study/formulas/config";
import { quadTransform, type Point, type Quad } from "@/lib/study/formulas/quad";
import { cellsOnTop, sheetPlace } from "@/lib/study/formulas/sheets";
import { canvasTexture, clamp01, createBeam, createShadow, easeIn, easeInOut, easeOut, pageEdges, placeBook, poseAbove, poseOnRect, rgb, span, type Pose } from "../book/stage";
import { drawBottom, drawFrontFace, drawSideFace, drawTop } from "./table-textures";

/**
 * The Rumus book, opened: a three.js scene over the Perpustakaan.
 *
 * Like the other books it starts exactly on its sheet, lifts off and lands
 * while the library's fog closes. Then its cover breaks into pixels and the
 * book grows, step by step, into a crafting table: a block of planks with the
 * 3 × 3 grid on top. A beam rises from the cells with the formulas in it.
 * Closing plays it backwards, onto the sheet.
 *
 * Only the table, its shadow, the beam and its sparks are drawn here. What is
 * read or clicked stays DOM: the sheets of the collection and the cells on the
 * table's top are laid onto their place every frame with a CSS `matrix3d`
 * (lib/study/formulas/quad.ts), so the formulas are sharp and every drop
 * target, focus ring and label works as on any page.
 *
 * `craft` turns the camera down onto the table's top, sized to the rect the
 * layout keeps free for it, and the beam up to the board's rect.
 *
 * The canvas is transparent over `backdrop` (the library's fog), whose
 * opacity this drives. Numbers: TABLE_CONFIG in lib/study/formulas/config.ts.
 */

export type TableColors = {
  holo: string;
  fog: string;
  paper: string;
  ink: string;
  /** The cover's deep tone: its back and spine while it is a book. */
  deep: string;
};

export type SceneRect = { left: number; top: number; width: number; height: number };
export type SceneSheet = { id: string; el: HTMLElement; index: number };

export type TableOptions = {
  host: HTMLElement;
  backdrop: HTMLElement;
  cover: HTMLCanvasElement;
  aspect: number;
  /** Where the sheet rests on the shelf; null: come back already a table. */
  from: DOMRect | null;
  colors: TableColors;
  dark: boolean;
  onStarted: () => void;
  onCovered: () => void;
  onSettled: () => void;
};

export type TableScene = {
  /** The collection: the sheets in view of the wall, how many formulas it holds, and the columns it shows. */
  setSheets(sheets: readonly SceneSheet[], count: number, columns: number): void;
  /** The wall's place, in columns; it glides there unless `now`. */
  setTurn(turn: number, now?: boolean): void;
  setPicked(id: string | null): void;
  /** A new formula's sheet flies in from the board. */
  arrive(id: string): void;
  /** A round of "Susun ulang" came out right: the sparks burst. */
  cheer(): void;
  /** Crafting (looking down at the cells) or the collection. */
  setCrafting(on: boolean): void;
  /** Where the layout wants the table's top and the board while crafting. */
  setCraftLayout(top: SceneRect, board: SceneRect): void;
  /** The element that carries the cells, and how many there are. */
  setCells(el: HTMLElement | null, rows: number, columns: number): void;
  setInsets(left: number, right: number, bottom?: number, top?: number): void;
  setScheme(dark: boolean, colors: TableColors): void;
  skip(): void;
  close(to: DOMRect | null): Promise<void>;
  dispose(): void;
};

const { book: BOOK, table: TABLE, top: TOP, sheets: SHEETS, camera: CAM, open: OPEN, close: CLOSE, holo: HOLO } = TABLE_CONFIG;

const FACE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * One face on its way from book to table: its picture gets coarser until it
 * is pixels, which then flip to wood one by one, each with a blink of the
 * hologram's light.
 */
const FACE_FRAGMENT = /* glsl */ `
  uniform sampler2D uBook;
  uniform sampler2D uWood;
  uniform vec2 uGrid;
  uniform float uMorph;
  uniform float uShade;
  uniform vec3 uHolo;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    vec2 cell = floor(vUv * uGrid);
    vec2 centre = (cell + 0.5) / uGrid;
    float coarse = smoothstep(0.0, 0.22, uMorph);
    vec3 book = mix(texture2D(uBook, vUv).rgb, texture2D(uBook, centre).rgb, coarse);
    vec3 wood = texture2D(uWood, vUv).rgb;
    float order = hash(cell);
    float front = smoothstep(0.2, 0.72, uMorph) * 1.1;
    float flipped = step(order, front - 0.05);
    float blink = smoothstep(0.1, 0.0, abs(order - front + 0.05)) * step(0.02, uMorph) * step(uMorph, 0.8);
    gl_FragColor = vec4(mix(book, wood, flipped) * uShade + uHolo * blink * 0.55, 1.0);
  }
`;

const SPARK_VERTEX = /* glsl */ `
  attribute vec3 aSeed;
  uniform float uTime;
  uniform float uScale;
  uniform float uOn;
  uniform float uJoy;
  varying float vAlpha;
  void main() {
    float life = fract(aSeed.x + uTime * (0.05 + 0.06 * aSeed.y));
    vec3 p = position;
    p.x += sin(uTime * 0.6 + aSeed.z * 20.0) * 0.12;
    p.y += life * 2.6;
    p.xz *= 1.0 + life * 0.9;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (0.022 + 0.022 * aSeed.z) * (1.0 + uJoy * 1.4) * uScale / -mv.z;
    vAlpha = uOn * smoothstep(0.0, 0.12, life) * (1.0 - smoothstep(0.45, 1.0, life));
  }
`;

const SPARK_FRAGMENT = /* glsl */ `
  uniform vec3 uColour;
  varying float vAlpha;
  void main() {
    gl_FragColor = vec4(uColour, vAlpha * 0.8);
  }
`;

const WOOD_SHADE = { light: [0.8, 1, 0.94], dark: [0.68, 0.88, 0.8] } as const; // sides, top, front

const mixV = (a: THREE.Vector3, b: THREE.Vector3, k: number) => a.clone().lerp(b, k);

function pixels(canvas: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.NoColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  return t;
}

export async function createTable(opts: TableOptions): Promise<TableScene> {
  const stamp = (name: string) => performance.mark(`rumus:${name}`);
  stamp("create");
  const { host, backdrop } = opts;
  const canvas = document.createElement("canvas");
  canvas.className = "atlas-canvas";
  canvas.setAttribute("aria-hidden", "true");
  host.prepend(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(pixelRatio);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(CAM.FOV, 1, 0.05, 200);
  let colors = opts.colors;
  let dark = opts.dark;
  const holo = rgb(colors.holo);
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x);

  // ---------------------------------------------------------------- the book that becomes a table
  const H = BOOK.HEIGHT;
  const W = H * opts.aspect;
  const T = BOOK.THICKNESS;
  const flat = (css: string) => {
    const c = document.createElement("canvas");
    c.width = c.height = 1;
    const ctx = c.getContext("2d") as CanvasRenderingContext2D;
    ctx.fillStyle = css;
    ctx.fillRect(0, 0, 1, 1);
    return keep(canvasTexture(c));
  };
  const coverTex = keep(canvasTexture(opts.cover));
  const edgeTex = keep(canvasTexture(pageEdges(colors.paper, colors.ink)));
  const deepTex = flat(colors.deep);
  let topTex = pixels(drawTop());
  const frontTex = keep(pixels(drawFrontFace()));
  const sideTex = keep(pixels(drawSideFace()));
  const bottomTex = keep(pixels(drawBottom()));
  const faceMaterial = (book: THREE.Texture, wood: THREE.Texture) =>
    keep(
      new THREE.ShaderMaterial({
        vertexShader: FACE_VERTEX,
        fragmentShader: FACE_FRAGMENT,
        uniforms: { uBook: { value: book }, uWood: { value: wood }, uGrid: { value: new THREE.Vector2(1, 1) }, uMorph: { value: 0 }, uShade: { value: 1 }, uHolo: { value: holo.clone() } },
      }),
    );
  const topMat = faceMaterial(coverTex, topTex);
  const frontMat = faceMaterial(edgeTex, frontTex);
  const sideMat = faceMaterial(edgeTex, sideTex);
  const spineMat = faceMaterial(deepTex, sideTex);
  const bottomMat = faceMaterial(deepTex, bottomTex);
  const book = new THREE.Group();
  const turned = new THREE.Group(); // the table turns under the camera while the book's own pose stays plain
  book.add(turned);
  scene.add(book);
  const body = new THREE.Mesh(keep(new THREE.BoxGeometry(1, 1, 1)), [sideMat, spineMat, topMat, bottomMat, frontMat, frontMat]);
  turned.add(body);

  /** 0 a book … 1 a table: pixels first, then it grows in steps. */
  const size: { w: number; h: number; d: number } = { w: W, h: T, d: H };
  let grown = 0;
  const shape = (morph: number) => {
    const raw = clamp01((morph - 0.24) / 0.66);
    grown = Math.round(raw * TABLE.STEPS) / TABLE.STEPS;
    size.w = W + (TABLE.SIDE - W) * grown;
    size.d = H + (TABLE.SIDE - H) * grown;
    size.h = T + (TABLE.TALL - T) * grown;
    body.scale.set(size.w, size.h, size.d);
    body.position.y = size.h / 2;
    const texel = TABLE.SIDE / (topTex.image as HTMLCanvasElement).width;
    const sideTexel = TABLE.SIDE / TOP.SIDE_PX;
    const grid = (m: THREE.ShaderMaterial, x: number, y: number) => {
      m.uniforms.uGrid.value.set(Math.max(1, Math.round(x)), Math.max(1, Math.round(y)));
      m.uniforms.uMorph.value = morph;
    };
    // Whole pixels at every size, so a pixel keeps its size while the block grows around it.
    grid(topMat, size.w / texel, size.d / texel);
    grid(frontMat, size.w / sideTexel, grown === 1 ? TOP.SIDE_PX : size.h / sideTexel);
    for (const m of [sideMat, spineMat]) grid(m, size.d / sideTexel, grown === 1 ? TOP.SIDE_PX : size.h / sideTexel);
    grid(bottomMat, 16, 16);
  };

  const { mesh: shadow, material: shadowMat } = createShadow(keep);
  scene.add(shadow);

  // ---------------------------------------------------------------- beam and sparks
  const restScale = TABLE.REST_SCALE;
  const topY = TABLE.REST[1] + TABLE.TALL * restScale;
  const topCentre = new THREE.Vector3(TABLE.REST[0], topY, TABLE.REST[2]);
  const half = (TABLE.SIDE / 2) * restScale;
  const cellsHalf = half * cellsOnTop(3, 3).width;
  /** The table's top corners, going round from the front left, turned by `yaw`. */
  const corners = (reach: number, yaw: number) =>
    [
      [-reach, reach],
      [reach, reach],
      [reach, -reach],
      [-reach, -reach],
    ].map(([x, z]) => new THREE.Vector3(x, 0, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).add(topCentre));
  const wallTop = [
    [-3, 3.0, -0.3],
    [3, 3.0, -0.3],
    [2.6, 3.0, -1.5],
    [-2.6, 3.0, -1.5],
  ].map((p) => new THREE.Vector3(...(p as [number, number, number])));
  const { mesh: beam, material: beamMat, uniforms: beamUniforms, shape: shapeBeam } = createBeam(corners(cellsHalf, TABLE.YAW), wallTop, holo, keep);
  beam.frustumCulled = false;
  scene.add(beam);

  const sparkGeometry = keep(new THREE.BufferGeometry());
  {
    const at = new Float32Array(HOLO.SPARKS * 3);
    const seed = new Float32Array(HOLO.SPARKS * 3);
    for (let i = 0; i < HOLO.SPARKS; i++) {
      at.set([(Math.random() * 2 - 1) * cellsHalf, 0, (Math.random() * 2 - 1) * cellsHalf], i * 3);
      seed.set([Math.random(), Math.random(), Math.random()], i * 3);
    }
    sparkGeometry.setAttribute("position", new THREE.BufferAttribute(at, 3));
    sparkGeometry.setAttribute("aSeed", new THREE.BufferAttribute(seed, 3));
  }
  const sparkUniforms = { uTime: { value: 0 }, uScale: { value: 1 }, uOn: { value: 0 }, uJoy: { value: 0 }, uColour: { value: holo.clone() } };
  const sparkMat = keep(new THREE.ShaderMaterial({ vertexShader: SPARK_VERTEX, fragmentShader: SPARK_FRAGMENT, uniforms: sparkUniforms, transparent: true, depthWrite: false }));
  const sparks = new THREE.Points(sparkGeometry, sparkMat);
  sparks.position.copy(topCentre);
  sparks.frustumCulled = false;
  scene.add(sparks);

  // ---------------------------------------------------------------- scheme
  const applyScheme = () => {
    holo.copy(rgb(colors.holo));
    for (const m of [beamMat, sparkMat]) {
      m.blending = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
      m.needsUpdate = true;
    }
    beamUniforms.uColour.value.copy(holo);
    sparkUniforms.uColour.value.copy(holo);
    const [sides, top, front] = WOOD_SHADE[dark ? "dark" : "light"];
    topMat.uniforms.uShade.value = top;
    frontMat.uniforms.uShade.value = front;
    for (const m of [sideMat, spineMat]) m.uniforms.uShade.value = sides;
    bottomMat.uniforms.uShade.value = sides * 0.7;
    for (const m of [topMat, frontMat, sideMat, spineMat, bottomMat]) m.uniforms.uHolo.value.copy(holo);
    backdrop.style.backgroundColor = colors.fog;
  };

  // ---------------------------------------------------------------- camera
  type Shot = { pos: THREE.Vector3; target: THREE.Vector3; shift: number; lift: number };
  let viewWidth = 1;
  let viewHeight = 1;
  let insetLeft = 0;
  let insetRight = 0;
  let insetBottom = 0;
  let insetTop = 0;
  let shift = 0;
  let lift = 0;
  let craftTop: SceneRect | null = null;
  let craftBoard: SceneRect | null = null;
  let craftShot: Shot | null = null;
  let craftBeam: THREE.Vector3[] | null = null;

  const overview = (): Shot => {
    const target = new THREE.Vector3(...CAM.OVERVIEW.target);
    const pos = new THREE.Vector3(...CAM.OVERVIEW.position);
    if (insetTop && !insetBottom) pos.lerpVectors(target, pos, 1 + (insetTop / viewHeight) * CAM.HEAD_BACK);
    return { pos, target, shift: (insetRight - insetLeft) / 2, lift: (insetBottom - insetTop) / 2 };
  };

  /** Looking down so that the table's top fills the rect the layout keeps for it. */
  const aim = () => {
    craftShot = null;
    craftBeam = null;
    if (!craftTop || craftTop.width < 8 || craftTop.height < 8) return;
    const cam = new THREE.PerspectiveCamera(CAM.FOV, viewWidth / viewHeight, 0.05, 200);
    const back = new THREE.Vector3(0, Math.sin(CAM.PITCH), Math.cos(CAM.PITCH));
    const points = corners(half, 0);
    let distance = 6;
    let box = { left: 0, right: 0, top: 0, bottom: 0 };
    for (let i = 0; i < 8; i++) {
      cam.position.copy(topCentre).addScaledVector(back, distance);
      cam.lookAt(topCentre);
      cam.updateMatrixWorld(true);
      const at = points.map((p) => p.clone().project(cam)).map((p) => [((p.x + 1) / 2) * viewWidth, ((1 - p.y) / 2) * viewHeight]);
      box = { left: Math.min(...at.map((p) => p[0])), right: Math.max(...at.map((p) => p[0])), top: Math.min(...at.map((p) => p[1])), bottom: Math.max(...at.map((p) => p[1])) };
      const fit = Math.min(craftTop.width / (box.right - box.left), craftTop.height / (box.bottom - box.top));
      if (Math.abs(fit - 1) < 0.0005) break;
      distance = Math.max(1.8, distance / fit);
    }
    craftShot = {
      pos: cam.position.clone(),
      target: topCentre.clone(),
      shift: (box.left + box.right) / 2 - (craftTop.left + craftTop.width / 2),
      lift: (box.top + box.bottom) / 2 - (craftTop.top + craftTop.height / 2),
    };
    // The beam ends on the board's lower edge: that edge, as far away as the table's far side.
    if (craftBoard) {
      cam.setViewOffset(viewWidth, viewHeight, craftShot.shift, craftShot.lift, viewWidth, viewHeight);
      cam.updateMatrixWorld(true);
      const depth = points[3].clone().project(cam).z;
      const edge = (x: number, y: number, z: number) => new THREE.Vector3((x / viewWidth) * 2 - 1, 1 - (y / viewHeight) * 2, z).unproject(cam);
      const b = craftBoard;
      const y = b.top + b.height;
      craftBeam = [edge(b.left, y, depth), edge(b.left + b.width, y, depth), edge(b.left + b.width, y - 6, depth), edge(b.left, y - 6, depth)];
    }
  };

  const resize = () => {
    viewWidth = Math.max(1, host.clientWidth);
    viewHeight = Math.max(1, host.clientHeight);
    renderer.setSize(viewWidth, viewHeight, false);
    camera.aspect = viewWidth / viewHeight;
    camera.updateProjectionMatrix();
    sparkUniforms.uScale.value = (viewHeight * pixelRatio) / (2 * Math.tan(THREE.MathUtils.degToRad(CAM.FOV / 2)));
    aim();
  };
  resize();
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);

  // ---------------------------------------------------------------- the book's poses
  const onRect = (rect: DOMRect) => poseOnRect(rect, { width: viewWidth, height: viewHeight }, { fov: CAM.FOV, ...CAM.BOOK }, { height: H, thickness: T });
  const rest: Pose = { position: new THREE.Vector3(...TABLE.REST), quaternion: new THREE.Quaternion(), scale: restScale };
  const start: Pose = opts.from ? onRect(opts.from) : poseAbove(rest);

  // ---------------------------------------------------------------- DOM on its place
  const at = new THREE.Vector3();
  /** Page pixels of a world point, and whether it is in front of the camera. */
  const toScreen = (x: number, y: number, z: number, m?: THREE.Matrix4): Point | null => {
    at.set(x, y, z);
    if (m) at.applyMatrix4(m);
    at.project(camera);
    return at.z < 1 ? [((at.x + 1) / 2) * viewWidth, ((1 - at.y) / 2) * viewHeight] : null;
  };
  const lay = (el: HTMLElement, width: number, height: number, points: (Point | null)[], opacity: number) => {
    const css = opacity > 0.004 && points.every((p) => p !== null) ? quadTransform(width, height, points as unknown as Quad) : null;
    if (!css) {
      if (el.style.visibility !== "hidden") el.style.visibility = "hidden";
      return;
    }
    if (el.style.visibility !== "visible") el.style.visibility = "visible"; // the stylesheet hides what has no place yet
    el.style.transform = css;
    el.style.opacity = opacity < 0.996 ? opacity.toFixed(3) : "";
  };

  let sheets: readonly SceneSheet[] = [];
  let sheetCount = 0;
  let sheetColumns: number = SHEETS.COLUMNS;
  let turn = 0;
  let turnWanted = 0;
  let picked: string | null = null;
  const raised = new Map<string, number>();
  let arriving: { id: string; at: number } | null = null;
  let cheered = -Infinity;
  let cells: { el: HTMLElement; rows: number; columns: number } | null = null;
  const matrix = new THREE.Matrix4();
  const euler = new THREE.Euler();
  const quaternion = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);

  // ---------------------------------------------------------------- the loop
  let clock = 0;
  let phase: "open" | "idle" | "closing" = "open";
  const resumed = !opts.from;
  let t = opts.from ? 0 : OPEN.RESUME_AT;
  let crafting = false;
  let craft = 0; // 0 the collection … 1 crafting; linear, eased where it is used
  let beamTurned = false;
  let closeT = 0;
  let closing: { to: Pose | null; resolve: () => void; from: Shot } | null = null;
  let started = false;
  let covered = false;
  let settled = false;
  let last = performance.now();
  let frameId = 0;
  const lean = new THREE.Vector2();
  const leaning = new THREE.Vector2();

  const finishClose = () => {
    const done = closing?.resolve;
    closing = null;
    cancelAnimationFrame(frameId);
    done?.();
  };

  const renderFrame = (now: number) => {
    frameId = requestAnimationFrame(renderFrame);
    // Long frames (a hidden tab, the first uploads) never skip the opening ahead.
    const dt = Math.min(phase === "open" ? 1 / 30 : 0.1, (now - last) / 1000);
    last = now;
    clock += dt;
    if (phase === "open") t += dt;
    const k = (from: number, length: number) => span(t, from, length);
    let land = easeInOut(k(0, OPEN.LIFT));
    let morph = k(OPEN.MORPH_AT, OPEN.MORPH_TIME);
    let beamOn = easeOut(k(OPEN.BEAM_AT, OPEN.BEAM_TIME));
    let contentOn = easeOut(k(OPEN.CONTENT_AT, OPEN.CONTENT_TIME));
    let fog = resumed ? easeOut(clamp01(clock / OPEN.RESUME_COVER)) : easeOut(k(0, OPEN.COVER));

    const goal = crafting && craftShot && !closing ? 1 : 0; // nothing to look at until the layout has said where
    craft = goal > craft ? Math.min(goal, craft + dt / CAM.TURN) : Math.max(goal, craft - dt / CAM.TURN);
    const down = easeInOut(craft);

    if (closing) {
      closeT += dt;
      const c = (from: number, length: number) => span(closeT, from, length);
      contentOn = 1 - easeIn(c(0, CLOSE.CONTENT_TIME));
      beamOn = contentOn;
      morph = 1 - c(CLOSE.MORPH_AT, CLOSE.MORPH_TIME);
      land = 1;
      fog = 1 - easeOut(c(CLOSE.CLEAR_AT, CLOSE.END - CLOSE.CLEAR_AT));
      const fly = easeInOut(c(CLOSE.FLY_AT, CLOSE.FLY_TIME));
      if (closing.to) placeBook(book, rest, closing.to, fly, 0.5);
      else placeBook(book, rest, { ...rest, scale: rest.scale * 0.85 }, fly, 0);
      if (closeT >= CLOSE.END) return finishClose();
    } else placeBook(book, start, rest, land, opts.from ? 0.55 : 0.2);

    shape(morph);
    turned.rotation.y = TABLE.YAW * grown * (1 - down);
    shadow.position.set(book.position.x, TABLE.REST[1] - 0.001, book.position.z);
    shadow.scale.set(size.w * 2.3 * restScale * (0.6 + 0.4 * land), size.d * 2.1 * restScale, 1);
    shadowMat.opacity = land * (dark ? 0.9 : 0.6);

    backdrop.style.opacity = String(fog);
    if (!covered && fog >= 0.999) {
      covered = true;
      opts.onCovered();
    }

    // Camera: the book's view → the collection ↔ the table's top.
    const wide = overview();
    const aimed = craftShot ?? wide;
    const shot: Shot = { pos: mixV(wide.pos, aimed.pos, down), target: mixV(wide.target, aimed.target, down), shift: wide.shift + (aimed.shift - wide.shift) * down, lift: wide.lift + (aimed.lift - wide.lift) * down };
    let pos = shot.pos;
    let target = shot.target;
    if (closing) {
      const back = easeInOut(span(closeT, 0, CLOSE.FLY_AT + 0.1));
      pos = mixV(closing.from.pos, new THREE.Vector3(...CAM.BOOK.position), back);
      target = mixV(closing.from.target, new THREE.Vector3(...CAM.BOOK.target), back);
      shift = closing.from.shift * (1 - back);
      lift = closing.from.lift * (1 - back);
    } else if (phase === "open") {
      const move = easeInOut(k(OPEN.CAMERA_AT, OPEN.CAMERA_TIME));
      pos = mixV(new THREE.Vector3(...CAM.BOOK.position), shot.pos, move);
      target = mixV(new THREE.Vector3(...CAM.BOOK.target), shot.target, move);
      shift = shot.shift * move;
      lift = shot.lift * move;
      if (!settled && t >= OPEN.UI_AT) {
        settled = true;
        opts.onSettled();
      }
      if (t >= OPEN.END) phase = "idle";
    } else if (craft > 0) {
      // Crafting is exact: the cells lie on the wood to the pixel.
      shift = shot.shift;
      lift = shot.lift;
    } else {
      const glide = 1 - Math.exp(-dt / 0.3);
      shift += (shot.shift - shift) * glide;
      lift += (shot.lift - lift) * glide;
    }
    leaning.lerp(lean, 1 - Math.exp(-dt / 0.25));
    const leanK = phase === "idle" && !closing ? CAM.LEAN * (1 - down) : 0;
    camera.position.copy(pos).add(new THREE.Vector3(leaning.x * leanK, leaning.y * leanK * 0.5, 0));
    camera.lookAt(target);
    camera.setViewOffset(viewWidth, viewHeight, shift, lift, viewWidth, viewHeight);
    camera.updateMatrixWorld(true);

    beamUniforms.uTime.value = clock;
    sparkUniforms.uTime.value = clock;
    if (down > 0 || beamTurned) {
      const end = craftBeam ?? wallTop;
      shapeBeam(corners(cellsHalf, TABLE.YAW * (1 - down)), wallTop.map((p, i) => mixV(p, end[i], down)));
      beamTurned = down > 0;
    }
    beamUniforms.uIntensity.value = beamOn * HOLO.BEAM * (dark ? 1.25 : 0.95);
    beam.visible = beamOn > 0.001;
    const joy = 1 - clamp01((clock - cheered) / HOLO.CHEER);
    sparkUniforms.uJoy.value = joy;
    sparkUniforms.uOn.value = beamOn * (1 - down * 0.6 + joy * 1.6);
    sparks.visible = beamOn > 0.001;

    // The sheets of the collection.
    turn += (turnWanted - turn) * (1 - Math.exp(-dt / 0.16));
    if (Math.abs(turnWanted - turn) < 0.0005) turn = turnWanted;
    const wall = contentOn * (1 - clamp01(craft * 1.8));
    for (const s of sheets) {
      const p = sheetPlace(s.index, turn, sheetCount, sheetColumns);
      const up = (raised.get(s.id) ?? 0) + ((picked === s.id ? 1 : 0) - (raised.get(s.id) ?? 0)) * (1 - Math.exp(-dt / 0.18));
      raised.set(s.id, up);
      // They come up out of the table one after another.
      const own = easeOut(clamp01(contentOn * 1.6 - Math.min(0.6, (s.index % (SHEETS.ROWS * SHEETS.COLUMNS)) * 0.075)));
      const rise = 1 - own;
      const flying = arriving?.id === s.id ? 1 - easeInOut(clamp01((clock - arriving.at) / SHEETS.ARRIVE)) : 0;
      const bob = Math.sin(clock * 0.9 + s.index * 1.7) * SHEETS.BOB;
      euler.set(SHEETS.TILT * (1 - flying), p.yaw * (1 - flying), 0, "YXZ");
      at.set(p.x * (1 - rise * 0.5), p.y + bob - rise * (p.y - topY) * 0.7, p.z + up * SHEETS.LIFT);
      if (flying > 0) at.lerp(new THREE.Vector3(0, 1.9, 2.2), flying);
      matrix.compose(at, quaternion.setFromEuler(euler), one);
      const w = SHEETS.WIDTH / 2;
      const h = SHEETS.HEIGHT / 2;
      const opacity = flying > 0 ? contentOn : p.shown * wall * own;
      lay(s.el, SHEETS.PX[0], SHEETS.PX[1], [toScreen(-w, h, 0, matrix), toScreen(w, h, 0, matrix), toScreen(w, -h, 0, matrix), toScreen(-w, -h, 0, matrix)], opacity);
    }
    if (arriving && clock - arriving.at > SHEETS.ARRIVE) arriving = null;

    // The cells on the wood.
    if (cells) {
      const on = cellsOnTop(cells.rows, cells.columns);
      const l = (on.left - 0.5) * TABLE.SIDE;
      const r = l + on.width * TABLE.SIDE;
      const f = (on.top - 0.5) * TABLE.SIDE;
      const n = f + on.height * TABLE.SIDE;
      turned.updateWorldMatrix(true, false);
      const m = turned.matrixWorld;
      const visible = clamp01((craft - 0.55) / 0.35) * clamp01((morph - 0.9) / 0.1) * (closing ? contentOn : 1);
      lay(cells.el, cells.el.offsetWidth, cells.el.offsetHeight, [toScreen(l, size.h, f, m), toScreen(r, size.h, f, m), toScreen(r, size.h, n, m), toScreen(l, size.h, n, m)], visible);
    }

    renderer.render(scene, camera);
    if (!started) {
      stamp("first-frame");
      started = true;
      opts.onStarted();
    }
  };

  const skip = () => {
    if (phase === "open") t = Math.max(t, OPEN.END);
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === "mouse") lean.set((e.clientX / viewWidth) * 2 - 1, -((e.clientY / viewHeight) * 2 - 1));
  };
  const onAny = () => skip();
  window.addEventListener("pointermove", onMove, { passive: true });
  canvas.addEventListener("pointerdown", onAny);
  window.addEventListener("wheel", onAny, { passive: true });
  window.addEventListener("keydown", onAny);

  applyScheme();
  shape(opts.from ? 0 : 1);
  placeBook(book, start, rest, opts.from ? 0 : 1, 0);
  camera.position.set(...CAM.BOOK.position);
  camera.lookAt(new THREE.Vector3(...CAM.BOOK.target));
  try {
    await renderer.compileAsync(scene, camera);
  } catch {
    // Older drivers: compile on first use.
  }
  stamp("compiled");
  last = performance.now();
  frameId = requestAnimationFrame(renderFrame);

  // Dev and verification probe.
  const probe = { stats: () => ({ phase, t: Number(t.toFixed(2)), craft: Number(craft.toFixed(2)), turn: Number(turn.toFixed(2)), sheets: sheets.length, calls: renderer.info.render.calls }) };
  (window as unknown as { __rumus?: typeof probe }).__rumus = probe;

  return {
    setSheets(next, count, columns) {
      sheets = next;
      sheetCount = count;
      sheetColumns = columns;
    },
    setTurn(next, now = false) {
      turnWanted = next;
      if (now) turn = next;
    },
    setPicked(id) {
      picked = id;
    },
    arrive(id) {
      arriving = { id, at: clock };
    },
    cheer() {
      cheered = clock;
    },
    setCrafting(on) {
      crafting = on;
    },
    setCraftLayout(top, board) {
      craftTop = top;
      craftBoard = board;
      aim();
    },
    setCells(el, rows, columns) {
      const before = cells;
      cells = el ? { el, rows, columns } : null;
      if (el && before?.rows === rows && before.columns === columns) return;
      if (!el && before?.rows === 3 && before.columns === 3) return;
      const next = pixels(drawTop(el ? rows : 3, el ? columns : 3));
      topMat.uniforms.uWood.value = next;
      topTex.dispose();
      topTex = next;
    },
    setInsets(left, right, bottom = 0, top = 0) {
      insetLeft = left;
      insetRight = right;
      insetBottom = bottom;
      insetTop = top;
    },
    setScheme(nextDark, nextColors) {
      dark = nextDark;
      colors = nextColors;
      applyScheme();
    },
    skip,
    close(to) {
      return new Promise<void>((resolve) => {
        if (closing) return resolve();
        phase = "closing";
        t = Math.max(t, OPEN.END);
        closeT = 0;
        closing = { to: to ? onRect(to) : null, resolve, from: { pos: camera.position.clone(), target: craft > 0.5 && craftShot ? craftShot.target.clone() : new THREE.Vector3(...CAM.OVERVIEW.target), shift, lift } };
      });
    },
    dispose() {
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      window.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerdown", onAny);
      window.removeEventListener("wheel", onAny);
      window.removeEventListener("keydown", onAny);
      topTex.dispose();
      for (const d of disposables) d.dispose();
      renderer.dispose();
      canvas.remove();
      const w = window as unknown as { __rumus?: unknown };
      if (w.__rumus === probe) delete w.__rumus;
    },
  };
}
