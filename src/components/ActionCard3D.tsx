import { useState } from "react";
import type { CSSProperties, FC, PointerEvent } from "react";
import { tr } from "../i18n";
import type { ActionProposal, ActionState } from "../lib/types";
import { ShieldCheckIcon } from "./Icons";

interface ActionCard3DProps {
  action: ActionProposal;
  state: ActionState;
  onAllow: () => void;
  onCancel: () => void;
}

export const ActionCard3D: FC<ActionCard3DProps> = ({ action, state, onAllow, onCancel }) => {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, mx: 50, my: 50 });
  const pending = state === "pending";

  const handlePointerMove = (e: PointerEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * 100;
    const py = ((e.clientY - rect.top) / rect.height) * 100;
    setTilt({
      rx: Number((((50 - py) / 50) * 6).toFixed(2)),
      ry: Number((((px - 50) / 50) * 7).toFixed(2)),
      mx: Number(px.toFixed(1)),
      my: Number(py.toFixed(1)),
    });
  };

  const resetTilt = () => setTilt({ rx: 0, ry: 0, mx: 50, my: 50 });

  const riskLabel =
    action.risk === "blocked"
      ? tr("action.risk.blocked")
      : action.risk === "automatic"
        ? tr("action.risk.automatic")
        : tr("action.risk.confirm");

  const cardStyle = {
    "--card-rx": `${tilt.rx}deg`,
    "--card-ry": `${tilt.ry}deg`,
    "--mx": `${tilt.mx}%`,
    "--my": `${tilt.my}%`,
  } as CSSProperties;

  return (
    <article
      className={`action-card-3d risk-${action.risk} status-${state}`}
      style={cardStyle}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetTilt}
      role="group"
      aria-label={tr("action.title")}
    >
      <div className="action-card-sheen" aria-hidden="true" />
      <header className="action-card-head">
        <span className="action-tool-badge">
          <ShieldCheckIcon size={16} />
          <strong>{action.tool}</strong>
        </span>
        <span className={`risk-pill risk-pill-${action.risk}`}>{riskLabel}</span>
      </header>

      <p className="action-card-title" dir="auto">
        {action.title}
      </p>

      <dl className="action-spec-grid">
        <div className="action-spec-row">
          <dt>{tr("action.app")}</dt>
          <dd dir="auto">{action.app}</dd>
        </div>
        <div className="action-spec-row">
          <dt>{tr("action.content")}</dt>
          <dd className="action-content-box" dir="auto">
            {action.detail}
          </dd>
        </div>
      </dl>

      {pending ? (
        <div className="action-card-buttons">
          <button type="button" className="btn-3d btn-allow" onClick={onAllow}>
            {tr("action.allow")}
          </button>
          <button type="button" className="btn-3d btn-cancel" onClick={onCancel}>
            {tr("action.cancel")}
          </button>
        </div>
      ) : (
        <p className={`action-outcome-note state-${state}`} role="status">
          {tr(`action.state.${state}`)}
        </p>
      )}
    </article>
  );
};

export default ActionCard3D;
