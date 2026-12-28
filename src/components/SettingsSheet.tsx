import { useEffect, useRef, useState } from "react";
import { tr } from "../i18n";
import type { Settings, Theme } from "../lib/types";
import { CloseIcon } from "./Icons";
import AiKeysSection from "./AiKeysSection";
import MemorySection from "./MemorySection";
import AiTeamSection from "./AiTeamSection";
import ScreenHelpSection from "./ScreenHelpSection";
import RecipesSection from "./RecipesSection";
import type { Recipe } from "../lib/recipes";
import type { VaultKey } from "../lib/keyVault";
import type { MemoryFact, MemorySummary } from "../lib/memory";

type Props = {
  open: boolean;
  settings: Settings;
  /** Free LLM key vault saved on this device. */
  vault: VaultKey[];
  onChange: (next: Settings) => void;
  onVaultChange: (next: VaultKey[]) => void;
  onOpenPrivacy: () => void;
  onClearHistory: () => void;
  memoryEnabled: boolean;
  memoryFacts: MemoryFact[];
  memorySummaries: MemorySummary[];
  onMemoryToggle: (next: boolean) => void;
  onMemoryDelete: (id: string) => void;
  onMemoryClear: () => void;
  onMemoryBackup: () => void;
  onMemoryExport: () => void;
  memoryExportStatus?: string;
  gdriveAppsScriptUrl?: string;
  onGdriveAppsScriptUrl?: (v: string) => void;
  // AI Team
  aiTeamChoice: "oracle" | "cloud" | "local";
  onAiTeamChoice: (c: "oracle" | "cloud" | "local") => void;
  aiTeamOracleKey: string;
  onAiTeamOracleKey: (v: string) => void;
  aiTeamCloudKey: string;
  onAiTeamCloudKey: (v: string) => void;
  onOpenPhoneControl: () => void;
  // Phase 9 recipes and the iPhone guide.
  recipes: Recipe[];
  onRunRecipe: (id: string) => void;
  onDeleteRecipe: (id: string) => void;
  onOpenIphoneGuide: () => void;
  onClose: () => void;
};

const THEMES: Theme[] = ["system", "light", "dark"];

export default function SettingsSheet({
  open,
  settings,
  vault,
  onChange,
  onVaultChange,
  onOpenPrivacy,
  onClearHistory,
  memoryEnabled,
  memoryFacts,
  memorySummaries,
  onMemoryToggle,
  onMemoryDelete,
  onMemoryClear,
  onMemoryBackup,
  onMemoryExport,
  memoryExportStatus,
  gdriveAppsScriptUrl,
  onGdriveAppsScriptUrl,
  aiTeamChoice,
  onAiTeamChoice,
  aiTeamOracleKey,
  onAiTeamOracleKey,
  aiTeamCloudKey,
  onAiTeamCloudKey,
  onOpenPhoneControl,
  recipes,
  onRunRecipe,
  onDeleteRecipe,
  onOpenIphoneGuide,
  onClose,
}: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (!open) {
      setConfirmClear(false);
      return;
    }
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // Run only when the sheet opens or closes. The parent passes a new onClose
    // function on every render; depending on it would reset the key field and
    // status message while the user is still typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="modal-card glass-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="panel-header">
          <h2 id="settings-title">{tr("settings.title")}</h2>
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
          <div className="setting-field">
            <span className="setting-label">{tr("settings.theme")}</span>
            <div className="segmented-control" role="group" aria-label={tr("settings.theme")}>
              {THEMES.map((theme) => (
                <button
                  key={theme}
                  type="button"
                  className={settings.theme === theme ? "is-selected" : ""}
                  aria-pressed={settings.theme === theme}
                  onClick={() => onChange({ ...settings, theme })}
                >
                  {tr(`settings.theme.${theme}`)}
                </button>
              ))}
            </div>
          </div>

          <label className="setting-toggle">
            <span>{tr("settings.mute")}</span>
            <input
              type="checkbox"
              role="switch"
              checked={settings.mute}
              onChange={(e) => onChange({ ...settings, mute: e.target.checked })}
            />
          </label>

          <div className="setting-field">
            <span className="setting-label">{tr("settings.language")}</span>
            <p className="setting-hint">{tr("settings.language.en")}</p>
          </div>

          <AiKeysSection vault={vault} onChange={onVaultChange} />

          <MemorySection
            enabled={memoryEnabled}
            facts={memoryFacts}
            summaries={memorySummaries}
            onToggle={onMemoryToggle}
            onDelete={onMemoryDelete}
            onClear={onMemoryClear}
            onBackup={onMemoryBackup}
            onExport={onMemoryExport}
            exportStatus={memoryExportStatus}
            gdriveAppsScriptUrl={gdriveAppsScriptUrl}
            onGdriveAppsScriptUrl={onGdriveAppsScriptUrl}
          />

          <RecipesSection recipes={recipes} onRun={onRunRecipe} onDelete={onDeleteRecipe} />

          <AiTeamSection
            choice={aiTeamChoice}
            onChoice={onAiTeamChoice}
            oracleKey={aiTeamOracleKey}
            onOracleKey={onAiTeamOracleKey}
            cloudKey={aiTeamCloudKey}
            onCloudKey={onAiTeamCloudKey}
          />

          <div className="setting-field">
            <span className="setting-label">{tr("phone.settingsTitle")}</span>
            <small className="setting-hint">{tr("phone.settingsHint")}</small>
            <div className="action-card-buttons" style={{ marginTop: 8 }}>
              <button type="button" className="btn-3d btn-cancel" onClick={onOpenPhoneControl}>
                {tr("phone.openTest")}
              </button>
            </div>
          </div>

          <ScreenHelpSection />

          <div className="setting-field">
            <span className="setting-label">{tr("iphone.settingsTitle")}</span>
            <small className="setting-hint">{tr("iphone.settingsHint")}</small>
            <div className="action-card-buttons" style={{ marginTop: 8 }}>
              <button type="button" className="btn-3d btn-cancel" onClick={onOpenIphoneGuide}>
                {tr("iphone.settingsOpen")}
              </button>
            </div>
          </div>

          <div className="setting-field">
            <span className="setting-label">{tr("settings.privacy")}</span>
            <button type="button" className="btn-3d btn-cancel" onClick={onOpenPrivacy}>
              {tr("settings.privacyOpen")}
            </button>
          </div>

          <div className="setting-field">
            <span className="setting-label">{tr("settings.history")}</span>
            <small className="setting-hint">{tr("settings.historyNote")}</small>
            {confirmClear ? (
              <div className="clear-confirm">
                <p>{tr("settings.clearConfirm")}</p>
                <div className="action-card-buttons">
                  <button
                    type="button"
                    className="btn-3d btn-cancel btn-danger-3d"
                    onClick={() => {
                      onClearHistory();
                      setConfirmClear(false);
                    }}
                  >
                    {tr("settings.clearYes")}
                  </button>
                  <button
                    type="button"
                    className="btn-3d btn-cancel"
                    onClick={() => setConfirmClear(false)}
                  >
                    {tr("settings.clearNo")}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="btn-3d btn-cancel"
                onClick={() => setConfirmClear(true)}
              >
                {tr("settings.clear")}
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
