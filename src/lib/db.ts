import type { Message } from "./types";

const DB_NAME = "skydriver";
const DB_VERSION = 1;
const MESSAGES = "messages";
const KV = "kv";

let memory: { messages: Message[]; kv: Map<string, unknown> } | null = null;

function hasIdb(): boolean {
  return typeof indexedDB !== "undefined";
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(MESSAGES)) {
        db.createObjectStore(MESSAGES, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(KV)) {
        db.createObjectStore(KV);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
  });
}

function fallback() {
  if (!memory) memory = { messages: [], kv: new Map() };
  return memory;
}

export async function getMessages(): Promise<Message[]> {
  if (!hasIdb()) return [...fallback().messages];
  const db = await openDb();
  try {
    return await new Promise<Message[]>((resolve, reject) => {
      const req = db.transaction(MESSAGES, "readonly").objectStore(MESSAGES).getAll();
      req.onsuccess = () => resolve((req.result as Message[]).sort((a, b) => a.at - b.at));
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export async function putMessage(message: Message): Promise<void> {
  if (!hasIdb()) {
    const mem = fallback();
    const i = mem.messages.findIndex((m) => m.id === message.id);
    if (i >= 0) mem.messages[i] = message;
    else mem.messages.push(message);
    return;
  }
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MESSAGES, "readwrite");
      tx.objectStore(MESSAGES).put(message);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function clearMessages(): Promise<void> {
  if (!hasIdb()) {
    fallback().messages = [];
    return;
  }
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MESSAGES, "readwrite");
      tx.objectStore(MESSAGES).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function getKv<T>(key: string): Promise<T | undefined> {
  if (!hasIdb()) return fallback().kv.get(key) as T | undefined;
  const db = await openDb();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const req = db.transaction(KV, "readonly").objectStore(KV).get(key);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export async function setKv(key: string, value: unknown): Promise<void> {
  if (!hasIdb()) {
    fallback().kv.set(key, value);
    return;
  }
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(KV, "readwrite");
      tx.objectStore(KV).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
