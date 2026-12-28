import Image from "next/image";
import { MetalSlot } from "@/components/metal/MetalSlot";
import ui from "@/components/site/ui.module.css";
import { countOf, history, site } from "@/lib/content";
import { getGoals, getProduct } from "@/lib/content-db";
import { StoryFigure } from "./StoryFigure";
import styles from "./story.module.css";

export async function Story() {
  const [goals, product] = await Promise.all([getGoals(), getProduct()]);
  return (
    <section id="story" aria-labelledby="story-title">
      <div className={`studio wrap ${styles.what}`}>
        <h2 id="story-title" className={`t-title ${styles.about}`}>{site.about}</h2>
        <MetalSlot shape="orbit" className={styles.slot} />
      </div>

      <div className={`on-paper ${styles.rest}`}>
        <div className={`wrap ${styles.made}`}>
          <div className={styles.madeWords}>
            <h2><span className={styles.reach}>{product.reach}</span> <span className="t-title">{product.line}</span></h2>
            <p className="t-lead">{product.about}</p>
            <a className={`${ui.button} ${ui.solid}`} href={product.href} target="_blank" rel="noopener">Open {product.name}</a>
          </div>
          <div className={styles.screens}>
            <Image src={product.wide.src} alt={product.wide.alt} width={product.wide.width} height={product.wide.height} sizes="(max-width: 860px) 92vw, 56vw" />
            <Image src={product.tall.src} alt={product.tall.alt} width={product.tall.width} height={product.tall.height} sizes="(max-width: 860px) 27vw, 14vw" />
          </div>
          <dl className={styles.numbers}>
            {product.numbers.map((n) => <div key={n.label}><dt>{n.label}</dt><dd>{n.value}</dd></div>)}
          </dl>
        </div>

        <div className={`wrap ${styles.history}`} data-history="">
          <header className={styles.past}>
            <h2 className="t-title">How we got here</h2>
            <p className="t-lead">Follow the green one.</p>
          </header>
          <div className={styles.stage}><StoryFigure years={history.map((h) => h.when)} /></div>
          <ol className={styles.years}>
            {history.map((h) => (
              <li key={h.when}>
                <p className={styles.year}>{h.when}</p>
                <h3 className="t-item">{h.title}</h3>
                <p className="t-lead">{h.line}</p>
              </li>
            ))}
          </ol>
        </div>

        <div className={`wrap ${styles.next}`}>
          <header>
            <h2 className="t-title">Hold us to these</h2>
            <p className="t-lead">{countOf(goals.length, "promise", "promises")}, {goals.length > 1 && "each "}next to something you can already check.</p>
          </header>
          <ol className={styles.goals}>
            {goals.map((g) => (
              <li key={g.title}>
                <div>
                  <h3 className="t-item">{g.title}</h3>
                  <p>{g.line}</p>
                </div>
                <p className={styles.proof}><span>So far</span> {g.proof}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
