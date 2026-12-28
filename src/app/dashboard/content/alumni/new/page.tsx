import { io } from "next/cache";
import { PageHead, Panel } from "@/components/dash";
import { AlumnusForm } from "@/components/dash-content/AlumnusForm";
import { requireRoom } from "@/lib/session";
import { canStore } from "@/lib/storage";

export const metadata = { title: "Add someone" };

export default async function NewAlumnusPage() {
  await requireRoom("content", "/dashboard/content/alumni/new");
  await io(); // the year has to be today's, not the build's
  return (
    <>
      <PageHead back={{ href: "/dashboard/content", label: "alumni" }} title="Add someone who graduated" line="Ask them first. Then write it with them, so every word is true." />
      <Panel><AlumnusForm canStore={canStore()} thisYear={new Date().getFullYear()} /></Panel>
    </>
  );
}
