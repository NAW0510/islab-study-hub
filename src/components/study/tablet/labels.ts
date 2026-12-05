import type * as THREE from "three";

/**
 * Names over the tablet's canvas, as HTML (as the full screen's 3D labels):
 * group names (regions, galaxies, suns, lobes) and terms, a term's closest
 * terms with their similarity. Placed every frame from where their keys are
 * in the room, the most important first: a term's name goes right of its
 * point, else left, above or below, wherever it clears the names already
 * placed and stays inside the free view (off the panels); the rest hide.
 */
export type LabelSpec = {
  key: string;
  text: string;
  priority: number;
  /** A group's name: set in capitals, centred on its place. */
  group: boolean;
  opacity?: number;
  /** Bold (the picked term). */
  strong?: boolean;
  /** A small figure after the name (a closest term's similarity). */
  detail?: string;
};

type Label = { el: HTMLSpanElement; width: number; height: number; look: string };
type Box = { x: number; y: number; w: number; h: number };
/** The part of the canvas left free by the panels and the top bar (pixels). */
export type LabelBounds = { left: number; top: number; right: number; bottom: number };

const GAP = 3;
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w + GAP && b.x < a.x + a.w + GAP && a.y < b.y + b.h && b.y < a.y + a.h;

export class LabelLayer {
  private readonly layer: HTMLDivElement;
  private specs: LabelSpec[] = [];
  private readonly labels = new Map<string, Label>();

  constructor(host: HTMLElement) {
    this.layer = document.createElement("div");
    this.layer.className = "tablet-labels";
    this.layer.setAttribute("aria-hidden", "true");
    host.appendChild(this.layer);
  }

  get count() {
    let shown = 0;
    for (const { el } of this.labels.values()) if (el.style.visibility === "visible") shown++;
    return shown;
  }

  /** Which labels there are; each is measured once it looks the way it will be placed. */
  set(specs: LabelSpec[]) {
    this.specs = specs;
    const keep = new Set(specs.map((s) => s.key));
    for (const [key, label] of this.labels) {
      if (keep.has(key)) continue;
      label.el.remove();
      this.labels.delete(key);
    }
    for (const spec of specs) {
      let label = this.labels.get(spec.key);
      if (!label) {
        const el = document.createElement("span");
        el.className = "tablet-label";
        this.layer.appendChild(el);
        label = { el, width: 0, height: 0, look: "" };
        this.labels.set(spec.key, label);
      }
      const look = `${spec.text}|${spec.detail ?? ""}|${spec.group}|${Boolean(spec.strong)}`;
      if (label.look !== look) {
        const { el } = label;
        el.replaceChildren(spec.text);
        if (spec.detail) {
          const detail = document.createElement("span");
          detail.className = "tablet-label-detail";
          detail.textContent = spec.detail;
          el.append(detail);
        }
        el.toggleAttribute("data-group", spec.group);
        el.toggleAttribute("data-selected", Boolean(spec.strong));
        label.look = look;
        label.width = el.offsetWidth;
        label.height = el.offsetHeight;
      }
      label.el.style.opacity = spec.opacity !== undefined && spec.opacity < 1 ? String(spec.opacity) : "";
    }
  }

  /** Places them for this frame; `worldOf` says where a key is in the room (null: not drawn). */
  place(camera: THREE.Camera, opacity: number, worldOf: (key: string) => THREE.Vector3 | null, max: number, size: { width: number; height: number }, bounds: LabelBounds) {
    const visible = opacity > 0.01;
    this.layer.style.opacity = visible ? String(opacity) : "0";
    if (!visible) return;
    const left = bounds.left + 4;
    const top = bounds.top + 4;
    const right = bounds.right - 4;
    const bottom = bounds.bottom - 4;
    const placed: Box[] = [];
    const chosen = new Map<string, Box>();
    for (const spec of [...this.specs].sort((a, b) => b.priority - a.priority)) {
      if (chosen.size >= max) break;
      const label = this.labels.get(spec.key);
      const at = label ? worldOf(spec.key) : null;
      if (!label || !at) continue;
      const v = at.project(camera);
      if (v.z < -1 || v.z > 1) continue;
      const sx = ((v.x + 1) / 2) * size.width;
      const sy = ((1 - v.y) / 2) * size.height;
      const { width: w, height: h } = label;
      const candidates: Box[] = spec.group
        ? [{ x: Math.min(Math.max(sx - w / 2, left), right - w), y: sy - h / 2, w, h }]
        : [
            { x: sx + 9, y: sy - h / 2, w, h },
            { x: sx - 9 - w, y: sy - h / 2, w, h },
            { x: sx - w / 2, y: sy - h - 7, w, h },
            { x: sx - w / 2, y: sy + 7, w, h },
          ];
      const box = candidates.find((c) => c.x >= left && c.y >= top && c.x + c.w <= right && c.y + c.h <= bottom && !placed.some((p) => overlaps(c, p)));
      if (!box) continue;
      placed.push(box);
      chosen.set(spec.key, box);
    }
    for (const [id, { el }] of this.labels) {
      const box = chosen.get(id);
      if (box) {
        el.style.transform = `translate(${Math.round(box.x)}px, ${Math.round(box.y)}px)`;
        el.style.visibility = "visible";
      } else el.style.visibility = "hidden";
    }
  }

  dispose() {
    this.layer.remove();
  }
}

/** A similarity as the panels write it (cosine of the real embeddings, two decimals). */
export const similarityText = (similarity: number) => similarity.toFixed(2);
