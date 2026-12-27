import { FORMULA_CONFIG } from "@/lib/study/formulas/config";

/** The table's little sounds, made on the spot (no sound file): a wooden "tok", higher when picking up, low when refused. */

const KEY = "rumus:bunyi";
const S = FORMULA_CONFIG.sound;
let audio: AudioContext | null = null;

export function soundOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== "mati";
  } catch {
    return true;
  }
}

export function setSound(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "nyala" : "mati");
  } catch {
    // Private mode: the choice lasts until the table closes.
  }
}

export function tok(kind: "take" | "place" | "refuse") {
  beep(kind === "take" ? S.TAKE_HZ : kind === "place" ? S.PLACE_HZ : S.REFUSE_HZ, 0, kind === "refuse" ? "sawtooth" : "square");
}

/** A round finished: the same wood, three steps up. */
export function fanfare() {
  S.DONE_HZ.forEach((hz, i) => beep(hz, i * S.DONE_STEP, "square"));
}

function beep(hz: number, after: number, type: OscillatorType) {
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume();
    const t = audio.currentTime + 0.005 + after;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(hz, t);
    osc.frequency.exponentialRampToValueAtTime(hz * 0.6, t + S.SECONDS);
    gain.gain.setValueAtTime(S.GAIN, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + S.SECONDS);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + S.SECONDS + 0.02);
  } catch {
    audio = null;
  }
}
