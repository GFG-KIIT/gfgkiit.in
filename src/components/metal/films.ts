// Written by scripts/stills.mjs.
import type { PageShape } from "./shapes";
type Film = { dark: string; light: string; /** Height over width. */ tall?: number };

/** How many pictures a pour takes, and after it how many the turn takes. */
export const POURED = 14, TURNED = 14;
export const pageFilms: Record<PageShape, Film> = {
  mark: { dark: new URL("./stills/film-mark-dark.film", import.meta.url).href, light: new URL("./stills/film-mark-light.film", import.meta.url).href, tall: 0.4674 },
  orbit: { dark: new URL("./stills/film-orbit-dark.film", import.meta.url).href, light: new URL("./stills/film-orbit-light.film", import.meta.url).href, tall: 0.9286 },
  ticket: { dark: new URL("./stills/film-ticket-dark.film", import.meta.url).href, light: new URL("./stills/film-ticket-light.film", import.meta.url).href, tall: 0.6776 },
  people: { dark: new URL("./stills/film-people-dark.film", import.meta.url).href, light: new URL("./stills/film-people-light.film", import.meta.url).href, tall: 0.8739 },
  envelope: { dark: new URL("./stills/film-envelope-dark.film", import.meta.url).href, light: new URL("./stills/film-envelope-light.film", import.meta.url).href, tall: 0.6776 },
  frames: { dark: new URL("./stills/film-frames-dark.film", import.meta.url).href, light: new URL("./stills/film-frames-light.film", import.meta.url).href, tall: 0.8739 },
  steps: { dark: new URL("./stills/film-steps-dark.film", import.meta.url).href, light: new URL("./stills/film-steps-light.film", import.meta.url).href, tall: 0.9286 },
  lost: { dark: new URL("./stills/film-lost-dark.film", import.meta.url).href, light: new URL("./stills/film-lost-light.film", import.meta.url).href, tall: 0.9286 },
};
/** From each domain to the next, and from each year to the next: this many pictures. */
export const PER = 10;
export const wheelFilms: Film[] = [
  { dark: new URL("./stills/wheel-0-dark.film", import.meta.url).href, light: new URL("./stills/wheel-0-light.film", import.meta.url).href },
  { dark: new URL("./stills/wheel-1-dark.film", import.meta.url).href, light: new URL("./stills/wheel-1-light.film", import.meta.url).href },
  { dark: new URL("./stills/wheel-2-dark.film", import.meta.url).href, light: new URL("./stills/wheel-2-light.film", import.meta.url).href },
  { dark: new URL("./stills/wheel-3-dark.film", import.meta.url).href, light: new URL("./stills/wheel-3-light.film", import.meta.url).href },
  { dark: new URL("./stills/wheel-4-dark.film", import.meta.url).href, light: new URL("./stills/wheel-4-light.film", import.meta.url).href },
  { dark: new URL("./stills/wheel-5-dark.film", import.meta.url).href, light: new URL("./stills/wheel-5-light.film", import.meta.url).href },
  { dark: new URL("./stills/wheel-6-dark.film", import.meta.url).href, light: new URL("./stills/wheel-6-light.film", import.meta.url).href },
  { dark: new URL("./stills/wheel-7-dark.film", import.meta.url).href, light: new URL("./stills/wheel-7-light.film", import.meta.url).href },
  { dark: new URL("./stills/wheel-8-dark.film", import.meta.url).href, light: new URL("./stills/wheel-8-light.film", import.meta.url).href },
  { dark: new URL("./stills/wheel-9-dark.film", import.meta.url).href, light: new URL("./stills/wheel-9-light.film", import.meta.url).href },
  { dark: new URL("./stills/wheel-10-dark.film", import.meta.url).href, light: new URL("./stills/wheel-10-light.film", import.meta.url).href },
  { dark: new URL("./stills/wheel-11-dark.film", import.meta.url).href, light: new URL("./stills/wheel-11-light.film", import.meta.url).href },
  { dark: new URL("./stills/wheel-12-dark.film", import.meta.url).href, light: new URL("./stills/wheel-12-light.film", import.meta.url).href },
  { dark: new URL("./stills/wheel-13-dark.film", import.meta.url).href, light: new URL("./stills/wheel-13-light.film", import.meta.url).href },
];
export const storyFilms: Film[] = [
  { dark: new URL("./stills/story-0.film", import.meta.url).href, light: new URL("./stills/story-0.film", import.meta.url).href },
  { dark: new URL("./stills/story-1.film", import.meta.url).href, light: new URL("./stills/story-1.film", import.meta.url).href },
  { dark: new URL("./stills/story-2.film", import.meta.url).href, light: new URL("./stills/story-2.film", import.meta.url).href },
  { dark: new URL("./stills/story-3.film", import.meta.url).href, light: new URL("./stills/story-3.film", import.meta.url).href },
  { dark: new URL("./stills/story-4.film", import.meta.url).href, light: new URL("./stills/story-4.film", import.meta.url).href },
  { dark: new URL("./stills/story-5.film", import.meta.url).href, light: new URL("./stills/story-5.film", import.meta.url).href },
  { dark: new URL("./stills/story-6.film", import.meta.url).href, light: new URL("./stills/story-6.film", import.meta.url).href },
];
export const heroFilm: Film = { dark: new URL("./stills/hero-dark.film", import.meta.url).href, light: new URL("./stills/hero-light.film", import.meta.url).href };
