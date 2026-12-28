import { LinkTabs } from "@/components/dash";

/** The two pages of this room: who we're talking to, and what we owe them. */
export const Rooms = ({ sponsors, owed }: { sponsors: number; owed: number }) => (
  <LinkTabs label="Sponsors or promises" items={[{ href: "/dashboard/sponsors", label: "Sponsors", count: sponsors }, { href: "/dashboard/sponsors/promises", label: "Promises we owe", count: owed }]} />
);
