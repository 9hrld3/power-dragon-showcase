import Image from "next/image";
import type { Messages } from "@/content/messages";
import { REPOSITORY_URL } from "@/content/showcase";
import { PieceExplorer } from "./PieceExplorer";
import { TourVideo } from "./TourVideo";
import styles from "./showcase-page.module.css";

const SLEEVE_VERSIONS = [1, 2, 3];

export function ShowcasePage({ messages }: { messages: Messages }) {
  const { site, otherLocale, hero, challenge, versions, sleeve, pieces, process, footer } = messages;
  return (
    <>
      <header className={styles.header}>
        <Image src="/brand/wordmark.webp" alt={site.brandAlt} width={563} height={102} priority unoptimized />
        <a href={otherLocale.href} hrefLang={otherLocale.lang} lang={otherLocale.lang}>
          {otherLocale.label}
        </a>
      </header>
      <main>
        <section className={styles.hero}>
          <div className={styles.heroText}>
            <h1>{hero.title}</h1>
            <p>{hero.intro}</p>
            <a href={hero.href}>{hero.action}</a>
          </div>
          <TourVideo label={hero.alt} />
        </section>

        <section className={styles.section}>
          <h2>{challenge.title}</h2>
          <p className={styles.lead}>{challenge.text}</p>
        </section>

        <section className={styles.section}>
          <h2>{versions.title}</h2>
          <div className={styles.versions}>
            {versions.items.map((item) => (
              <figure key={item.image}>
                <Image src={`/case/${item.image}.webp`} alt="" width={960} height={600} unoptimized />
                <figcaption>{item.caption}</figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section className={styles.section}>
          <h2>{sleeve.title}</h2>
          <p className={styles.lead}>{sleeve.text}</p>
          <div className={styles.sleeves}>
            {SLEEVE_VERSIONS.map((version) => (
              <Image
                key={version}
                src={`/case/rodillera-v${version}.webp`}
                alt={sleeve.alt(version)}
                width={600}
                height={600}
                unoptimized
              />
            ))}
          </div>
        </section>

        <section className={styles.section}>
          <h2>{pieces.title}</h2>
          <PieceExplorer />
        </section>

        <section className={styles.section}>
          <h2>{process.title}</h2>
          <dl className={styles.process}>
            {process.steps.map((step) => (
              <div key={step.name}>
                <dt>{step.name}</dt>
                <dd>{step.text}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
      <footer className={styles.footer}>
        <a href={REPOSITORY_URL}>{footer.source}</a>
        <p>{footer.rights}</p>
        <p className={styles.credit}>
          <Image src="/brand/ecuador.svg" alt={footer.flagAlt} width={32} height={24} unoptimized />
          {footer.credit}
        </p>
      </footer>
    </>
  );
}
