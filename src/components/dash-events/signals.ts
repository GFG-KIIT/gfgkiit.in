"use client";
import { useSyncExternalStore } from "react";

/** A short sound and a buzz for each kind of answer, so the volunteer can keep looking at the queue. */
export type Signal = "yes" | "again" | "no";
const KEY = "gfg-door-quiet";
const watchers = new Set<() => void>();
const isQuiet = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };
const watch = (w: () => void) => { watchers.add(w); return () => void watchers.delete(w); };
export const useQuiet = () => useSyncExternalStore(watch, isQuiet, () => false);
export function setQuiet(quiet: boolean) {
  try { localStorage.setItem(KEY, quiet ? "1" : "0"); } catch {}
  watchers.forEach((w) => w());
}

let audio: AudioContext | undefined;
/** Browsers allow sound only after a touch, so the scanner calls this on every one. */
export function wakeSound() {
  try { audio ??= new AudioContext(); void audio.resume(); } catch {}
}
const tunes: Record<Signal, [hertz: number, from: number, length: number][]> = {
  yes: [[880, 0, 0.09], [1320, 0.09, 0.14]],
  again: [[660, 0, 0.1], [660, 0.17, 0.1]],
  no: [[196, 0, 0.4]],
};
const buzzes: Record<Signal, number[]> = { yes: [70], again: [70, 70, 70], no: [350] };

export function signal(kind: Signal) {
  try { navigator.vibrate?.(buzzes[kind]); } catch {}
  if (isQuiet() || audio?.state !== "running") return;
  for (const [hertz, from, length] of tunes[kind]) {
    const tone = audio.createOscillator(), level = audio.createGain(), at = audio.currentTime + from;
    tone.type = kind === "no" ? "square" : "sine";
    tone.frequency.value = hertz;
    level.gain.setValueAtTime(kind === "no" ? 0.12 : 0.3, at);
    level.gain.exponentialRampToValueAtTime(0.001, at + length);
    tone.connect(level).connect(audio.destination);
    tone.start(at);
    tone.stop(at + length);
  }
}
