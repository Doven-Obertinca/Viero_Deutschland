"use client";
import { useId, useState, type ReactNode } from "react";
import type {
  RecommendationView,
  ProjectContext,
} from "@/lib/recommendations/types";
import { projectScore } from "@/lib/recommendations/engine";
import styles from "./recommendations.module.css";
export function ProjectAssistant({
  items,
  children,
}: {
  items: RecommendationView[];
  children: ReactNode[];
}) {
  const id = useId();
  const [draft, setDraft] = useState<ProjectContext>({ area: "", finish: "" });
  const [context, setContext] = useState<ProjectContext>();
  const indexes = items
    .map((item, index) => ({
      index,
      score: projectScore(item, context),
      kind: item.kind,
    }))
    .sort(
      (a, b) =>
        Number(b.kind === "required") - Number(a.kind === "required") ||
        b.score - a.score ||
        a.index - b.index,
    );
  const hasMatches = context && indexes.some((entry) => entry.score > 0);
  return (
    <>
      <details className={styles.assistant}>
        <summary>Was planen Sie?</summary>
        <p>
          Wir helfen Ihnen, die passenden Produkte für Ihr Oberflächenprojekt zu
          finden.
        </p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setContext(draft);
          }}
        >
          <label htmlFor={`${id}-area`}>
            Anwendung
            <select
              id={`${id}-area`}
              value={draft.area}
              onChange={(event) =>
                setDraft({ ...draft, area: event.target.value })
              }
            >
              <option value="">Bitte wählen</option>
              {[
                "Innenwand",
                "Akzentwand",
                "Gewerbefläche",
                "Andere Anwendung",
              ].map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </label>
          <label htmlFor={`${id}-surface`}>
            Ungefähre Fläche (m²)
            <input
              id={`${id}-surface`}
              type="number"
              min="0.1"
              max="100000"
              step="0.1"
              placeholder="25"
              onChange={(event) =>
                setDraft({
                  ...draft,
                  surface: event.target.value
                    ? Number(event.target.value)
                    : undefined,
                })
              }
            />
          </label>
          <label htmlFor={`${id}-finish`}>
            Gewünschte Oberfläche
            <select
              id={`${id}-finish`}
              value={draft.finish}
              onChange={(event) =>
                setDraft({ ...draft, finish: event.target.value })
              }
            >
              <option value="">Bitte wählen</option>
              {[
                "Mineralisch",
                "Betonoptik",
                "Metallic",
                "Strukturiert",
                "Noch unentschlossen",
              ].map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </label>
          <label htmlFor={`${id}-substrate`}>
            Vorhandener Untergrund (optional)
            <input
              id={`${id}-substrate`}
              maxLength={180}
              value={draft.substrate ?? ""}
              onChange={(event) =>
                setDraft({ ...draft, substrate: event.target.value })
              }
            />
          </label>
          <label htmlFor={`${id}-notes`}>
            Projektnotizen (optional)
            <textarea
              id={`${id}-notes`}
              maxLength={1000}
              value={draft.notes ?? ""}
              onChange={(event) =>
                setDraft({ ...draft, notes: event.target.value })
              }
            />
          </label>
          <button className={styles.button} type="submit">
            Auswahl berücksichtigen
          </button>
        </form>
        <p className={styles.note}>
          Ihre Angaben bleiben in dieser Ansicht. Fläche, Untergrund und Notizen
          helfen bei der Beratung. Eine Mengenberechnung erfolgt erst mit
          bestätigten Verbrauchs- und Systemdaten.
        </p>
      </details>
      {context && (
        <p role="status" className={styles.note}>
          {hasMatches
            ? "Gestaltungsideen mit passenden Produktmerkmalen stehen weiter oben."
            : "Für diese Auswahl liegen keine ausreichend genauen Produktmerkmale vor. Wir zeigen weiterhin optionale Ideen aus der Kollektion."}{" "}
          Die Auswahl bestätigt keine technische Eignung.{" "}
          <a href="/showroom#beratung">Projekt persönlich besprechen</a>
        </p>
      )}
      <div className={styles.grid}>
        {indexes.slice(0, 4).map(({ index }) => (
          <div key={items[index].id}>{children[index]}</div>
        ))}
      </div>
    </>
  );
}
