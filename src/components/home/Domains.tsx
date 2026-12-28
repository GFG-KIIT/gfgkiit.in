import { domains } from "@/lib/content";
import { DomainPicker } from "./DomainPicker";

/** The only reason this isn't the picker itself: the list arrives as HTML, not as script. */
export function Domains() {
  return <DomainPicker domains={domains} />;
}
