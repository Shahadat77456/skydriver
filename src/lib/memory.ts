import { apiFetch } from "./api";
import { getDeviceToken } from "./device";

export type MemoryFact = {
  id: string;
  text: string;
  source: string;
  createdAt: number;
  active: boolean;
};

export type MemorySummary = {
  id: string;
  text: string;
  factIds: string[];
  createdAt: number;
};

export type MemoryState = {
  enabled: boolean;
  facts: MemoryFact[];
  summaries: MemorySummary[];
};

async function callMemory(body?: unknown, method = "POST"): Promise<any> {
  const res = await apiFetch("/api/memory", {
    method,
    headers: {
      "content-type": "application/json",
      "x-device-token": getDeviceToken(),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`memory ${res.status}`);
  return res.json();
}

export async function loadMemory(): Promise<MemoryState> {
  const res = await apiFetch("/api/memory", {
    method: "GET",
    headers: { "x-device-token": getDeviceToken() },
  });
  if (!res.ok) throw new Error(`memory ${res.status}`);
  const data = await res.json();
  return {
    enabled: data.enabled === true,
    facts: Array.isArray(data.facts) ? data.facts : [],
    summaries: Array.isArray(data.summaries) ? data.summaries : [],
  };
}

export async function setMemoryEnabled(enabled: boolean): Promise<boolean> {
  const data = await callMemory({ action: "set_enabled", enabled });
  return data.enabled === true;
}

export async function deleteMemoryFact(id: string): Promise<boolean> {
  const data = await callMemory({ action: "delete_fact", id });
  return data.deleted === true;
}

export async function clearMemoryAll(): Promise<void> {
  await callMemory({ action: "clear" });
}

export async function triggerExtract(text: string, reply: string): Promise<void> {
  try {
    await apiFetch("/api/memory/extract", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-device-token": getDeviceToken(),
      },
      body: JSON.stringify({ text, reply }),
    });
  } catch {
    // Best effort; never block the chat.
  }
}
