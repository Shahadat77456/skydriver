import { useEffect, useState } from "react";
import { tr } from "../i18n";

type Props = { done: boolean; onFinished: () => void };

export default function LoadingScreen({ done, onFinished }: Props) {
  const text = tr("loading.tagline");
  const [count, setCount] = useState(0);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (count >= text.length) return;
    const t = window.setTimeout(() => setCount((c) => c + 1), 42);
    return () => window.clearTimeout(t);
  }, [count, text.length]);

  useEffect(() => {
    if (!done || count < text.length) return;
    const t = window.setTimeout(() => setLeaving(true), 350);
    return () => window.clearTimeout(t);
  }, [done, count, text.length]);

  useEffect(() => {
    if (!leaving) return;
    const t = window.setTimeout(onFinished, 420);
    return () => window.clearTimeout(t);
  }, [leaving, onFinished]);

  return (
    <div className={`boot-screen ${leaving ? "boot-screen-leave" : ""}`} role="status" aria-live="polite">
      <div className="boot-glow boot-glow-a" aria-hidden="true" />
      <div className="boot-glow boot-glow-b" aria-hidden="true" />
      <div className="boot-core">
        <div className="boot-eye" aria-hidden="true">
          <span className="boot-eye-ring boot-eye-ring-outer" />
          <span className="boot-eye-ring boot-eye-ring-inner" />
          <span className="boot-eye-iris" />
          <span className="boot-eye-pupil" />
          <span className="boot-eye-scan" />
        </div>
        <p className="boot-kicker">SKYDRIVER</p>
        <p className="boot-tagline">
          <span>{text.slice(0, count)}</span>
          <span className="boot-cursor" aria-hidden="true" />
        </p>
        <p className="boot-sub">{tr("loading.sub")}</p>
        <div className="boot-bar" aria-hidden="true">
          <span className="boot-bar-fill" />
        </div>
      </div>
    </div>
  );
}
