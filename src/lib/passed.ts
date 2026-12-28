/**
 * Tells how many of `items` have come up past a line on the screen, given as a share of its height from the top.
 * The browser does the watching, so nothing runs on the frames in between, and a fast flick can't skip one.
 */
export function watchPassed(items: Element[], line: number, tell: (passed: number) => void) {
  const above = new Set<Element>();
  let last = -1;
  const eye = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) above.add(e.target); else above.delete(e.target);
    if (above.size !== last) tell((last = above.size));
  }, { rootMargin: `1000000px 0px ${Math.round((line - 1) * 100)}% 0px` });
  items.forEach((item) => eye.observe(item));
  return () => eye.disconnect();
}
