"use client";
import { useEffect } from "react";
import { Button, Empty } from "@/components/dash/parts";

export default function DashboardError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : "";
  return (
    <div role="alert">
      <Empty whole title="This page didn't load" action={<Button look="clear" onClick={() => retry()}>Try again</Button>}>
        Check your connection first. If it keeps happening, tell the tech team{digest ? ` and give them this code: ${digest}` : ""}.
      </Empty>
    </div>
  );
}
