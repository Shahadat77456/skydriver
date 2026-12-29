import { useRef, useState, type FormEvent } from "react";
import { tr } from "../i18n";
import { CameraIcon, ImageIcon, MicIcon, SendIcon } from "./Icons";

type Props = {
  text: string;
  onTextChange: (value: string) => void;
  listening: boolean;
  busy: boolean;
  onTalkStart: () => void;
  onTalkEnd: () => void;
  onSendText: () => void;
  onPickImage: (file: File) => void;
};

export default function Composer({
  text,
  onTextChange,
  listening,
  busy,
  onTalkStart,
  onTalkEnd,
  onSendText,
  onPickImage,
}: Props) {
  const [held, setHeld] = useState(false);
  const galleryRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const pressAt = useRef(0);
  const pointerAt = useRef(0);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    onSendText();
  }

  function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) onPickImage(file);
  }

  const talking = held || listening;

  function startHold(e: React.PointerEvent<HTMLButtonElement>) {
    e.preventDefault();
    if (busy) return;
    pointerAt.current = Date.now();
    // A tap while PocketPilot listens stops it. This lets Voice Control use one tap
    // to start and one tap to send.
    if (listening) {
      onTalkEnd();
      return;
    }
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pressAt.current = Date.now();
    setHeld(true);
    onTalkStart();
  }

  function endHold() {
    if (!held) return;
    setHeld(false);
    // A short tap keeps listening until the next tap. A hold sends when released.
    if (Date.now() - pressAt.current < 400) return;
    onTalkEnd();
  }

  // Fallback for assistive tools that fire a click without pointer events.
  function handleClick() {
    if (busy) return;
    if (Date.now() - pointerAt.current < 700) return;
    if (listening) {
      onTalkEnd();
      return;
    }
    onTalkStart();
  }

  return (
    <footer className="command-dock glass-panel">
      <form className="composer-form" onSubmit={submit}>
        <input
          ref={galleryRef}
          type="file"
          accept="image/*"
          className="sr-only-input"
          aria-label={tr("composer.image")}
          onChange={pick}
        />
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only-input"
          aria-label={tr("composer.camera")}
          onChange={pick}
        />

        <div className="composer-tools">
          <button
            type="button"
            className="icon-btn"
            aria-label={tr("composer.image")}
            title={tr("composer.image")}
            disabled={busy}
            onClick={() => galleryRef.current?.click()}
          >
            <ImageIcon size={20} />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label={tr("composer.camera")}
            title={tr("composer.camera")}
            disabled={busy}
            onClick={() => cameraRef.current?.click()}
          >
            <CameraIcon size={20} />
          </button>
        </div>

        <input
          className="composer-input"
          type="text"
          value={text}
          placeholder={tr("composer.placeholder")}
          aria-label={tr("composer.label")}
          dir="auto"
          enterKeyHint="send"
          onChange={(e) => onTextChange(e.target.value)}
        />

        <button
          type="submit"
          className="send-btn"
          aria-label={tr("composer.send")}
          disabled={busy || !text.trim()}
        >
          <SendIcon size={18} />
          <span>{tr("composer.send")}</span>
        </button>
      </form>

      <button
        type="button"
        className={`hold-talk-btn${talking ? " is-listening" : ""}`}
        aria-label={tr("composer.talkLabel")}
        aria-pressed={talking}
        disabled={busy}
        onPointerDown={startHold}
        onPointerUp={endHold}
        onPointerCancel={endHold}
        onLostPointerCapture={endHold}
        onClick={handleClick}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (busy) return;
          if ((e.key === " " || e.key === "Enter") && !e.repeat) {
            e.preventDefault();
            if (listening) {
              onTalkEnd();
              return;
            }
            pressAt.current = Date.now() - 1000;
            setHeld(true);
            onTalkStart();
          }
        }}
        onKeyUp={(e) => {
          if (e.key === " " || e.key === "Enter") {
            e.preventDefault();
            endHold();
          }
        }}
      >
        <MicIcon size={20} />
        <span>{talking ? tr("composer.listening") : tr("composer.talk")}</span>
      </button>
    </footer>
  );
}
