import { useState } from "react";
import { tr } from "../i18n";
import type { VaultKey, KeyProvider } from "../lib/keyVault";
import {
  MAX_KEYS,
  PROVIDERS,
  providerInfo,
  isValidKey,
  newKeyId,
  maskKey,
  rolloverAll,
  todayUtc,
} from "../lib/keyVault";

type Props = {
  vault: VaultKey[];
  onChange: (next: VaultKey[]) => void;
};

export default function AiKeysSection({ vault, onChange }: Props) {
  const keys = rolloverAll(vault);
  const [provider, setProvider] = useState<KeyProvider>("gemini");
  const [label, setLabel] = useState("");
  const [key, setKey] = useState("");
  const [model, setModel] = useState("");
  const [message, setMessage] = useState("");

  const info = providerInfo(provider);
  const full = keys.length >= MAX_KEYS;

  function addKey() {
    setMessage("");
    const value = key.trim();
    if (!value) return;
    if (!isValidKey(provider, value)) {
      setMessage(tr("keys.invalid"));
      return;
    }
    if (full) {
      setMessage(tr("keys.full"));
      return;
    }
    const entry: VaultKey = {
      id: newKeyId(),
      provider,
      label: label.trim() || info.name,
      key: value,
      model: model.trim() || info.defaultModel,
      status: "ok",
      day: todayUtc(),
      usedToday: 0,
    };
    onChange([...keys, entry]);
    setLabel("");
    setKey("");
    setModel("");
    setMessage(tr("keys.saved"));
  }

  function removeKey(id: string) {
    onChange(keys.filter((k) => k.id !== id));
    setMessage(tr("keys.removed"));
  }

  function makeFirst(id: string) {
    const idx = keys.findIndex((k) => k.id === id);
    if (idx <= 0) return;
    const next = [...keys];
    const [item] = next.splice(idx, 1);
    next.unshift(item);
    onChange(next);
  }

  return (
    <div className="setting-field keys-section">
      <span className="setting-label">{tr("keys.title")}</span>
      <p className="setting-hint">{tr("keys.hint")}</p>
      <p className="setting-hint">{tr("keys.count", { count: keys.length })}</p>

      {keys.length === 0 ? (
        <p className="setting-hint">{tr("keys.none")}</p>
      ) : (
        <ul className="key-list">
          {keys.map((k, i) => {
            const p = providerInfo(k.provider);
            const rolled = rolloverAll([k])[0];
            const lightClass =
              rolled.status === "ok"
                ? "key-light key-light--ok"
                : "key-light key-light--bad";
            const statusText =
              rolled.status === "ok"
                ? tr("keys.light.ready")
                : rolled.status === "limited"
                ? tr("keys.light.limited")
                : tr("keys.light.invalid");
            return (
              <li key={k.id} className="key-row">
                <span className={lightClass} aria-label={statusText} title={statusText} />
                <div className="key-row-main">
                  <strong>{k.label}</strong>
                  <span className="key-row-meta">
                    {p.name} · {k.model || tr("keys.modelPlaceholder")} · {maskKey(k.key)}
                  </span>
                  <span className="key-row-meta">{tr("keys.usedToday", { count: rolled.usedToday })}</span>
                  <span className="key-row-status">{statusText}</span>
                </div>
                <div className="key-row-actions">
                  {i > 0 && (
                    <button
                      type="button"
                      className="btn-3d btn-cancel"
                      onClick={() => makeFirst(k.id)}
                    >
                      {tr("keys.makeFirst")}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-3d btn-cancel"
                    onClick={() => removeKey(k.id)}
                  >
                    {tr("keys.remove")}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="key-add">
        <span className="setting-label">{tr("keys.addTitle")}</span>
        <div className="segmented-control" role="group" aria-label={tr("keys.provider")}>
          {PROVIDERS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={provider === p.id ? "is-selected" : ""}
              aria-pressed={provider === p.id}
              onClick={() => {
                setProvider(p.id);
                setModel(p.defaultModel);
              }}
            >
              {p.name}
            </button>
          ))}
        </div>
        <input
          className="setting-input"
          type="text"
          value={label}
          placeholder={tr("keys.labelPlaceholder")}
          onChange={(e) => setLabel(e.target.value)}
        />
        <input
          className="setting-input"
          type="password"
          value={key}
          placeholder={info.placeholder}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          onChange={(e) => setKey(e.target.value)}
        />
        <input
          className="setting-input"
          type="text"
          value={model}
          placeholder={info.defaultModel || tr("keys.modelPlaceholder")}
          onChange={(e) => setModel(e.target.value)}
        />
        <a
          className="setting-link"
          href={info.keyUrl}
          target="_blank"
          rel="noreferrer noopener"
        >
          {tr("keys.getKey")} ({info.name})
        </a>
        <button
          type="button"
          className="btn-3d btn-allow"
          onClick={addKey}
          disabled={full || !key.trim()}
        >
          {tr("keys.add")}
        </button>
        {message && <p className="setting-hint" role="status" aria-live="polite">{message}</p>}
        {full && <p className="setting-hint">{tr("keys.full")}</p>}
      </div>
    </div>
  );
}
