import { tr } from "../i18n";
import { SettingsIcon, StopSquareIcon } from "./Icons";

type Props = {
  online: boolean;
  steps: number;
  maxSteps: number;
  /** AI requests made in the current task, including retries and key switches. */
  aiCalls: number;
  onSettings: () => void;
  onStop: () => void;
  onBack?: () => void;
  onForward?: () => void;
  onFeatures?: () => void;
};

export default function Header({ online, steps, maxSteps, aiCalls, onSettings, onStop, onBack, onForward, onFeatures }: Props) {
  return (
    <header className="topbar glass-panel">
      <div className="brand-cluster">
        <div className="brand-gem" aria-hidden="true">
          PP
        </div>
        <div className="brand-titles">
          <h1>{tr("app.name")}</h1>
          <div className="brand-subrow">
            <span>{tr("app.subtitle")}</span>
            <span className="brand-sep" aria-hidden="true">
              •
            </span>
            <span className="brand-online">{online ? tr("app.online") : tr("header.offline")}</span>
          </div>
        </div>
      </div>

      <div className="topbar-controls">
        <button type="button" className="icon-btn nav-btn" aria-label="Back" onClick={onBack}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>
        </button>
        <button type="button" className="icon-btn nav-btn" aria-label="Forward" onClick={onForward}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>
        </button>
        <button type="button" className="header-orb" aria-label="PocketPilot features" onClick={onFeatures}>
          <svg viewBox="0 0 80 80" width="26" height="26" aria-hidden="true">
            <defs>
              <radialGradient id="headerOrbGlow" cx="35%" cy="30%" r="60%">
                <stop offset="0%" stopColor="#e9d5ff" />
                <stop offset="40%" stopColor="#a78bfa" />
                <stop offset="100%" stopColor="#7c3aed" />
              </radialGradient>
            </defs>
            <circle cx="40" cy="40" r="30" fill="url(#headerOrbGlow)" />
            <ellipse cx="30" cy="26" rx="8" ry="5" fill="rgba(255,255,255,0.45)" />
            <circle cx="32" cy="38" r="4.5" fill="#1e1b4b" />
            <circle cx="48" cy="38" r="4.5" fill="#1e1b4b" />
            <circle cx="33.5" cy="36.5" r="1.6" fill="#fff" />
            <circle cx="49.5" cy="36.5" r="1.6" fill="#fff" />
            <path d="M28 48 Q40 58 52 48" stroke="#1e1b4b" strokeWidth="3" fill="none" strokeLinecap="round" />
          </svg>
        </button>
        <span className="step-badge">
          {tr("header.step")} {steps}/{maxSteps}
        </span>
        {aiCalls > 0 && (
          <span className="ai-calls-badge" title={tr("header.aiCallsLabel")}>
            {tr("header.aiCalls", { count: aiCalls })}
          </span>
        )}
        <button
          type="button"
          className="stop-btn-global"
          aria-label={tr("header.stopLabel")}
          onClick={onStop}
        >
          <StopSquareIcon size={16} />
          <span className="stop-btn-label-full">{tr("header.stop")}</span>
          <span className="stop-btn-label-short">{tr("header.stopShort")}</span>
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label={tr("header.settings")}
          onClick={onSettings}
        >
          <SettingsIcon size={20} />
        </button>
      </div>
    </header>
  );
}