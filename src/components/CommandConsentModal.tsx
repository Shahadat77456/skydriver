import { tr } from "../i18n";

type Props = {
  onAccept: () => void;
  onClose: () => void;
};

export default function CommandConsentModal({ onAccept, onClose }: Props) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={tr("consent.title")}>
      <div className="modal-card consent-card">
        <p className="modal-kicker">Skydriver</p>
        <h2 className="modal-title">{tr("consent.title")}</h2>
        <p className="modal-body">{tr("consent.body")}</p>
        <div className="consent-points">
          <p className="consent-point"><span className="consent-dot" aria-hidden="true" />Microphone, camera, or location are used only when you use a feature that needs them.</p>
          <p className="consent-point"><span className="consent-dot" aria-hidden="true" />Chat cannot control other apps or your private inbox yet. On Android, phone control is tested in Settings on test screens only.</p>
          <p className="consent-point"><span className="consent-dot" aria-hidden="true" />You are responsible for the commands you give.</p>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>{tr("consent.cancel")}</button>
          <button type="button" className="btn-primary" onClick={onAccept}>{tr("consent.accept")}</button>
        </div>
      </div>
    </div>
  );
}
