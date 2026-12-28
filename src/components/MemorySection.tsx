import { useState } from "react";
import { tr } from "../i18n";
import type { MemoryFact, MemorySummary } from "../lib/memory";

type Props = {
  enabled: boolean;
  facts: MemoryFact[];
  summaries: MemorySummary[];
  onToggle: (next: boolean) => void;
  onDelete: (id: string) => void;
  onClear: () => void;
  onBackup: () => void;
  onExport: () => void;
  exportStatus?: string;
  gdriveAppsScriptUrl?: string;
  onGdriveAppsScriptUrl?: (v: string) => void;
};

export default function MemorySection({
  enabled,
  facts,
  summaries,
  onToggle,
  onDelete,
  onClear,
  onBackup,
  onExport,
  exportStatus,
  gdriveAppsScriptUrl,
  onGdriveAppsScriptUrl,
}: Props) {
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <div className="setting-field">
      <span className="setting-label">{tr("memory.title")}</span>
      <small className="setting-hint">{tr("memory.hint")}</small>

      <label className="setting-toggle">
        <span>{tr("memory.toggle")}</span>
        <input
          type="checkbox"
          role="switch"
          checked={enabled}
          onChange={(e) => onToggle(e.target.checked)}
        />
      </label>

      <small className="setting-hint">
        {enabled ? tr("memory.status.on") : tr("memory.status.off")}
      </small>

      {enabled && (
        <>
          <div className="memory-list" role="list">
            {facts.length === 0 && summaries.length === 0 && (
              <small className="setting-hint">{tr("memory.empty")}</small>
            )}
            {facts.map((f) => (
              <div key={f.id} className="memory-item" role="listitem">
                <span className="memory-text">{f.text}</span>
                <button
                  type="button"
                  className="btn-3d btn-cancel memory-delete"
                  onClick={() => onDelete(f.id)}
                  aria-label={tr("memory.delete")}
                >
                  {tr("memory.delete")}
                </button>
              </div>
            ))}
            {summaries.map((s) => (
              <div key={s.id} className="memory-item memory-summary" role="listitem">
                <span className="memory-text">{s.text}</span>
                <small className="setting-hint">{tr("memory.summaryLabel")}</small>
              </div>
            ))}
          </div>

          <div className="memory-actions">
            <button type="button" className="btn-3d btn-cancel" onClick={onBackup}>
              {tr("memory.backup")}
            </button>
            <button type="button" className="btn-3d btn-cancel" onClick={onExport}>
              Export memory + chat (ZIP)
            </button>
            {confirmClear ? (
              <>
                <button
                  type="button"
                  className="btn-3d btn-cancel btn-danger-3d"
                  onClick={() => {
                    onClear();
                    setConfirmClear(false);
                  }}
                >
                  {tr("memory.clearYes")}
                </button>
                <button
                  type="button"
                  className="btn-3d btn-cancel"
                  onClick={() => setConfirmClear(false)}
                >
                  {tr("memory.clearNo")}
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn-3d btn-cancel btn-danger-3d"
                onClick={() => setConfirmClear(true)}
              >
                {tr("memory.clear")}
              </button>
            )}
          </div>

          {exportStatus && (
            <small className="setting-hint" role="status" aria-live="polite">
              {exportStatus}
            </small>
          )}

          <details className="setting-field memory-drive">
            <summary className="setting-label" style={{ cursor: "pointer" }}>
              Google Drive backup (Option B)
            </summary>
            <small className="setting-hint">
              Paste your free Google Apps Script web app URL. The script saves the ZIP to your Drive.
            </small>
            <input
              type="url"
              className="setting-input"
              value={gdriveAppsScriptUrl ?? ""}
              onChange={(e) => onGdriveAppsScriptUrl?.(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
            />
          </details>
        </>
      )}
    </div>
  );
}