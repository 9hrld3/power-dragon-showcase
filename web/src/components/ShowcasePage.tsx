import Image from "next/image";
import { PieceExplorer } from "./PieceExplorer";
import { ProductViewer } from "./viewer/ProductViewer";
import type { Messages } from "@/content/messages";
import { DETAILS } from "@/content/showcase";
import styles from "./showcase-page.module.css";

export function ShowcasePage({ messages }: { messages: Messages }) {
  return (
    <>
      <header className={styles.header}>
        <Image src="/brand/wordmark.webp" alt={messages.site.brandAlt} width={563} height={102} priority unoptimized />
        <a href={messages.otherLocale.href} hrefLang={messages.otherLocale.lang} lang={messages.otherLocale.lang}>
          {messages.otherLocale.label}
        </a>
      </header>
      <main>
        <section className={styles.hero}>
          <div className={styles.heroText}>
            <h1>{messages.hero.title}</h1>
            <p>{messages.hero.intro}</p>
            <a href="#piezas">{messages.hero.action}</a>
          </div>
          <ProductViewer
            modelUrl="/models/maniqui.glb"
            posterUrl="/posters/maniqui.webp"
            alt={messages.hero.alt}
            initialCamera={{ azimuth: 24, elevation: 4, zoom: 1.5 }}
          />
        </section>

        <section id="piezas" className={styles.section}>
          <h2>{messages.pieces.title}</h2>
          <PieceExplorer />
        </section>

        <section className={styles.section}>
          <h2>{messages.details.title}</h2>
          <div className={styles.details}>
            {DETAILS.map((detail) => (
              <figure key={detail.image}>
                <Image
                  src={`/posters/${detail.image}.webp`}
                  alt={messages.details.items[detail.image].alt}
                  width={detail.width}
                  height={detail.height}
                  unoptimized
                />
                <figcaption>{messages.details.items[detail.image].caption}</figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section className={styles.section}>
          <h2>{messages.process.title}</h2>
          <dl className={styles.process}>
            {messages.process.steps.map((step) => (
              <div key={step.name}>
                <dt>{step.name}</dt>
                <dd>{step.text}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
      <footer className={styles.footer}>
        <p>{messages.footer.credit}</p>
        <p>{messages.footer.rights}</p>
      </footer>
    </>
  );
}
