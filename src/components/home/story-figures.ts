/** x, y, radius in a 600 by 600 box. */
export type Drop = [number, number, number];
export const COUNT = 88;
const CROWD = 58;
const drops = (at: (i: number) => Drop) => Array.from({ length: COUNT }, (_, i) => at(i).map((v) => Math.round(v * 10) / 10) as Drop);
const TAU = Math.PI * 2;

/** Golden angle: any number of drops, evenly spread over a disc. */
const spread = (k: number, count: number, reach: number): [number, number] => {
  const d = reach * Math.sqrt((k + 0.5) / count);
  return [300 + Math.cos(k * 2.39996) * d, 300 + Math.sin(k * 2.39996) * d];
};
/** Points along a hook and a stem: a question mark. */
const question = (u: number): [number, number] => {
  if (u > 0.78) return [300, 330 + ((u - 0.78) / 0.22) * 74];
  const a = Math.PI * (1.04 + (u / 0.78) * 1.44);
  return [300 + Math.cos(a) * 122, 208 + Math.sin(a) * 122];
};
/** Round the edge of a speech bubble, then down into its tail. */
const bubble = (u: number): [number, number] => {
  const a = u * TAU;
  const box = (Math.abs(Math.cos(a)) ** 3.4 + Math.abs(Math.sin(a)) ** 3.4) ** (-1 / 3.4);
  return [300 + Math.cos(a) * box * 226, 262 + Math.sin(a) * box * 164];
};

/** What the same drops did each year. Drop 0 is the green one. A year without a figure rests as one pool. */
export const figures: Record<string, Drop[]> = {
  // the first twenty
  "2020": drops((i) => [...spread(i % 20, 20, 218), i < 20 ? 27 + ((i * 7) % 5) * 2.4 : 8]),
  // a crowd, each on their own spot
  "2021": drops((i) => [...spread(((i % CROWD) * 5 + 13) % CROWD, CROWD, 262), 18 + ((((i % CROWD) * 5 + 13) * 7) % 5) * 1.5]),
  // ask me anything
  "2022": drops((i) => (i === 0 ? [300, 494, 36] : [...question((i - 1) / (COUNT - 2)), 27])),
  // a chatbot, thinking: the green one is the first of its three dots
  "2023": drops((i) => {
    if (i < 3) return [204 + i * 96, 262, 30];
    const tail = i - (COUNT - 6);
    if (tail >= 0) return [186 - tail * 9, 440 + tail * 13, 25 - tail * 2.6];
    return [...bubble((i - 3) / (COUNT - 9)), 22];
  }),
  // three links of a chain
  "2024": drops((i) => {
    if (i === 0) return [300, 300, 26];
    const [link, k] = [(i - 1) % 3, Math.floor((i - 1) / 3)];
    const a = (k / 29) * TAU;
    return [126 + link * 174 + Math.cos(a) * 95, 416 - link * 116 + Math.sin(a) * 95, 19];
  }),
  // a padlock, and the green one is its keyhole
  "2025": drops((i) => {
    if (i === 0) return [300, 392, 34];
    if (i < 32) {
      // up one side, over the top, down the other
      const u = ((i - 1) / 30) * 2 - 1, side = Math.max(0, Math.abs(u) - 0.7) / 0.3, a = Math.PI * (1.5 + (Math.max(-0.7, Math.min(0.7, u)) / 0.7) * 0.5);
      return [300 + Math.cos(a) * 100, 190 + Math.sin(a) * 100 + side * 70, 20];
    }
    const a = ((i - 32) / (COUNT - 32)) * TAU, box = (Math.abs(Math.cos(a)) ** 5 + Math.abs(Math.sin(a)) ** 5) ** (-1 / 5);
    return [300 + Math.cos(a) * box * 168, 398 + Math.sin(a) * box * 130, 25];
  }),
  // it passed
  "2026": drops((i) => {
    if (i === 0) return [500, 142, 42];
    const u = (i - 1) / (COUNT - 2);
    return u < 0.34 ? [104 + (u / 0.34) * 132, 324 + (u / 0.34) * 136, 36] : [236 + ((u - 0.34) / 0.66) * 226, 460 - ((u - 0.34) / 0.66) * 272, 36];
  }),
  // one thing everybody uses
  Now: drops((i) => {
    if (i === 0) return [448, 210, 48];
    if (i === 1) return [300, 306, 178];
    const a = (i / (COUNT - 2)) * TAU;
    return [300 + Math.cos(a) * (142 + Math.sin(a * 3) * 16), 306 + Math.sin(a) * (120 + Math.cos(a * 2) * 14), 68];
  }),
};
