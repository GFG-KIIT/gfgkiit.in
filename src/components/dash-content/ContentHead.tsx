import type { ReactNode } from "react";
import { LinkTabs, PageHead } from "@/components/dash";

const tabs = [
  { href: "/dashboard/content", label: "Alumni" },
  { href: "/dashboard/content/companies", label: "Companies" },
  { href: "/dashboard/content/goals", label: "Goals" },
  { href: "/dashboard/content/numbers", label: "Numbers" },
];
export const ContentHead = ({ line, actions }: { line: ReactNode; actions?: ReactNode }) => (
  <>
    <PageHead title="Site content" line={line} actions={actions} />
    <LinkTabs label="Parts of the home page" items={tabs} />
  </>
);
