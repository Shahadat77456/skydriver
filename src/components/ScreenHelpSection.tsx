import { useState } from "react";
import { apiFetch } from "../lib/api";
import { getDeviceToken } from "../lib/device";


export default function ScreenHelpSection() {
  const [token, setToken] = useState("");
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [showSteps, setShowSteps] = useState(false);

  async function mint() {
    if (busy) return;
    setBusy(true);
    setStatus("Creating token...");
    try {
      const res = await apiFetch("/api/shot/pair", {
        method: "POST",
        headers: { "x-device-token": getDeviceToken() },
      });
      const data = (await res.json()) as { ok?: boolean; token?: string; expiresAt?: number; error?: string };
      if (!res.ok || !data.ok || !data.token) {
        setStatus(`Failed: ${data.error ?? res.status}`);
        setBusy(false);
        return;
      }
      setToken(data.token);
      setExpiresAt(data.expiresAt ?? null);
      setStatus("Token ready. Copy it into your Shortcut.");
    } catch {
      setStatus("Network error.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="setting-field">
      <span className="setting-label">Screen help (Phase 7)</span>
      <small className="setting-hint">
        Android: share a screenshot to Skydriver and it explains the screen. iOS: build a Shortcut that posts the screenshot to the server.
      </small>

      <div className="action-card-buttons" style={{ marginTop: 8 }}>
        <button type="button" className="btn-3d btn-cancel" onClick={mint} disabled={busy}>
          {busy ? "Working..." : "Create pairing token"}
        </button>
      </div>

      {token && (
        <div className="setting-field" style={{ marginTop: 8 }}>
          <span className="setting-label">Pairing token</span>
          <input
            type="text"
            className="setting-input"
            value={token}
            readOnly
            onFocus={(e) => e.currentTarget.select()}
          />
          <small className="setting-hint">
            {expiresAt
              ? `Expires ${new Date(expiresAt).toLocaleString()}. One-time use.`
              : "One-time use."}
          </small>
        </div>
      )}

      {status && <small className="setting-hint">{status}</small>}

      <details className="setting-field" style={{ marginTop: 8 }} open={showSteps}>
        <summary
          className="setting-label"
          style={{ cursor: "pointer" }}
          onClick={(e) => {
            e.preventDefault();
            setShowSteps((v) => !v);
          }}
        >
          How to build the iOS Shortcut
        </summary>
        <ol className="setting-hint" style={{ paddingLeft: 18, marginTop: 6 }}>
          <li>Open the Shortcuts app and create a new Shortcut.</li>
          <li>Add action "Take Screenshot".</li>
          <li>Add action "Get Contents of URL".</li>
          <li>Set URL to your Skydriver preview URL + <code>/api/shot</code>.</li>
          <li>Set Method to POST.</li>
          <li>Set Request Body to Form, and add a file field named <code>file</code> with the screenshot.</li>
          <li>Add a header <code>x-shot-token</code> with the pairing token above.</li>
          <li>Add "Show Result" to display the answer.</li>
        </ol>
        <small className="setting-hint">
          Each token works once. Create a new token when it expires or is used.
        </small>
      </details>
    </div>
  );
}
