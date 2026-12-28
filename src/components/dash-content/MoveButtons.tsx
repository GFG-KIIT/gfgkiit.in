import { ArrowDown, ArrowUp } from "lucide-react";
import { moveRow } from "@/app/dashboard/content/actions";
import { InlineAction } from "@/components/dash";

/** Up and down in a list. The ends lose the button that would do nothing. */
export const MoveButtons = ({ list, id, name, first, last }: { list: "alumni" | "companies"; id: string; name: string; first: boolean; last: boolean }) => (
  <>
    {!first && <InlineAction action={moveRow} fields={{ list, id, by: -1 }} about={name} sending="…"><ArrowUp size={18} aria-hidden="true" /><span className="sr-only">Move up</span></InlineAction>}
    {!last && <InlineAction action={moveRow} fields={{ list, id, by: 1 }} about={name} sending="…"><ArrowDown size={18} aria-hidden="true" /><span className="sr-only">Move down</span></InlineAction>}
  </>
);
