import { useEffect, useRef } from "react";
import { tr } from "../i18n";
import { CloseIcon } from "./Icons";

type Props = {
  /** true when opened again from Settings after the first confirmation. */
  review: boolean;
  onAccept: () => void;
  onClose: () => void;
};

const POINTS = ["p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8"] as const;

export default function PrivacyModal({ review, onAccept, onClose }: Props) {
  const firstRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    firstRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && review) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [review, onClose]);

  return (
    <div className="modal-backdrop modal-backdrop--top">
      <section
        className="modal-card glass-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="privacy-title"
      >
        <header className="panel-header">
          <h2 id="privacy-title">{tr("privacy.title")}</h2>
          {review && (
            <button
              type="button"
              className="icon-btn"
              aria-label={tr("privacy.close")}
              onClick={onClose}
            >
              <CloseIcon size={20} />
            </button>
          )}
        </header>

        <p className="privacy-lead">{tr("privacy.lead")}</p>
        <ul className="privacy-list">
          {POINTS.map((key) => (
            <li key={key}>{tr(`privacy.${key}`)}</li>
          ))}
        </ul>

        {review ? (
          <div className="privacy-actions">
            <button type="button" className="btn-3d btn-cancel" onClick={onClose}>
              {tr("privacy.close")}
            </button>
          </div>
        ) : (
          <div className="privacy-actions">
            <button
              ref={firstRef}
              type="button"
              className="btn-3d btn-allow"
              onClick={onAccept}
            >
              {tr("privacy.accept")}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
