import styles from './hem.module.css';

/** The scalloped, dotted edge where the cloth ends and the page begins. */
export const Hem = ({ flip = false }: { flip?: boolean }) => <div className={styles.hem} data-flip={flip || undefined} aria-hidden="true" />;
