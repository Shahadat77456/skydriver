import { useCallback, useEffect, useRef, useState } from "react";
import { tr } from "../i18n";
import { CloseIcon } from "./Icons";
import {
  formatPhoneScreen,
  getPhoneStatus,
  isPhoneControlPlatform,
  openAccessibilitySettings,
  openAppSettings,
  openPhoneApp,
  openPhoneTestScreen,
  phoneErrorKey,
  readPhoneScreen,
  type PhoneScreen,
  type PhoneStatus,
} from "../lib/phone";

const CONSENT_KEY = "skydriver.phoneConsent.v1";
const RESTRICTED_STEPS = ["1", "2", "3", "4", "5"];

type Props = {
  open: boolean;
  /** True when chat tasks may plan phone steps on the built-in test screen. */
  phoneChat: boolean;
  onPhoneChatChange: (next: boolean) => void;
  onClose: () => void;
};

export default function PhoneControlModal({ open, phoneChat, onPhoneChatChange, onClose }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const native = isPhoneControlPlatform();
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState<PhoneStatus | null>(null);
  const [screen, setScreen] = useState<PhoneScreen | null>(null);
  const [packageName, setPackageName] = useState("com.android.settings");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    try {
      setConsent(localStorage.getItem(CONSENT_KEY) === "1");
    } catch {
      setConsent(false);
    }
    setScreen(null);
    setMessage("");
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const refresh = useCallback(async () => {
    if (!native) return;
    try {
      setStatus(await getPhoneStatus());
    } catch {
      setStatus(null);
    }
  }, [native]);

  useEffect(() => {
    if (!open || !native || !consent) return;
    void refresh();
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [open, native, consent, refresh]);

  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      await task();
    } catch (error) {
      setMessage(tr(phoneErrorKey(error)));
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="modal-card glass-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="phone-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="panel-header">
          <h2 id="phone-title">{tr("phone.title")}</h2>
          <button
            ref={closeRef}
            type="button"
            className="icon-btn"
            aria-label={tr("settings.close")}
            onClick={onClose}
          >
            <CloseIcon size={20} />
          </button>
        </header>

        <div className="settings-stack">
          {!native ? (
            <p className="setting-hint">{tr("phone.webOnly")}</p>
          ) : !consent ? (
            <div className="setting-field">
              <p className="setting-hint">{tr("phone.intro")}</p>
              <p className="setting-hint">{tr("phone.never")}</p>
              <span className="setting-label">{tr("phone.consentTitle")}</span>
              <div className="consent-points">
                <p className="consent-point">
                  <span className="consent-dot" aria-hidden="true" />
                  {tr("phone.consent1")}
                </p>
                <p className="consent-point">
                  <span className="consent-dot" aria-hidden="true" />
                  {tr("phone.consent2")}
                </p>
                <p className="consent-point">
                  <span className="consent-dot" aria-hidden="true" />
                  {tr("phone.consent3")}
                </p>
                <p className="consent-point">
                  <span className="consent-dot" aria-hidden="true" />
                  {tr("phone.consent4")}
                </p>
              </div>
              <div className="action-card-buttons">
                <button type="button" className="btn-3d btn-cancel" onClick={onClose}>
                  {tr("phone.consentCancel")}
                </button>
                <button
                  type="button"
                  className="btn-3d btn-allow"
                  onClick={() => {
                    setConsent(true);
                    try {
                      localStorage.setItem(CONSENT_KEY, "1");
                    } catch {
                      // Consent still applies for this visit.
                    }
                  }}
                >
                  {tr("phone.consentAccept")}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="setting-field">
                <span className="setting-label">
                  {status?.accessibilityEnabled ? tr("phone.statusOn") : tr("phone.statusOff")}
                </span>
                <div className="action-card-buttons" style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    className="btn-3d btn-allow"
                    disabled={busy}
                    onClick={() => {
                      void run(async () => {
                        await openAccessibilitySettings();
                      });
                    }}
                  >
                    {tr("phone.openAccessibility")}
                  </button>
                  <button
                    type="button"
                    className="btn-3d btn-cancel"
                    disabled={busy}
                    onClick={() => {
                      void run(async () => {
                        await openAppSettings();
                      });
                    }}
                  >
                    {tr("phone.openAppInfo")}
                  </button>
                  <button
                    type="button"
                    className="btn-3d btn-cancel"
                    disabled={busy}
                    onClick={() => {
                      void refresh();
                    }}
                  >
                    {tr("phone.refresh")}
                  </button>
                </div>
              </div>

              <div className="setting-field">
                <label className="setting-toggle">
                  <span>{tr("phone.chatToggle")}</span>
                  <input
                    type="checkbox"
                    role="switch"
                    checked={phoneChat}
                    onChange={(e) => onPhoneChatChange(e.target.checked)}
                  />
                </label>
                <small className="setting-hint">{tr("phone.chatHint")}</small>
              </div>

              <div className="setting-field">
                <span className="setting-label">{tr("phone.restricted.title")}</span>
                <small className="setting-hint">{tr("phone.restricted.steps")}</small>
                <ol className="setting-hint" style={{ paddingLeft: 18, marginTop: 6 }}>
                  {RESTRICTED_STEPS.map((step) => (
                    <li key={step}>{tr(`phone.restricted.${step}`)}</li>
                  ))}
                </ol>
                <small className="setting-hint">{tr("phone.restricted.note")}</small>
              </div>

              <div className="setting-field">
                <span className="setting-label">{tr("phone.test.title")}</span>
                <small className="setting-hint">{tr("phone.test.hint")}</small>
                <div className="action-card-buttons" style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    className="btn-3d btn-allow"
                    disabled={busy}
                    onClick={() => {
                      void run(async () => {
                        await openPhoneTestScreen();
                      });
                    }}
                  >
                    {tr("phone.test.open")}
                  </button>
                  <button
                    type="button"
                    className="btn-3d btn-cancel"
                    disabled={busy}
                    onClick={() => {
                      void run(async () => {
                        const snap = await readPhoneScreen();
                        setScreen(snap);
                      });
                    }}
                  >
                    {busy ? tr("phone.test.reading") : tr("phone.test.read")}
                  </button>
                </div>

                <span className="setting-label" style={{ marginTop: 10 }}>
                  {tr("phone.test.package")}
                </span>
                <input
                  type="text"
                  className="setting-input"
                  value={packageName}
                  onChange={(e) => setPackageName(e.target.value)}
                  spellCheck={false}
                  autoCapitalize="none"
                  autoCorrect="off"
                />
                <div className="action-card-buttons" style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    className="btn-3d btn-cancel"
                    disabled={busy}
                    onClick={() => {
                      void run(async () => {
                        await openPhoneApp(packageName);
                      });
                    }}
                  >
                    {tr("phone.test.openApp")}
                  </button>
                </div>

                {screen && (
                  <div className="setting-field" style={{ marginTop: 10 }}>
                    <span className="setting-label">
                      {tr("phone.test.result", {
                        count: screen.elements.length,
                        pkg: screen.packageName || "?",
                      })}
                    </span>
                    {screen.elements.length === 0 ? (
                      <p className="setting-hint">{tr("phone.test.empty")}</p>
                    ) : (
                      <pre
                        className="setting-hint"
                        style={{ whiteSpace: "pre-wrap", margin: 0 }}
                      >
                        {formatPhoneScreen(screen).join("\n")}
                      </pre>
                    )}
                  </div>
                )}
              </div>

              {message && (
                <p className="setting-hint" role="status">
                  {message}
                </p>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
