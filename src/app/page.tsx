import { getDictionary } from "@/i18n";
import styles from "./page.module.css";

export default function Home() {
  const { home } = getDictionary();

  return (
    <main className={styles.main}>
      <p className={styles.brand}>{home.brand}</p>
      <p className={styles.label}>{home.status}</p>
      <h1 className={styles.title}>{home.title}</h1>
      <p className={styles.description}>{home.description}</p>
    </main>
  );
}
