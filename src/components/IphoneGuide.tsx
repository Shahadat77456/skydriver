import { useEffect, useRef, useState } from "react";
import { tr } from "../i18n";
import { CloseIcon } from "./Icons";
import { icloudShortcutUrl, shortcutLinkPrefix } from "../lib/deeplink";

type Props = {
  open: boolean;
  /** Skip or Done: closes the guide and remembers the choice on this device. */
  onClose: () => void;
};

const VOICE_STEPS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

/**
 * Skippable guide for iPhone. Shows Add to Home Screen, the Siri shortcut
 * (direct link when the owner added the iCloud link, otherwise the steps to
 * make it on the phone) and Apple's Voice Control. PocketPilot cannot read or
 * tap other apps on iPhone.
 */
export default function IphoneGuide({ open, onClose }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const shortcut = icloudShortcutUrl();
  const linkPrefix = shortcutLinkPrefix();
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(linkPrefix);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="modal-card glass-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="iphone-guide-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="panel-header">
          <h2 id="iphone-guide-title">{tr("iphone.title")}</h2>
          <button
            ref={closeRef}
            type="button"
            className="icon-btn"
            aria-label={tr("iphone.skip")}
            onClick={onClose}
          >
            <CloseIcon size={20} />
          </button>
        </header>

        <div className="settings-stack">
          <p className="privacy-lead">{tr("iphone.lead")}</p>

          <div className="setting-field">
            <span className="setting-label">{tr("iphone.installTitle")}</span>
            <ol className="privacy-list">
              <li>{tr("iphone.install1")}</li>
              <li>{tr("iphone.install2")}</li>
              <li>{tr("iphone.install3")}</li>
            </ol>
          </div>

          <div className="setting-field">
            <span className="setting-label">{tr("iphone.shortcutTitle")}</span>
            {shortcut ? (
              <>
                <small className="setting-hint">{tr("iphone.shortcutHint")}</small>
                <a
                  className="btn-3d btn-allow iphone-shortcut-btn"
                  href={shortcut}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {tr("iphone.shortcutButton")}
                </a>
              </>
            ) : (
              <>
                <small className="setting-hint">{tr("iphone.shortcutHint")}</small>
                <ol className="privacy-list">
                  <li>{tr("iphone.shortcutMake1")}</li>
                  <li>{tr("iphone.shortcutMake2")}</li>
                  <li>{tr("iphone.shortcutMake3", { link: linkPrefix })}</li>
                  <li>{tr("iphone.shortcutMake4")}</li>
                  <li>{tr("iphone.shortcutMake5")}</li>
                </ol>
                <div className="action-card-buttons">
                  <a className="btn-3d btn-cancel" href="shortcuts://">
                    {tr("iphone.shortcutOpen")}
                  </a>
                  <button type="button" className="btn-3d btn-cancel" onClick={() => { void copyLink(); }}>
                    {copied ? tr("iphone.shortcutCopied") : tr("iphone.shortcutCopy")}
                  </button>
                </div>
              </>
            )}
          </div>

          <div className="setting-field">
            <span className="setting-label">{tr("iphone.voiceTitle")}</span>
            <ol className="privacy-list">
              {VOICE_STEPS.map((step) => (
                <li key={step}>{tr(`iphone.voice${step}`)}</li>
              ))}
            </ol>
            <small className="setting-hint">{tr("iphone.voiceNote")}</small>
          </div>

          <div className="setting-field">
            <span className="setting-label">{tr("iphone.limitTitle")}</span>
            <small className="setting-hint">{tr("iphone.limit1")}</small>
            <small className="setting-hint">{tr("iphone.limit2")}</small>
          </div>

          <div className="action-card-buttons">
            <button type="button" className="btn-3d btn-cancel" onClick={onClose}>
              {tr("iphone.skip")}
            </button>
            <button type="button" className="btn-3d btn-allow" onClick={onClose}>
              {tr("iphone.done")}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
