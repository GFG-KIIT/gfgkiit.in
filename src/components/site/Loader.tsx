import { site } from "@/lib/content";
import { Screen } from "./loader/Screen";

/**
 * One drop of metal becomes the mark, once per visit, then hands over to the page.
 * Anything waiting for it checks `document.documentElement.dataset.loaded` or listens for "gfg:loaded" on window.
 */
export function Loader() {
  return <Screen name={site.name} />;
}
