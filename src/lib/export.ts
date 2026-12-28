import { apiFetch } from "./api";
import { getMessages, getKv } from "./db";
import { loadMemory } from "./memory";
import { createZip, textToBytes, type ZipEntry } from "./zip";
import { getDeviceToken } from "./device";

export type ExportResult = { ok: boolean; filename: string; error?: string; drive?: "ok" | "fail" | "skipped" };

// Check server-side entitlement before exporting.
export async function checkExportEntitlement(): Promise<boolean> {
  try {
    const res = await apiFetch("/api/export/check", {
      headers: { "x-device-token": getDeviceToken() },
    });
    if (!res.ok) return false;
    const data = await res.json();
    return data?.allowed === true;
  } catch {
    return false;
  }
}

// Build a ZIP with memory (facts, summaries) + chat history and trigger download.
// Optional: upload the export ZIP to Google Drive using a one-click Google sign-in.
// Requires VITE_GOOGLE_CLIENT_ID (set in the build env). Without it, this returns false.
export async function uploadToGoogleDrive(blob: Blob, filename: string): Promise<boolean> {
  const clientId = (import.meta as any)?.env?.VITE_GOOGLE_CLIENT_ID;
  if (!clientId) return false;
  try {
    // Load Google Identity Services if not present.
    if (!(window as any).google?.accounts?.oauth2) {
      await new Promise<void>((resolve, reject) => {
        const s = document.createElement("script");
        s.src = "https://accounts.google.com/gsi/client";
        s.async = true;
        s.onload = () => resolve();
        s.onerror = () => reject(new Error("gis load failed"));
        document.head.appendChild(s);
      });
    }
    const tokenClient = (window as any).google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: "https://www.googleapis.com/auth/drive.file",
      callback: () => {},
    });
    const token: string = await new Promise((resolve, reject) => {
      tokenClient.callback = (resp: any) => {
        if (resp?.access_token) resolve(resp.access_token);
        else reject(new Error("no token"));
      };
      tokenClient.requestAccessToken();
    });
    const form = new FormData();
    form.append(
      "metadata",
      new Blob([JSON.stringify({ name: filename })], { type: "application/json" }),
    );
    form.append("file", blob);
    const res = await fetch(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      },
    );
    return res.ok;
  } catch {
    return false;
  }
}

// Option B: upload the export ZIP to Google Drive via a free Google Apps Script web app.
// The user sets VITE_GDRIVE_APPS_SCRIPT_URL in the build env (or saves it in settings).
export async function uploadToAppsScript(blob: Blob, filename: string, url: string): Promise<boolean> {
  if (!url) return false;
  try {
    const base64 = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => {
        const res = String(r.result ?? "");
        const comma = res.indexOf(",");
        resolve(comma >= 0 ? res.slice(comma + 1) : res);
      };
      r.onerror = () => reject(new Error("read failed"));
      r.readAsDataURL(blob);
    });
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ filename, data: base64 }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function exportAll(): Promise<ExportResult> {
  const allowed = await checkExportEntitlement();
  if (!allowed) {
    return { ok: false, filename: "", error: "not_paid" };
  }

  const date = new Date().toISOString().slice(0, 10);
  const filename = `pocketpilot-export-${date}.zip`;

  const envUrl = (import.meta as any)?.env?.VITE_GDRIVE_APPS_SCRIPT_URL ?? "";
  let appsScriptUrl = envUrl;
  if (!appsScriptUrl) {
    try {
      const saved = await getKv<string>("gdriveAppsScriptUrl");
      if (typeof saved === "string") appsScriptUrl = saved;
    } catch { /* ignore */ }
  }

  try {
    const [messages, memoryState] = await Promise.all([
      getMessages(),
      loadMemory().catch(() => ({ enabled: false, facts: [], summaries: [] })),
    ]);

    const entries: ZipEntry[] = [];

    // Chat history.
    const chatJson = JSON.stringify(
      messages.map((m) => ({
        id: m.id,
        role: m.role,
        kind: m.kind,
        text: m.text,
        at: new Date(m.at).toISOString(),
      })),
      null,
      2,
    );
    entries.push({ name: "chat-history.json", data: textToBytes(chatJson) });

    // Memory facts + summaries.
    const memoryJson = JSON.stringify(
      {
        enabled: memoryState.enabled,
        facts: memoryState.facts,
        summaries: memoryState.summaries,
        exportedAt: new Date().toISOString(),
      },
      null,
      2,
    );
    entries.push({ name: "memory.json", data: textToBytes(memoryJson) });

    // Settings.
    const settings = await getKv("settings");
    if (settings) {
      entries.push({
        name: "settings.json",
        data: textToBytes(JSON.stringify(settings, null, 2)),
      });
    }

    // README.
    const readme =
      "PocketPilot export\\n\\n" +
      "Files:\\n" +
      "- chat-history.json: your chat messages\\n" +
      "- memory.json: saved facts and summaries (if memory was on)\\n" +
      "- settings.json: your settings\\n\\n" +
      "You can upload these files to Google Drive manually.\\n";
    entries.push({ name: "README.txt", data: textToBytes(readme) });

    const blob = createZip(entries);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    // Optional Google Drive upload (Option B: Apps Script proxy).
    let drive: "ok" | "fail" | "skipped" = "skipped";
    if (appsScriptUrl) {
      const uploaded = await uploadToAppsScript(blob, filename, appsScriptUrl);
      drive = uploaded ? "ok" : "fail";
    }

    return { ok: true, filename, drive };
  } catch (err) {
    return { ok: false, filename: "", error: String(err) };
  }
}
