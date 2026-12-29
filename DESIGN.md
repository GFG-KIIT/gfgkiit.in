# GFG KIIT design system: Liquid metal

Chosen by the president who had it built, after seeing four others. The president's words win over this file.

## The idea

**One drop of metal runs through the whole site.** It lands as the loader, pulls itself into the GeeksforGeeks mark, comes apart in the hero, and then becomes whatever the page is about: a chain for blockchain, a ticket for events, an envelope for contact. It is always the same metal, on the same canvas, and it flows from one page to the next.

The chapter does the same thing: people arrive with no shape and leave as something. Never write that sentence on the site. Show it.

It should feel like the site of a beautifully made product, shot in a bright studio.

## Colour

| Token | Job |
|---|---|
| `--paper`, `--mist` | The studio: cool pearl white. Most of every page |
| `--ink`, `--quiet` | Text. Near-black with green in it |
| `--green` | The mark's own green. The mark and large shapes only |
| `--bottle` | The same green through thick glass. Links, small text, outlines. Turns light in the dark |
| `--fill`, `--glass` | Bottle for whatever carries white text: buttons, the selected drop. Never turns light |
| `--card` | White sheets: forms, tables, fields |
| `--night` | The one dark section on a page |
| `--tint`, `--shine` | Ink and light as numbers, for `rgb(var(--tint) / 0.24)`: borders and hovers |
| `--mint` | A tint, for selected states |
| `--mercury` | Polished metal, for display type and thin edges |

White, silver and one green. No second accent. `on-ink` (dark) is for sections that earn it: one per page, two on the long home page, never next to each other.

### In the dark

It became the default on 28 December 2026: the site opens dark, and light is the choice. **The same studio with the lights turned down**, not a black page: green-black paper, silver type, one soft green. Rule 1 under Never still holds: no neon, no glow.

- Never write a fixed colour for paper, text, lines or buttons. Use a token, and it works in both.
- Metal, bottle glass and shadows keep their own colours. They are things, not surfaces.
- Paper that stays paper carries `data-light`: prints, tickets, certificates, QR codes. Everything inside gets the light tokens back.
- The switch pours: a drop lands and the dark spreads as a wave, or swirls back into the button. It lives in `src/components/site/theme`. For people who ask for less motion it just changes.

## Type

**Zalando Sans Expanded** for h1 to h3, weight 450, tight. **Zalando Sans** for everything else. Sizes come from the shared classes: `t-hero`, `t-title`, `t-item`, `t-lead`, `t-small`. Nothing under 15px. Sentence case. No all-caps, no letter-spaced labels, no small label above a title. `t-metal` at most once per page, on big words only.

## Space and shape

`.wrap` for page width and edges, `--gap` between sections. Shapes behave like liquid: full pills for buttons, 20 to 32px corners on sheets, drops that merge and split. Never a sharp rectangle next to a pill. Layouts are asymmetric with a lot of air; the metal needs room to be looked at.

## Material and light

- **Chrome:** real reflections of a softbox studio. It needs dark in its reflections, or it turns into grey plastic.
- **Bottle glass:** thick, green, refracting. Always beside chrome.
- **Sheets:** white paper with a hairline and a soft shadow falling straight down. For cards and forms.
- Light comes from above and slightly left, everywhere, including CSS shadows and images.

- **Prints:** photos on white paper, held up by a bead of metal, each leaning a little.
- **Torn tickets:** a finished event is torn along one ragged line. The stub comes away as you scroll and opens the album.

## The canvas

One WebGL canvas, mounted in `src/app/(site)/layout.tsx`, fixed behind every page. Put a `<MetalSlot shape="…" />` where a page wants the metal. Pages never create another canvas. Sections on `on-paper` or `on-ink` cover it; `studio` sections let it show. Every page works with it off.

### Phones and tablets

They get the same site **with its motion**, made in ways a phone can carry while it scrolls. A still phone site loses its character (the president's call); a stuttering one is worse. A script in `<head>` marks them `html[data-lite]` before the first paint (`src/lib/lite.ts`): a coarse pointer, or a window up to 800px wide.

- **The metal is film.** `scripts/stills.mjs` films the live scene pouring from shape to shape and turning, and a worker plays it (`src/components/metal/film`), so neither it nor the scrolling waits for the other. Run that script again after changing `scene.ts`, `shapes.ts`, the domains or the history figure. A photograph lies underneath until the film is there, and stays for people who save data or ask for less motion.
- **What follows the scroll is tied to it by the browser**: `animation-timeline` in CSS, `scrub()` in `src/lib/scrub.ts`. Hands, passes, medals, tickets and pools run no script of ours between frames.
- **What reacts, reacts once**: `watchPassed()` and `swing()` start something at a stop, never on every pixel.
- No three.js, GSAP or Lenis is downloaded. Scroll effects for computers go through `onDesktop()`.
- Only `transform` and `opacity` move. No filter, blend or blur over anything large, no colour that fades while scrolling, and no animated heights: they made the page jump.
- An animation tied to the scroll keeps a layer in memory for as long as it exists. Give it `<Near />`, so it only exists around the screen.
- Prove it with `scripts/phone.mjs`. "Lost while the page moved" should stay at 0 or 1 for a whole page, and no section may move.

## Motion

Heavy liquid: slow to leave, quick through the middle, soft to land.

| What | How |
|---|---|
| Press | 160ms, scale 0.97 |
| Hover, colour | 180ms, `--ease-out` |
| Panel, menu, card detail | 280 to 420ms, `--ease-out`, from its trigger |
| Pouring, splitting, merging | 600 to 1100ms, `--ease-pour` |
| Scroll-driven | Tied to scroll, smoothed. Never on its own timer |
| Marquee | Constant and slow, never pauses (the president's call). Still for people who ask for less motion |

**Never moves:** body text, fields, buttons at rest, anything being read. No fade-up on every section. Text is never hidden while it waits for JavaScript or an observer. Reduced motion is a designed still, not a broken one.

## Copy

A sharp student talking: short, specific, a little funny. Numbers beat adjectives. No "unleash", "empower", "ignite", "where innovation meets".

## Never

1. Black page with neon green, particles, glow, emoji.
2. Flat colour blocks, cartoon mascots.
3. Rows of identical cards. If a list is even, change what differs: size, order, crop, density.
4. Glass panels as decoration. Glass is thick and green, or it isn't there.
5. Anything invented shown as fact: events, numbers, quotes, claims. Sample people always sit beside a `SampleNote`, and never beside a real company.
   Real photos appear only as prints and pools in the albums.
6. A form that claims to have sent or saved something it didn't.
