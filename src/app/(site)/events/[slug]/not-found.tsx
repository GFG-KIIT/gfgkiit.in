import s from "@/components/events/events.module.css";
import { MetalSlot } from "@/components/metal/MetalSlot";
import lost from "@/components/site/NotFound.module.css";
import { ButtonLink } from "@/components/site/ui";

export default function NoSuchEvent() {
  return (
    <main id="main" className={`studio wrap ${lost.lost}`}>
      <MetalSlot shape="ticket" className={lost.metal} />
      <div className={s.missing}>
        <h1 className="t-hero">That event isn&apos;t on the calendar</h1>
        <p className="t-lead">Either the link is wrong or we never got the hall.</p>
        <ButtonLink href="/events">See what is</ButtonLink>
      </div>
    </main>
  );
}
