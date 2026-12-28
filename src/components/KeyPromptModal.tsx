import { tr } from "../i18n";
import { CloseIcon } from "./Icons";

type Props = {
  onAdd: () => void;
  onSkip: () => void;
};

export default function KeyPromptModal({ onAdd, onSkip }: Props) {
  return (
    <div className="modal-backdrop" onClick={onSkip}>
      <section
        className="modal-card glass-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="keyprompt-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="panel-header">
          <h2 id="keyprompt-title">{tr("keyPrompt.title")}</h2>
          <button type="button" className="icon-btn" aria-label={tr("settings.close")} onClick={onSkip}>
            <CloseIcon size={20} />
          </button>
        </header>
        <p className="setting-hint">{tr("keyPrompt.body")}</p>
        <div className="action-card-buttons">
          <button type="button" className="btn-3d btn-allow" onClick={onAdd}>
            {tr("keyPrompt.add")}
          </button>
          <button type="button" className="btn-3d btn-cancel" onClick={onSkip}>
            {tr("keyPrompt.skip")}
          </button>
        </div>
      </section>
    </div>
  );
}
