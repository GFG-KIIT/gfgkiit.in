import s from "@/components/events/events.module.css";
import { MetalSlot } from "@/components/metal/MetalSlot";
import lost from "@/components/site/NotFound.module.css";
import { ButtonLink } from "@/components/site/ui";
import { site } from "@/lib/content";

export default function NoSuchPass() {
  return (
    <main id="main" className={`studio wrap ${lost.lost}`}>
      <MetalSlot shape="ticket" className={lost.metal} />
      <div className={s.missing}>
        <h1 className="t-hero">We can&apos;t find that pass</h1>
        <p className="t-lead">The link may have lost its end on the way here, or there&apos;s a newer pass in your mail. Passes also stop opening six months after the event.</p>
        <p>Still stuck? Write to <a href={`mailto:${site.email}`}>{site.email}</a> and we&apos;ll look it up.</p>
        <ButtonLink href="/events">See the events</ButtonLink>
      </div>
    </main>
  );
}
