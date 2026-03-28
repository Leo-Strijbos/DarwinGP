import { RaceCanvas } from "@/components/RaceCanvas";
import styles from "./page.module.css";

export default function Home() {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>DarwinGP</h1>
        <p className={styles.sub}>
          In your browser, a population of small neural-network drivers evolves on a new procedural
          track each generation. Ray sensors, simple physics, and lap-based fitness feed a genetic
          algorithm (crossover, mutation, elites). Press <strong>Start Evolution</strong> and let it
          run—expect on the order of <strong>10–15 generations</strong> before behaviour looks
          reasonably competent; earlier gens are mostly exploration.
        </p>
      </header>
      <RaceCanvas />
    </div>
  );
}
