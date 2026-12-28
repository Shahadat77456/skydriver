#!/usr/bin/env node
// Phase 3 key check. Reads the Gemini API key from the environment or .dev.vars.
// It never prints the key. Exit code 0 means the key, the model and function calling work.

import { existsSync, readFileSync } from "node:fs";

const API = "https://generativelanguage.googleapis.com/v1beta";
// Free-tier models that take text, image and audio input and support function calling.
const CANDIDATES = [
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
];
const KEY_NAMES = ["GEMINI_API_KEY", "Gemini_CYBERWEAR_API", "GEMINI_CYBERWEAR_API"];

function readDevVars(path = ".dev.vars") {
  const out = {};
  if (!existsSync(path)) return out;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match) continue;
    let value = match[2];
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[match[1]] = value;
  }
  return out;
}

function fail(message) {
  console.error(`FAIL: ${message}`);
  process.exit(1);
}

function hide(text) {
  return String(text).split(secret).join("[hidden]");
}

const vars = { ...readDevVars(), ...process.env };
let secret = "";
let keyName = "";
for (const name of KEY_NAMES) {
  const value = (vars[name] ?? "").trim();
  if (value) {
    secret = value;
    keyName = name;
    break;
  }
}
if (!secret) {
  fail(
    "GEMINI_API_KEY is not set. Put it in .dev.vars as GEMINI_API_KEY=..., or save it in Freebuff Settings -> Project settings -> Secrets as GEMINI_API_KEY, then run this again.",
  );
}
console.log(`Key found in ${keyName} (value hidden).`);
if (keyName !== "GEMINI_API_KEY") {
  console.log("Note: the app reads GEMINI_API_KEY. Save the same key under that name too.");
}

async function call(path, init = {}) {
  let res;
  try {
    res = await fetch(`${API}/${path}`, {
      ...init,
      headers: {
        "x-goog-api-key": secret,
        "content-type": "application/json",
        ...(init.headers ?? {}),
      },
    });
  } catch (error) {
    fail(`Network error while calling Google. Check your internet connection. (${hide(error.message)})`);
  }
  const raw = await res.text();
  let body = null;
  try {
    body = JSON.parse(raw);
  } catch {
    body = null;
  }
  return { res, body, raw };
}

function describeFailure(label, result) {
  const status = result.res.status;
  const message = result.body?.error?.message ?? result.raw.slice(0, 200);
  let hint = "";
  if (status === 400 || status === 401 || status === 403) {
    hint = " The key was rejected. Make sure it is a Gemini API key from https://aistudio.google.com/apikey and is copied in full.";
  } else if (status === 429) {
    hint = " The free-tier limit was reached. Check limits at https://aistudio.google.com/rate-limit and try again later.";
  } else if (status >= 500) {
    hint = " Google had a server error. Try again later.";
  }
  return `${label} failed with HTTP ${status}: ${hide(message)}.${hint}`;
}

// 1. List the models this key can use.
const list = await call("models?pageSize=1000");
if (!list.res.ok) fail(describeFailure("Model list", list));
const models = list.body?.models ?? [];
if (models.length === 0) fail("Model list was empty. The key may not have the Gemini API enabled.");

const available = new Map();
for (const model of models) {
  available.set(String(model.name ?? "").replace(/^models\//, ""), model);
}

// 2. Choose the model: GEMINI_MODEL if set, else the first free Flash candidate this key can use.
const configured = (vars.GEMINI_MODEL ?? "").trim();
const order = configured ? [configured] : [];
for (const id of CANDIDATES) if (!order.includes(id)) order.push(id);

let chosen = "";
for (const id of order) {
  const model = available.get(id);
  const methods = model?.supportedGenerationMethods ?? [];
  if (model && methods.includes("generateContent")) {
    chosen = id;
    break;
  }
}

if (configured && configured !== chosen) {
  console.log(`Note: GEMINI_MODEL=${configured} is not usable with this key. Trying the fallback list.`);
}
if (!chosen) {
  const flash = [...available.keys()].filter((id) => id.includes("flash")).slice(0, 12);
  fail(
    `No usable model found. Free Flash models seen on this key: ${flash.join(", ") || "none"}.`,
  );
}

// 3. One small request to prove the model answers and accepts a tool call.
const test = await call(`models/${encodeURIComponent(chosen)}:generateContent`, {
  method: "POST",
  body: JSON.stringify({
    contents: [{ role: "user", parts: [{ text: "Call the tool check_ok with value ok." }] }],
    // Low thinking keeps the reply fast. The default level took longer than 50 s in our test.
    generationConfig: { maxOutputTokens: 256, thinkingConfig: { thinkingLevel: "LOW" } },
    tools: [
      {
        functionDeclarations: [
          {
            name: "check_ok",
            description: "Confirm that function calling works.",
            parameters: {
              type: "OBJECT",
              properties: { value: { type: "STRING" } },
              required: ["value"],
            },
          },
        ],
      },
    ],
    toolConfig: {
      functionCallingConfig: { mode: "ANY", allowedFunctionNames: ["check_ok"] },
    },
  }),
});
if (!test.res.ok) fail(describeFailure(`Test call to ${chosen}`, test));

const parts = test.body?.candidates?.[0]?.content?.parts ?? [];
const toolCall = parts.find((part) => part.functionCall?.name === "check_ok");
if (!toolCall) {
  fail(`The model ${chosen} answered but did not return the check_ok tool call.`);
}

console.log("OK: the Gemini key works.");
console.log(`Model: ${chosen}`);
console.log(`Function calling: OK (check_ok ${JSON.stringify(toolCall.functionCall.args ?? {})})`);
console.log(`Next: set GEMINI_MODEL=${chosen} in Sites -> Skydriver -> Manage site -> Variables.`);
console.log("Keep GEMINI_API_KEY in Sites -> Skydriver -> Secrets. Never paste the key in chat.");
