export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

type Timed = typeof globalThis & {
  ViewTimeline?: new (o: { subject: Element; axis?: string }) => AnimationTimeline;
  ScrollTimeline?: new (o: { source: Element; axis?: string }) => AnimationTimeline;
};
/**
 * Ties an animation to scrolling and leaves it to the browser, which moves it together with the page and runs no script of ours.
 * With `view`, it runs while that element crosses the screen; with `source`, as that box is scrolled sideways. Only animate transform and opacity.
 * Returns how to stop it, or null where the browser can't (then do without, or step).
 */
export function scrub(el: Element, frames: Keyframe[], by: { view: Element } | { source: Element }) {
  const { ViewTimeline, ScrollTimeline } = globalThis as Timed;
  if (!ViewTimeline || !ScrollTimeline || calm()) return null;
  const timeline = "view" in by ? new ViewTimeline({ subject: by.view }) : new ScrollTimeline({ source: by.source, axis: "x" });
  const run = el.animate(frames, { timeline, fill: "both" } as KeyframeAnimationOptions);
  return () => run.cancel();
}

/** A push on something that hangs: it swings out and settles. Starts from wherever the last swing left it. `push` is in degrees. */
export function swing(el: HTMLElement, push: number) {
  if (calm()) return;
  const now = new DOMMatrix(getComputedStyle(el).transform);
  const from = (Math.atan2(now.b, now.a) * 180) / Math.PI;
  const frames = Array.from({ length: 41 }, (_, i) => {
    const t = (i / 40) * 2.6;
    return { transform: `rotate(${((from * Math.cos(t * 5.2) + push * Math.sin(t * 5.2)) * Math.exp(-t * 1.75) * (1 - i / 40)).toFixed(2)}deg)` };
  });
  el.getAnimations().forEach((a) => a.cancel());
  el.animate(frames, { duration: 2600, easing: "linear" });
}
