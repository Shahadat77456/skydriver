import { useEffect } from "react";
import { tr } from "../i18n";
import { CloseIcon } from "./Icons";

type Props = {
  open: boolean;
  onClose: () => void;
};

const FEATURES = [
  { icon: "💬", title: "Chat and voice", text: "Type or hold the mic to talk. Replies can be spoken out loud." },
  { icon: "🧠", title: "Memory (opt-in)", text: "Turn memory on in Settings to save facts and summaries. You can delete or clear them." },
  { icon: "🗂️", title: "Export (ZIP)", text: "Export chat history and memory as a ZIP. Option B saves it to Google Drive with your Apps Script URL." },
  { icon: "🔑", title: "Your own keys", text: "Add up to 10 free keys (Gemini, OpenRouter, Groq). PocketPilot switches when a key hits a limit. Qwen backup is optional." },
  { icon: "🛡️", title: "Safety checks", text: "Risky actions need Allow. Blocked requests (payments, passwords, banking) do not run." },
  { icon: "🤝", title: "AI Team", text: "Run your own AI teammates with Rakazo on a free VPS, cloud credits, or your computer." },
  { icon: "📱", title: "Phone control test (Android)", text: "Settings -> Phone control test reads the screen as text and runs tap, type, scroll, back and open app on a test screen." },
  { icon: "📱", title: "Works as a phone app", text: "Install from the browser for a full-screen app. iPhone guide: Add to Home Screen, Siri shortcut and Apple's Voice Control. History stays on your device." },
  { icon: "🔁", title: "Recipes", text: "Save the steps of a finished task and replay them without AI. Every step still needs Allow." },
  { icon: "⏹️", title: "STOP any time", text: "The STOP button cancels the current task and voice." },
];

export default function FeaturesModal({ open, onClose }: Props) {
  useEffect(() => {
    if (!open) return;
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
        aria-labelledby="features-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="panel-header">
          <h2 id="features-title">PocketPilot features</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label={tr("settings.close")}
            onClick={onClose}
          >
            <CloseIcon size={20} />
          </button>
        </header>
        <div className="settings-stack">
          {FEATURES.map((f) => (
            <div key={f.title} className="feature-row">
              <span className="feature-icon" aria-hidden="true">{f.icon}</span>
              <div className="feature-copy">
                <span className="setting-label">{f.title}</span>
                <small className="setting-hint">{f.text}</small>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
