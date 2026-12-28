import { tr } from "../i18n";
import type { Message } from "../lib/types";
import ActionCard3D from "./ActionCard3D";

type Props = {
  messages: Message[];
  onAllow: (message: Message) => void;
  onCancel: (message: Message) => void;
  onExample: (text: string) => void;
};

const EXAMPLES = ["app.example1", "app.example2", "app.example3", "app.example4"] as const;

export default function ChatThread({ messages, onAllow, onCancel, onExample }: Props) {
  if (messages.length === 0) {
    return (
      <section aria-label={tr("app.demoTitle")} className="empty-state">
        <div className="greeting-block">
          <p className="greeting-kicker">Skydriver</p>
          <h2 className="greeting-title">{tr("greeting.title")}</h2>
          <p className="greeting-body">{tr("greeting.body")}</p>
        </div>
        <p className="section-caption">{tr("app.demoTitle")}</p>
        <div className="demo-grid">
          {EXAMPLES.map((key) => (
            <button key={key} type="button" className="demo-chip" onClick={() => onExample(tr(key))}>
              {tr(key)}
            </button>
          ))}
        </div>
      </section>
    );
  }

  return (
    <ol className="chat-list" aria-label={tr("role.agent")} aria-live="polite">
      {messages.map((m) => (
        <li key={m.id} className={`chat-item chat-item-${m.role}`}>
          <div className={`chat-bubble chat-bubble-${m.role}`}>
            {m.role === "system" && <span className="sr-only">{tr("role.system")}: </span>}
            {m.kind === "action" && m.action ? (
              <ActionCard3D
                action={m.action}
                state={m.actionState ?? "pending"}
                onAllow={() => onAllow(m)}
                onCancel={() => onCancel(m)}
              />
            ) : (
              <>
                {m.image && <img className="chat-image-preview" src={m.image} alt={tr("image.alt")} />}
                {m.kind === "voice" && !m.text ? (
                  <p className="voice-note">{tr("chat.voice")}</p>
                ) : (
                  m.text && (
                    <p dir="auto">
                      {m.role === "agent" && <span className="who">{tr("role.agent")}: </span>}
                      {m.text}
                    </p>
                  )
                )}
              </>
            )}
            {m.role !== "system" && m.kind !== "action" && (
              <time className="at" dateTime={new Date(m.at).toISOString()}>
                {new Date(m.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </time>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
