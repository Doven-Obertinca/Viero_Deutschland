import styles from "./loading-indicator.module.css";

type LoadingIndicatorProps = {
  variant?: "page" | "component" | "inline";
  label?: string;
};

/** Shared fallback for route loading, Suspense and next/dynamic. */
export function LoadingIndicator({
  variant = "component",
  label = "Einen Moment bitte",
}: LoadingIndicatorProps) {
  return (
    <div
      className={`${styles.loader} ${styles[variant]}`}
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      <span className={styles.spinner} aria-hidden="true" />
      <div className={styles.copy}>
        {variant !== "inline" && (
          <p className={styles.brand}>
            Viero Germany <span>by Oberflächenwelt</span>
          </p>
        )}
        <p className={styles.label}>{label}</p>
      </div>
    </div>
  );
}
