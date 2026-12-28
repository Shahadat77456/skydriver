
type VpsChoice = "oracle" | "cloud" | "local";

type Props = {
  choice: VpsChoice;
  onChoice: (c: VpsChoice) => void;
  oracleKey: string;
  onOracleKey: (v: string) => void;
  cloudKey: string;
  onCloudKey: (v: string) => void;
};

const RAKAZO_SETUP_URL = "https://github.com/elie222/rakazo/blob/main/docs/self-host.md";

export default function AiTeamSection({
  choice,
  onChoice,
  oracleKey,
  onOracleKey,
  cloudKey,
  onCloudKey,
}: Props) {
  return (
    <div className="setting-field">
      <span className="setting-label">AI Team</span>
      <small className="setting-hint">
        Run your own AI teammates on a free VPS, cloud credits, or your own
        computer. Uses the open-source Rakazo project (a Grok Bot alternative).
        Skydriver only shows the results; your files stay on your server.
      </small>

      <small className="setting-hint" style={{ display: "block", marginTop: 4 }}>
        What you get: each bot has its own memory, routines, apps and computer.
        You choose the model and the sandbox.
      </small>

      <div className="setting-toggle" style={{ flexDirection: "column", gap: 8 }}>
        <label className="setting-toggle">
          <input
            type="radio"
            name="vps"
            checked={choice === "oracle"}
            onChange={() => onChoice("oracle")}
          />
          <span>Oracle Cloud Always Free (4 ARM vCPUs, 24 GB RAM, free forever)</span>
        </label>
        <label className="setting-toggle">
          <input
            type="radio"
            name="vps"
            checked={choice === "cloud"}
            onChange={() => onChoice("cloud")}
          />
          <span>Free trial cloud credits (RepoCloud, DigitalOcean, Google Cloud)</span>
        </label>
        <label className="setting-toggle">
          <input
            type="radio"
            name="vps"
            checked={choice === "local"}
            onChange={() => onChoice("local")}
          />
          <span>Your own computer (Mac, Windows, or Linux)</span>
        </label>
      </div>

      {choice === "oracle" && (
        <div style={{ marginTop: 8 }}>
          <small className="setting-hint">Paste your Oracle Cloud API key or tenancy OCID.</small>
          <input
            type="password"
            className="setting-input"
            value={oracleKey}
            onChange={(e) => onOracleKey(e.target.value)}
            placeholder="Oracle API key"
          />
        </div>
      )}

      {choice === "cloud" && (
        <div style={{ marginTop: 8 }}>
          <small className="setting-hint">Paste your cloud provider API key (RepoCloud, DigitalOcean, or Google Cloud).</small>
          <input
            type="password"
            className="setting-input"
            value={cloudKey}
            onChange={(e) => onCloudKey(e.target.value)}
            placeholder="Cloud API key"
          />
        </div>
      )}

      {choice === "local" && (
        <small className="setting-hint" style={{ marginTop: 8, display: "block" }}>
          Download the AI Team bundle and run it on your computer. Needs Docker.
        </small>
      )}

      <div className="action-card-buttons" style={{ marginTop: 8 }}>
        <a
          className="btn-3d btn-cancel"
          href="https://app.rakazo.com/"
          target="_blank"
          rel="noopener noreferrer"
        >
          Open Rakazo web app
        </a>
        <a
          className="btn-3d btn-cancel"
          href={RAKAZO_SETUP_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          Download / set up AI Team
        </a>
      </div>
    </div>
  );
}
