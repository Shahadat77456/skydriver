import { useEffect, useRef, useState } from "react";
import { tr } from "./i18n";
import * as db from "./lib/db";
import { apiFetch, isNativeShell } from "./lib/api";
import { getDeviceToken, isIosBrowserTab } from "./lib/device";
import { takeQueryHash } from "./lib/deeplink";
import { downscaleImage } from "./lib/image";
import { MAX_AUDIO_BYTES, decodedSize, prepareAudio } from "./lib/audio";
import { canRecord, startRecording, type Recording } from "./lib/recorder";
import {
  canUseAndroidSpeech,
  speechErrorKey,
  startAndroidSpeech,
  type SpeechSession,
} from "./lib/speech";
import {
  AgentError,
  agentErrorText,
  toolToProposal,
  type AgentInput,
  type AgentReply,
  type HistoryItem,
} from "./lib/agent";
import { DEFAULT_SETTINGS,
  newId,
  type AgentVisualState,
  type Message,
  type Settings,
} from "./lib/types";
import { recordAction } from "./lib/actionLog";
import { buildModelContext } from "./lib/context";
import { recordTask } from "./lib/taskLog";
import {
  loadJournal,
  saveJournal,
  startJournal,
  nextStep,
  markAwaiting,
  markExecuting,
  markResult,
  markReported,
  markDone,
  markStopped,
  markFailed,
  reconcileJournal,
  type JournalResult,
  type TaskJournal,
} from "./lib/taskJournal";
import { runWebAction } from "./lib/actions";
import { addRecipe, deleteRecipe, loadRecipes, type Recipe, type RecipeStep } from "./lib/recipes";
import { runPhoneAction } from "./lib/phoneRunner";
import { formatPhoneScreen, readPhoneScreen } from "./lib/phone";
import { checkUserText, classifyToolCall } from "./lib/policy";
import { acceptPrivacy, hasAcceptedPrivacy } from "./lib/privacy";
import { loadVault, saveVault, type VaultKey } from "./lib/keyVault";
import { askWithFallback } from "./lib/fallback";
import {
  loadMemory,
  setMemoryEnabled,
  deleteMemoryFact,
  clearMemoryAll,
  triggerExtract,
  type MemoryFact,
  type MemorySummary,
} from "./lib/memory";
import ChatThread from "./components/ChatThread";
import Composer from "./components/Composer";
import Header from "./components/Header";
import IphoneGuide from "./components/IphoneGuide";
import { Orb3D } from "./components/Orb3D";
import PrivacyModal from "./components/PrivacyModal";
import SettingsSheet from "./components/SettingsSheet";
import KeyPromptModal from "./components/KeyPromptModal";
import FeaturesModal from "./components/FeaturesModal";
import PhoneControlModal from "./components/PhoneControlModal";
import LoadingScreen from "./components/LoadingScreen";
import CommandConsentModal from "./components/CommandConsentModal";
import { exportAll } from "./lib/export";

const IPHONE_GUIDE_KEY = "skydriver.iphoneGuide.v1";
const CONSENT_KEY = "skydriver.commandConsent.v1";
const PHONE_CHAT_KEY = "skydriver.phoneChat.v1";

type RecipeRun = { recipe: Recipe; index: number };

function loadPhoneChat(): boolean {
  try {
    return localStorage.getItem(PHONE_CHAT_KEY) === "1";
  } catch {
    return false;
  }
}
const MAX_STEPS = 15;
const MAX_HISTORY = 12;
const MAX_RECORD_MS = 30_000;
const CLIENT_TIMEOUT_MS = 75_000;

function addSystem(text: string): Message {
  return { id: newId(), role: "system", kind: "text", text, at: Date.now() };
}

export default function App() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [vault, setVault] = useState<VaultKey[]>([]);
  const [memoryEnabled, setMemoryEnabledState] = useState(false);
  const [memoryFacts, setMemoryFacts] = useState<MemoryFact[]>([]);
  const [memorySummaries, setMemorySummaries] = useState<MemorySummary[]>([]);
  const [exportStatus, setExportStatus] = useState("");
  const [gdriveAppsScriptUrl, setGdriveAppsScriptUrl] = useState("");
  const [aiTeamChoice, setAiTeamChoice] = useState<"oracle" | "cloud" | "local">("local");
  const [aiTeamOracleKey, setAiTeamOracleKey] = useState("");
  const [aiTeamCloudKey, setAiTeamCloudKey] = useState("");
  const [privacyMode, setPrivacyMode] = useState<"first" | "review" | null>(() =>
    hasAcceptedPrivacy() ? null : "first",
  );
  const [keyPromptMode, setKeyPromptMode] = useState(false);
  const [featuresOpen, setFeaturesOpen] = useState(false);
  const [phoneControlOpen, setPhoneControlOpen] = useState(false);
  const [phoneChat, setPhoneChat] = useState<boolean>(() => loadPhoneChat());
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [aiCalls, setAiCalls] = useState(0);
  const [saveRecipeSteps, setSaveRecipeSteps] = useState<RecipeStep[] | null>(null);
  const [recipeName, setRecipeName] = useState("");
  const [iphoneGuideOpen, setIphoneGuideOpen] = useState(false);
  const [showBoot, setShowBoot] = useState(true);
  const [commandConsentOpen, setCommandConsentOpen] = useState(false);
  const [commandConsentAccepted, setCommandConsentAccepted] = useState(() => {
    try {
      return localStorage.getItem(CONSENT_KEY) === "1";
    } catch {
      return false;
    }
  });
  const pendingCommandRef = useRef<(() => void) | null>(null);

  // Offer the user a chance to add their own free key after the privacy notice.
  useEffect(() => {
    if (!loaded) return;
    if (privacyMode) return;
    if (vault.length > 0) return;
    try {
      if (localStorage.getItem("skydriver.keyPrompt.v1") === "1") return;
    } catch {
      // ignore
    }
    setKeyPromptMode(true);
  }, [loaded, privacyMode, vault.length]);
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [steps, setSteps] = useState(0);
  const [resumeResult, setResumeResult] = useState<JournalResult | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [text, setText] = useState("");
  const textRef = useRef("");
  const [status, setStatus] = useState("");
  const [online, setOnline] = useState(
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  const threadEnd = useRef<HTMLDivElement>(null);

  // Refs keep async handlers (chat, voice, model replies) on the newest values.
  const messagesRef = useRef<Message[]>([]);
  const settingsRef = useRef<Settings>(DEFAULT_SETTINGS);
  const vaultRef = useRef<VaultKey[]>([]);
  const busyRef = useRef(false);
  const runRef = useRef<{
    id: number;
    steps: number;
    failures: number;
    aiCalls: number;
    controller: AbortController | null;
    phoneControl: boolean;
    /** Steps that ran in this task, offered as a saved recipe when the task ends. */
    taskSteps: RecipeStep[];
    /** Active Phase 9 recipe replay (no AI calls). */
    recipe: RecipeRun | null;
  }>({
    id: 0,
    steps: 0,
    failures: 0,
    aiCalls: 0,
    controller: null,
    phoneControl: false,
    taskSteps: [],
    recipe: null,
  });
  const phoneChatRef = useRef(phoneChat);
  // On-device task journal: safe resume after a reload or crash (see taskJournal.ts).
  const journalRef = useRef<TaskJournal | null>(null);

  function saveJournalRef(next: TaskJournal) {
    journalRef.current = next;
    void saveJournal(next);
  }

  function currentJournal(): TaskJournal {
    return journalRef.current ?? startJournal(String(runRef.current.id + 1), Date.now());
  }
  const recordingRef = useRef<Recording | null>(null);
  const nativeSpeechRef = useRef<SpeechSession | null>(null);
  const recTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const connectingRef = useRef(false);
  const wantsStopRef = useRef(false);

  // Load saved history and settings from this device.
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const [saved, savedMessages, savedVault, savedAiTeam, savedGdriveUrl, savedJournal, savedRecipes] = await Promise.all([
          db.getKv<Settings>("settings"),
          db.getMessages(),
          loadVault(),
          db.getKv<{ choice: "oracle" | "cloud" | "local"; oracleKey: string; cloudKey: string }>("aiTeam"),
          db.getKv<string>("gdriveAppsScriptUrl"),
          loadJournal(),
          loadRecipes(),
        ]);
        if (!live) return;
        if (saved) {
          const merged = { ...DEFAULT_SETTINGS, ...saved };
          setSettings(merged);
          settingsRef.current = merged;
        }
        vaultRef.current = savedVault;
        setVault(savedVault);
        if (savedAiTeam) {
          setAiTeamChoice(savedAiTeam.choice ?? "local");
          setAiTeamOracleKey(savedAiTeam.oracleKey ?? "");
          setAiTeamCloudKey(savedAiTeam.cloudKey ?? "");
        }
        if (typeof savedGdriveUrl === "string") setGdriveAppsScriptUrl(savedGdriveUrl);
        setRecipes(savedRecipes);
        // Safe resume: never re-run a card or action after a reload. A pending card
        // expires, a mid-run action is dropped, and a recorded result offers Continue.
        let nextMessages = savedMessages;
        if (savedJournal) {
          const rec = reconcileJournal(savedJournal);
          journalRef.current = rec.journal;
          if (rec.journal !== savedJournal) void saveJournal(rec.journal);
          if (rec.journal.status === "interrupted" || rec.journal.status === "result_pending") {
            runRef.current.steps = rec.journal.steps;
            setSteps(rec.journal.steps);
          }
          const changed: Message[] = [];
          const notices: Message[] = [];
          nextMessages = savedMessages.map((m) => {
            if (m.kind === "action" && m.actionState === "pending") {
              void recordAction({
                id: m.id,
                at: Date.now(),
                tool: m.tool?.name ?? m.action?.tool ?? "action",
                title: m.action?.title ?? "",
                status: "expired",
              });
              const expired = { ...m, actionState: "expired" as const };
              changed.push(expired);
              return expired;
            }
            return m;
          });
          if (rec.interrupted) {
            const notice: Message = {
              id: newId(),
              role: "system",
              kind: "text",
              text: tr("resume.interrupted"),
              at: Date.now(),
            };
            notices.push(notice);
            nextMessages = [...nextMessages, notice];
          }
          for (const m of [...changed, ...notices]) void db.putMessage(m);
          if (rec.resumable) setResumeResult(rec.resumable);
        }
        messagesRef.current = nextMessages;
        setMessages(nextMessages);
        // Load server-side memory state (best effort; offline keeps defaults).
        try {
          const ms = await loadMemory();
          if (!live) return;
          setMemoryEnabledState(ms.enabled);
          setMemoryFacts(ms.facts);
          setMemorySummaries(ms.summaries);
        } catch {
          // ignore
        }
      } catch {
        // Keep working with memory only if the device store is blocked.
      } finally {
        if (live) setLoaded(true);
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  // Apply the theme (system, light or dark).
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = settings.theme === "dark" || (settings.theme === "system" && media.matches);
      document.documentElement.dataset.theme = dark ? "dark" : "light";
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [settings.theme]);

  // Detect iPhone: show the skippable guide once on this device.
  useEffect(() => {
    if (!isIosBrowserTab()) return;
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(IPHONE_GUIDE_KEY) === "1";
    } catch {
      dismissed = false;
    }
    if (!dismissed) setIphoneGuideOpen(true);
  }, []);

  // #q=<text> from the Siri shortcut: fill the input only, never auto-send, then clear it.
  useEffect(() => {
    const applyQuery = () => {
      const q = takeQueryHash();
      if (q) {
        textRef.current = q;
        setText(q);
      }
    };
    applyQuery();
    window.addEventListener("hashchange", applyQuery);
    return () => window.removeEventListener("hashchange", applyQuery);
  }, []);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  useEffect(() => {
    threadEnd.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  function save(m: Message) {
    db.putMessage(m).catch(() => {
      // A full or blocked store must not stop the chat.
    });
  }

  function push(m: Message) {
    messagesRef.current = [...messagesRef.current, m];
    setMessages(messagesRef.current);
    save(m);
  }

  function update(m: Message) {
    messagesRef.current = messagesRef.current.map((x) => (x.id === m.id ? m : x));
    setMessages(messagesRef.current);
    save(m);
  }

  function changePhoneChat(next: boolean) {
    phoneChatRef.current = next;
    setPhoneChat(next);
    try {
      localStorage.setItem(PHONE_CHAT_KEY, next ? "1" : "0");
    } catch {
      // The toggle still applies for this visit.
    }
  }

  /** Current screen context for the model. Only when the Android toggle is on. */
  async function collectPhoneContext(): Promise<{ phoneControl: boolean; screen?: string }> {
    if (!phoneChatRef.current || !isNativeShell()) return { phoneControl: false };
    try {
      const snap = await readPhoneScreen();
      const screen = formatPhoneScreen(snap).join("\n").slice(0, 4000);
      return { phoneControl: true, screen: screen || undefined };
    } catch {
      // Accessibility is off: do not offer phone tools.
      return { phoneControl: false };
    }
  }

  function changeSettings(next: Settings) {
    settingsRef.current = next;
    setSettings(next);
    db.setKv("settings", next).catch(() => {
      // Ignore storage errors; the choice still applies for this visit.
    });
  }

  function changeVault(next: VaultKey[]) {
    vaultRef.current = next;
    setVault(next);
    saveVault(next).catch(() => {
      // The keys still apply for this visit even if device storage is blocked.
    });
  }

  async function refreshMemory() {
    try {
      const ms = await loadMemory();
      setMemoryEnabledState(ms.enabled);
      setMemoryFacts(ms.facts);
      setMemorySummaries(ms.summaries);
    } catch {
      // ignore
    }
  }

  async function toggleMemory(next: boolean) {
    try {
      const enabled = await setMemoryEnabled(next);
      setMemoryEnabledState(enabled);
      await refreshMemory();
    } catch {
      // ignore
    }
  }

  async function deleteMemory(id: string) {
    try {
      await deleteMemoryFact(id);
      await refreshMemory();
    } catch {
      // ignore
    }
  }

  async function clearMemory() {
    try {
      await clearMemoryAll();
      await refreshMemory();
    } catch {
      // ignore
    }
  }

  async function backupMemory() {
    try {
      await apiFetch("/api/memory", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-device-token": getDeviceToken(),
        },
        body: JSON.stringify({ action: "backup" }),
      });
    } catch {
      // ignore
    }
  }

  async function handleExport() {
    setExportStatus("Preparing export...");
    const result = await exportAll();
    if (result.ok) {
      if (result.drive === "ok") {
        setExportStatus(`Downloaded ${result.filename} and saved to Google Drive.`);
      } else if (result.drive === "fail") {
        setExportStatus(`Downloaded ${result.filename}. Google Drive upload failed.`);
      } else {
        setExportStatus(`Downloaded ${result.filename}`);
      }
    } else if (result.error === "not_paid") {
      setExportStatus(
        "Export is a paid feature. Grant entitlement via admin endpoint, or set up Freemius.",
      );
    } else {
      setExportStatus(`Export failed: ${result.error ?? "unknown"}`);
    }
  }

  function changeAiTeam(
    next: Partial<{ choice: "oracle" | "cloud" | "local"; oracleKey: string; cloudKey: string }>,
  ) {
    const choice = next.choice ?? aiTeamChoice;
    const oracleKey = next.oracleKey ?? aiTeamOracleKey;
    const cloudKey = next.cloudKey ?? aiTeamCloudKey;
    setAiTeamChoice(choice);
    setAiTeamOracleKey(oracleKey);
    setAiTeamCloudKey(cloudKey);
    db.setKv("aiTeam", { choice, oracleKey, cloudKey }).catch(() => {});
  }

  /** Recent text messages only, for the model. Old turns become a short summary. */
  function buildHistory(): { history: HistoryItem[]; summary?: string } {
    return buildModelContext(messagesRef.current, { maxItems: MAX_HISTORY });
  }

  /** Start a new task: expire old confirm cards, reset the step counter, stop nothing that is in flight. */
  function beginTask() {
    for (const m of messagesRef.current) {
      if (m.kind === "action" && m.actionState === "pending") {
        update({ ...m, actionState: "expired" });
        if (m.action) {
          void recordAction({
            id: m.id,
            at: Date.now(),
            tool: m.action.tool,
            title: m.action.title,
            status: "expired",
          });
        }
      }
    }
    runRef.current.id += 1;
    runRef.current.steps = 0;
    runRef.current.failures = 0;
    runRef.current.aiCalls = 0;
    runRef.current.taskSteps = [];
    runRef.current.recipe = null;
    setSteps(0);
    setAiCalls(0);
    setBlocked(false);
    setStopped(false);
    setResumeResult(null);
    setSaveRecipeSteps(null);
    setRecipeName("");
    saveJournalRef(startJournal(String(runRef.current.id), Date.now()));
  }

  function speak(value: string) {
    if (settingsRef.current.mute) return;
    if (typeof speechSynthesis === "undefined" || typeof SpeechSynthesisUtterance === "undefined") {
      return;
    }
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(value);
      u.lang = "en";
      speechSynthesis.speak(u);
    } catch {
      // Speaking is optional.
    }
  }

  /** Offer to save the steps of a finished task as a recipe (Phase 9). */
  function offerRecipeSave() {
    if (runRef.current.recipe) return;
    const steps = runRef.current.taskSteps;
    if (steps.length === 0) return;
    setSaveRecipeSteps([...steps]);
    setRecipeName(tr("recipe.defaultName", { count: steps.length }));
  }

  function handleReply(reply: AgentReply) {
    const call = reply.toolCall;
    const textOut = reply.text.trim();

    if (!call) {
      if (textOut) {
        push({ id: newId(), role: "agent", kind: "text", text: textOut, at: Date.now() });
        speak(textOut);
      }
      saveJournalRef(markDone(currentJournal()));
      offerRecipeSave();
      return;
    }

    if (call.name === "ask_user") {
      const question = String(call.args.question ?? textOut);
      push({ id: newId(), role: "agent", kind: "text", text: question, at: Date.now() });
      speak(question);
      saveJournalRef(markDone(currentJournal()));
      return;
    }

    if (call.name === "finish") {
      const finalText = String(call.args.message ?? textOut) || textOut;
      if (finalText) {
        push({ id: newId(), role: "agent", kind: "text", text: finalText, at: Date.now() });
        speak(finalText);
      }
      saveJournalRef(markDone(currentJournal()));
      offerRecipeSave();
      return;
    }

    // Any other tool is an action: check the policy, then show the confirm card.
    // Nothing runs until the user taps Allow.
    const decision = classifyToolCall(call.name, call.args, {
      phoneControl: runRef.current.phoneControl,
    });
    if (!decision.allowed) {
      setBlocked(true);
      push(addSystem(tr("policy.blockedTool")));
      setStatus("");
      saveJournalRef(markDone(currentJournal()));
      return;
    }
    if (textOut) {
      push({ id: newId(), role: "agent", kind: "text", text: textOut, at: Date.now() });
      speak(textOut);
    }
    const id = newId();
    const proposal = { ...toolToProposal(call), risk: decision.risk };
    push({
      id,
      role: "agent",
      kind: "action",
      text: "",
      action: proposal,
      actionState: "pending",
      tool: call,
      at: Date.now(),
    });
    saveJournalRef(markAwaiting(currentJournal(), { messageId: id, tool: call.name, title: proposal.title }));
    void recordAction({
      id,
      at: Date.now(),
      tool: call.name,
      title: proposal.title,
      status: "proposed",
    });
    setStatus(tr("status.needConfirm"));
  }

  /** One model step: 1 request to /api/agent. Stops at MAX_STEPS. */
  async function runAgent(
    input: Omit<AgentInput, "history" | "summary">,
    context: { history: HistoryItem[]; summary?: string },
  ) {
    if (busyRef.current) return;
    const run = runRef.current;
    if (run.steps >= MAX_STEPS) {
      push(addSystem(tr("status.stepLimit")));
      return;
    }
    run.steps += 1;
    setSteps(run.steps);
    const id = run.id;
    const controller = new AbortController();
    run.controller = controller;
    busyRef.current = true;
    setBusy(true);
    setStatus(tr("status.thinking"));
    const timer = setTimeout(() => controller.abort("timeout"), CLIENT_TIMEOUT_MS);
    const startedAt = Date.now();
    // Journal: count the step; a tool result being sent now is marked reported.
    let journal = nextStep({ ...currentJournal(), status: "running" }, startedAt);
    if (input.toolResult) journal = markReported(journal, startedAt);
    saveJournalRef(journal);

    // Phone control: attach the fresh screen only when the Android toggle is on.
    const phoneCtx = await collectPhoneContext();
    runRef.current.phoneControl = phoneCtx.phoneControl;

    try {
      const result = await askWithFallback({
        keys: vaultRef.current,
        input: { ...input, history: context.history, summary: context.summary, ...phoneCtx },
        signal: controller.signal,
        onCall: () => {
          if (runRef.current.id !== id) return;
          runRef.current.aiCalls += 1;
          setAiCalls(runRef.current.aiCalls);
        },
        onKeyResult: (keyId, status, model, increment) => {
          const today = new Date().toISOString().slice(0, 10);
          const next = vaultRef.current.map((k) => {
            if (k.id !== keyId) return k;
            const baseUsed = k.day === today ? k.usedToday : 0;
            return {
              ...k,
              status,
              day: today,
              usedToday: increment ? baseUsed + 1 : baseUsed,
              model: model && model.trim() ? model : k.model,
              lastError: status === "ok" ? undefined : k.lastError,
            };
          });
          vaultRef.current = next;
          setVault(next);
          saveVault(next).catch(() => {});
        },
      });
      if (runRef.current.id !== id) return;
      handleReply(result.reply);
      setStatus("");
      // Per-task log on this device: time, steps, model, attempts, tokens, outcome.
      void recordTask({
        id: newId(),
        at: Date.now(),
        durationMs: Date.now() - startedAt,
        steps: run.steps,
        aiCalls: runRef.current.aiCalls,
        outcome: result.reply.toolCall ? "tool" : "ok",
        provider: result.reply.meta?.provider,
        model: result.reply.meta?.model ?? result.reply.model,
        attempts: result.reply.meta?.attempts,
        inputTokens: result.reply.meta?.inputTokens,
        outputTokens: result.reply.meta?.outputTokens,
      });
      // Memory: server extracts facts only when memory is on for this device.
      const turnText = (input.text ?? "").trim();
      if (turnText && result.reply.text.trim()) {
        void triggerExtract(turnText, result.reply.text);
      }
    } catch (error) {
      if (runRef.current.id !== id) return;
      let code = error instanceof AgentError ? error.code : "generic";
      if (controller.signal.aborted) code = "timeout";
      if (code === "blocked") setBlocked(true);
      push(addSystem(agentErrorText(code)));
      setStatus("");
      saveJournalRef(markFailed(journalRef.current ?? journal, code));
      void recordTask({
        id: newId(),
        at: Date.now(),
        durationMs: Date.now() - startedAt,
        steps: run.steps,
        aiCalls: runRef.current.aiCalls,
        outcome: "error",
        errorCode: code,
      });
    } finally {
      clearTimeout(timer);
      if (runRef.current.id === id) {
        run.controller = null;
        busyRef.current = false;
        setBusy(false);
      }
    }
  }

  /** Send one text task. Typed and spoken words both come here. */
  function submitTask(raw: string, kind: "text" | "voice") {
    const value = raw.trim();
    if (!value || busyRef.current) return;
    if (runRef.current.recipe) {
      setStatus(tr("recipe.stopFirst"));
      return;
    }
    runRef.current.phoneControl = false;
    const history = buildHistory();
    beginTask();
    push({ id: newId(), role: "user", kind, text: value, at: Date.now() });
    // Policy engine: blocked requests never reach the model.
    if (checkUserText(value).blocked) {
      setBlocked(true);
      push(addSystem(tr("policy.blocked")));
      return;
    }
    void runAgent({ text: value }, history);
  }

  function sendText() {
    const value = textRef.current.trim();
    if (!value || busyRef.current) return;
    textRef.current = "";
    setText("");
    submitTask(value, "text");
  }

  async function sendImage(file: File) {
    if (busyRef.current) return;
    if (runRef.current.recipe) {
      setStatus(tr("recipe.stopFirst"));
      return;
    }
    try {
      const image = await downscaleImage(file);
      if (busyRef.current) return;
      const value = text.trim();
      // Policy engine: blocked requests never reach the model.
      if (value && checkUserText(value).blocked) {
        setBlocked(true);
        push(addSystem(tr("policy.blocked")));
        return;
      }
      const history = buildHistory();
      beginTask();
      push({ id: newId(), role: "user", kind: "image", text: value, image, at: Date.now() });
      textRef.current = "";
      setText("");
      const comma = image.indexOf(",");
      const data = comma >= 0 ? image.slice(comma + 1) : "";
      if (!data) {
        setStatus(tr("status.imageFail"));
        return;
      }
      void runAgent({ text: value, image: { mime: "image/jpeg", data } }, history);
    } catch {
      setStatus(tr("status.imageFail"));
    }
  }

  async function startTalk() {
    if (
      busyRef.current ||
      recordingRef.current ||
      nativeSpeechRef.current ||
      connectingRef.current
    ) {
      return;
    }
    if (runRef.current.recipe) {
      setStatus(tr("recipe.stopFirst"));
      return;
    }
    wantsStopRef.current = false;
    setBlocked(false);
    setStopped(false);

    // Android app: use Android speech recognition first.
    if (isNativeShell()) {
      connectingRef.current = true;
      setStatus("");
      let available = false;
      try {
        available = await canUseAndroidSpeech();
      } catch {
        available = false;
      }
      if (wantsStopRef.current) {
        connectingRef.current = false;
        wantsStopRef.current = false;
        setStatus("");
        return;
      }
      connectingRef.current = false;
      if (available) {
        const session = startAndroidSpeech();
        nativeSpeechRef.current = session;
        setListening(true);
        setStatus(tr("status.listening"));
        recTimerRef.current = setTimeout(() => {
          void endTalk();
        }, MAX_RECORD_MS);
        return;
      }
    }

    // Browser or phone without Android speech recognition: record a short clip.
    if (!canRecord()) {
      setStatus(tr("status.voiceUnsupported"));
      return;
    }
    connectingRef.current = true;
    setStatus("");
    try {
      const rec = await startRecording();
      connectingRef.current = false;
      if (wantsStopRef.current) {
        rec.cancel();
        wantsStopRef.current = false;
        setStatus("");
        return;
      }
      recordingRef.current = rec;
      setListening(true);
      setStatus(tr("status.recording"));
      recTimerRef.current = setTimeout(() => {
        void endTalk();
      }, MAX_RECORD_MS);
    } catch {
      connectingRef.current = false;
      setListening(false);
      setStatus(tr("status.micDenied"));
    }
  }

  async function endTalk() {
    wantsStopRef.current = true;
    if (recTimerRef.current) {
      clearTimeout(recTimerRef.current);
      recTimerRef.current = null;
    }

    const speech = nativeSpeechRef.current;
    if (speech) {
      nativeSpeechRef.current = null;
      setListening(false);
      let spoken = "";
      try {
        spoken = await speech.stop();
      } catch (error) {
        setStatus(tr(speechErrorKey(error)));
        return;
      }
      if (!spoken) {
        setStatus(tr("status.voiceNoMatch"));
        return;
      }
      submitTask(spoken, "voice");
      return;
    }

    const rec = recordingRef.current;
    if (!rec) return;
    recordingRef.current = null;
    setListening(false);
    let blob: Blob;
    try {
      blob = await rec.stop();
    } catch {
      setStatus(tr("status.voiceFailed"));
      return;
    }
    await sendVoice(blob);
  }

  async function sendVoice(blob: Blob) {
    if (busyRef.current) return;
    if (!blob.size) {
      setStatus(tr("status.voiceFailed"));
      return;
    }
    setStatus(tr("status.thinking"));
    let audio: { mime: string; data: string };
    try {
      audio = await prepareAudio(blob);
    } catch {
      setStatus(tr("status.voiceFailed"));
      return;
    }
    if (decodedSize(audio.data) > MAX_AUDIO_BYTES) {
      setStatus(tr("status.voiceTooLarge"));
      return;
    }
    const history = buildHistory();
    beginTask();
    push({ id: newId(), role: "user", kind: "voice", text: "", at: Date.now() });
    void runAgent({ audio }, history);
  }

  function stopAll() {
    runRef.current.id += 1;
    runRef.current.steps = 0;
    runRef.current.failures = 0;
    runRef.current.aiCalls = 0;
    runRef.current.taskSteps = [];
    runRef.current.recipe = null;
    setSteps(0);
    setAiCalls(0);
    setSaveRecipeSteps(null);
    setRecipeName("");
    runRef.current.controller?.abort("stop");
    runRef.current.controller = null;
    busyRef.current = false;
    setBusy(false);
    if (recTimerRef.current) {
      clearTimeout(recTimerRef.current);
      recTimerRef.current = null;
    }
    wantsStopRef.current = true;
    if (nativeSpeechRef.current) {
      nativeSpeechRef.current.cancel();
      nativeSpeechRef.current = null;
    }
    if (recordingRef.current) {
      recordingRef.current.cancel();
      recordingRef.current = null;
    }
    // Cancel any pending approval cards so they cannot run after STOP.
    for (const m of messagesRef.current) {
      if (m.kind === "action" && m.actionState === "pending") {
        update({ ...m, actionState: "cancelled" });
        if (m.action) {
          void recordAction({
            id: m.id,
            at: Date.now(),
            tool: m.tool?.name ?? m.action.tool,
            title: m.action.title,
            status: "cancelled",
          });
        }
      }
    }
    setListening(false);
    setBlocked(false);
    setStopped(true);
    setResumeResult(null);
    if (journalRef.current) saveJournalRef(markStopped(currentJournal(), Date.now()));
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    setStatus(tr("status.stopped"));
  }

  /** Show the next saved recipe step as a normal Allow card. No AI call. */
  function presentRecipeStep() {
    const rr = runRef.current.recipe;
    if (!rr) return;
    if (rr.index >= rr.recipe.steps.length) {
      const name = rr.recipe.name;
      runRef.current.recipe = null;
      saveJournalRef(markDone(currentJournal(), Date.now()));
      push(addSystem(tr("recipe.done", { name })));
      setStatus("");
      return;
    }
    const step = rr.recipe.steps[rr.index];
    const phoneControl = phoneChatRef.current && isNativeShell();
    runRef.current.phoneControl = phoneControl;
    const decision = classifyToolCall(step.name, step.args, { phoneControl });
    if (!decision.allowed) {
      runRef.current.recipe = null;
      setBlocked(true);
      push(addSystem(tr("policy.blockedTool")));
      saveJournalRef(markFailed(currentJournal(), "policy_blocked", Date.now()));
      setStatus("");
      return;
    }
    const id = newId();
    const proposal = { ...toolToProposal({ name: step.name, args: step.args }), risk: decision.risk };
    push({
      id,
      role: "agent",
      kind: "action",
      text: "",
      action: proposal,
      actionState: "pending",
      tool: { name: step.name, args: step.args },
      at: Date.now(),
    });
    saveJournalRef(
      markAwaiting(currentJournal(), { messageId: id, tool: step.name, title: proposal.title }),
    );
    void recordAction({ id, at: Date.now(), tool: step.name, title: proposal.title, status: "proposed" });
    setStatus(tr("recipe.step", { current: rr.index + 1, total: rr.recipe.steps.length }));
  }

  function startRecipe(id: string) {
    const recipe = recipes.find((r) => r.id === id);
    if (!recipe || recipe.steps.length === 0) return;
    if (busyRef.current || runRef.current.recipe) {
      setStatus(tr("recipe.stopFirst"));
      return;
    }
    beginTask();
    runRef.current.recipe = { recipe, index: 0 };
    setSettingsOpen(false);
    push(addSystem(tr("recipe.started", { name: recipe.name, count: recipe.steps.length })));
    presentRecipeStep();
  }

  async function saveCurrentRecipe() {
    if (!saveRecipeSteps || saveRecipeSteps.length === 0) return;
    try {
      const saved = await addRecipe(recipeName, saveRecipeSteps);
      setRecipes(await loadRecipes());
      setSaveRecipeSteps(null);
      setRecipeName("");
      push(addSystem(tr("recipe.saved", { name: saved.name, count: saved.steps.length })));
    } catch {
      setStatus(tr("recipe.saveFailed"));
    }
  }

  function dismissRecipeSave() {
    setSaveRecipeSteps(null);
    setRecipeName("");
  }

  function dismissIphoneGuide() {
    setIphoneGuideOpen(false);
    try {
      localStorage.setItem(IPHONE_GUIDE_KEY, "1");
    } catch {
      // Ignore.
    }
  }

  async function answerAction(message: Message, allow: boolean) {
    if (!message.action || !message.tool || message.actionState !== "pending") return;
    const action = message.action;
    const tool = message.tool;
    const taskId = runRef.current.id;
    const recipeRun = runRef.current.recipe;
    setStopped(false);

    if (!allow) {
      update({ ...message, actionState: "cancelled" });
      void recordAction({
        id: message.id,
        at: Date.now(),
        tool: tool.name,
        title: action.title,
        status: "cancelled",
      });
      push(addSystem(tr("status.cancelled", { title: action.title })));
      setStatus("");
      if (recipeRun) {
        runRef.current.recipe = null;
        saveJournalRef(markDone(currentJournal(), Date.now()));
        push(addSystem(tr("recipe.stopped", { name: recipeRun.recipe.name })));
        return;
      }
      const cancelled = {
        messageId: message.id,
        name: tool.name,
        ok: false,
        summary: "The user cancelled this step.",
      };
      saveJournalRef(markResult(currentJournal(), cancelled, Date.now()));
      void runAgent(
        { toolResult: { name: cancelled.name, ok: cancelled.ok, summary: cancelled.summary } },
        buildHistory(),
      );
      return;
    }

    // Second policy check at the moment of the tap, in case the call changed.
    const decision = classifyToolCall(tool.name, tool.args, {
      phoneControl: runRef.current.phoneControl,
    });
    if (!decision.allowed) {
      update({ ...message, actionState: "failed" });
      void recordAction({
        id: message.id,
        at: Date.now(),
        tool: tool.name,
        title: action.title,
        status: "failed",
      });
      setBlocked(true);
      push(addSystem(tr("policy.blockedTool")));
      if (recipeRun) {
        runRef.current.recipe = null;
        saveJournalRef(markFailed(currentJournal(), "policy_blocked", Date.now()));
        setStatus("");
        return;
      }
      const blockedResult = {
        messageId: message.id,
        name: tool.name,
        ok: false,
        summary: "Blocked by the safety policy. Nothing ran.",
      };
      saveJournalRef(markResult(currentJournal(), blockedResult, Date.now()));
      void runAgent(
        {
          toolResult: {
            name: blockedResult.name,
            ok: blockedResult.ok,
            summary: blockedResult.summary,
          },
        },
        buildHistory(),
      );
      return;
    }

    update({ ...message, actionState: "allowed" });
    void recordAction({
      id: message.id,
      at: Date.now(),
      tool: tool.name,
      title: action.title,
      status: "approved",
    });

    // Journal: mark the step as executing before it runs. After a reload an
    // executing step is never run again.
    const executing = markExecuting(currentJournal(), Date.now());
    journalRef.current = executing;
    await saveJournal(executing);

    // Phone steps run only on the built-in test screen (Stage 3 + Stage 4 guard).
    // Web steps open the app or draft with exact content. Nothing here sends or pays.
    const outcome = tool.name.startsWith("phone_")
      ? await runPhoneAction(tool)
      : await runWebAction(tool);
    const recorded = {
      messageId: message.id,
      name: tool.name,
      ok: outcome.ok,
      summary: outcome.summary,
    };
    saveJournalRef(markResult(journalRef.current ?? executing, recorded, Date.now()));
    // STOP during the step closes the task: do not send its result to the model.
    if (runRef.current.id !== taskId) return;
    if (outcome.ok) {
      runRef.current.failures = 0;
      void recordAction({
        id: message.id,
        at: Date.now(),
        tool: tool.name,
        title: action.title,
        status: "handed_off",
      });
      push(addSystem(tr(outcome.noticeKey, outcome.noticeVars)));
      setStatus(tr("status.allowed", { title: action.title }));
      if (recipeRun) {
        // Phase 9: show the next saved step without any AI call.
        saveJournalRef(markReported(currentJournal(), Date.now()));
        recipeRun.index += 1;
        presentRecipeStep();
        return;
      }
      runRef.current.taskSteps = [
        ...runRef.current.taskSteps,
        { name: tool.name, args: tool.args, title: action.title },
      ];
    } else {
      runRef.current.failures += 1;
      update({ ...message, actionState: "failed" });
      void recordAction({
        id: message.id,
        at: Date.now(),
        tool: tool.name,
        title: action.title,
        status: "failed",
      });
      push(addSystem(tr(outcome.noticeKey)));
      if (recipeRun) {
        runRef.current.recipe = null;
        push(addSystem(tr("recipe.stepFailed", { name: recipeRun.recipe.name })));
        saveJournalRef(markFailed(executing, "recipe_step_failed", Date.now()));
        setStatus("");
        return;
      }
      if (runRef.current.failures >= 2) {
        // Stage 3 rule: stop after 2 failed steps and ask the user.
        push(addSystem(tr("status.failureLimit")));
        saveJournalRef(markFailed(journalRef.current ?? executing, "tool_failed", Date.now()));
        setStatus("");
        return;
      }
      setStatus("");
    }
    void runAgent(
      { toolResult: { name: recorded.name, ok: recorded.ok, summary: recorded.summary } },
      buildHistory(),
    );
  }

  /** Continue an interrupted task by sending the result already recorded, never by re-running the action. */
  function continueResume() {
    const pending = resumeResult;
    if (!pending || busyRef.current) return;
    setResumeResult(null);
    runRef.current.steps = journalRef.current?.steps ?? 0;
    setSteps(runRef.current.steps);
    setBlocked(false);
    setStopped(false);
    void runAgent(
      { toolResult: { name: pending.name, ok: pending.ok, summary: pending.summary } },
      buildHistory(),
    );
  }

  /** Drop the recorded result; the task stays closed and nothing runs again. */
  function dismissResume() {
    setResumeResult(null);
    saveJournalRef(markDone(currentJournal(), Date.now()));
  }

  async function clearHistory() {
    messagesRef.current = [];
    setMessages([]);
    try {
      await db.clearMessages();
    } catch {
      // Memory is already empty.
    }
  }

  const hasPending = messages.some((m) => m.kind === "action" && m.actionState === "pending");
  const visualState: AgentVisualState = listening
    ? "listening"
    : busy
      ? "thinking"
      : hasPending
        ? "confirming"
        : blocked
          ? "blocked"
          : stopped
            ? "stopped"
            : "idle";

  return (
    <div className="spatial-shell">
      <div className="spatial-backdrop" aria-hidden="true">
        <div className="spatial-grid-floor" />
      </div>

      <Header
        online={online}
        steps={steps}
        maxSteps={MAX_STEPS}
        aiCalls={aiCalls}
        onSettings={() => setSettingsOpen(true)}
        onStop={stopAll}
        onBack={() => window.history.back()}
        onForward={() => window.history.forward()}
        onFeatures={() => setFeaturesOpen(true)}
      />

      {!online && (
        <p className="status-banner offline-banner" role="status">
          {tr("status.offline")}
        </p>
      )}

      <main className="workspace-scroll" aria-busy={!loaded}>
        <Orb3D
          state={visualState}
          compact={messages.length > 0}
          label={tr(`orb.${visualState}`)}
        />
        <ChatThread
          messages={messages}
          onAllow={(m) => answerAction(m, true)}
          onCancel={(m) => answerAction(m, false)}
          onExample={(v) => { textRef.current = v; setText(v); }}
        />
        <div ref={threadEnd} />
      </main>

      {resumeResult && (
        <aside className="status-banner resume-banner" role="status">
          <span>{tr("resume.text")}</span>
          <span className="resume-actions">
            <button type="button" className="btn-3d btn-allow" onClick={continueResume}>
              {tr("resume.continue")}
            </button>
            <button type="button" className="btn-3d btn-cancel" onClick={dismissResume}>
              {tr("resume.dismiss")}
            </button>
          </span>
        </aside>
      )}

      {saveRecipeSteps && (
        <aside className="status-banner resume-banner recipe-banner" role="status">
          <label className="recipe-name-field">
            <span>{tr("recipe.savePrompt", { count: saveRecipeSteps.length })}</span>
            <input
              type="text"
              className="setting-input recipe-name-input"
              value={recipeName}
              maxLength={60}
              onChange={(e) => setRecipeName(e.target.value.slice(0, 60))}
              placeholder={tr("recipe.namePlaceholder")}
              aria-label={tr("recipe.name")}
            />
          </label>
          <span className="resume-actions">
            <button type="button" className="btn-3d btn-allow" onClick={() => { void saveCurrentRecipe(); }}>
              {tr("recipe.save")}
            </button>
            <button type="button" className="btn-3d btn-cancel" onClick={dismissRecipeSave}>
              {tr("recipe.skip")}
            </button>
          </span>
        </aside>
      )}

      <p className="status-line" role="status" aria-live="polite">
        {status}
      </p>

      <Composer
        text={text}
        onTextChange={(v) => { textRef.current = v; setText(v); }}
        listening={listening}
        busy={busy}
        onTalkStart={() => {
          if (!commandConsentAccepted) {
            // Do not auto-start after consent: the user may have released the button.
            pendingCommandRef.current = null;
            setCommandConsentOpen(true);
            return;
          }
          void startTalk();
        }}
        onTalkEnd={() => {
          void endTalk();
        }}
        onSendText={() => {
          if (!commandConsentAccepted) {
            pendingCommandRef.current = () => { sendText(); };
            setCommandConsentOpen(true);
            return;
          }
          sendText();
        }}
        onPickImage={(file) => {
          if (!commandConsentAccepted) {
            pendingCommandRef.current = () => { void sendImage(file); };
            setCommandConsentOpen(true);
            return;
          }
          void sendImage(file);
        }}
      />

      <SettingsSheet
        open={settingsOpen}
        settings={settings}
        vault={vault}
        onChange={changeSettings}
        onVaultChange={changeVault}
        onOpenPrivacy={() => setPrivacyMode("review")}
        onClearHistory={clearHistory}
        memoryEnabled={memoryEnabled}
        memoryFacts={memoryFacts}
        memorySummaries={memorySummaries}
        onMemoryToggle={toggleMemory}
        onMemoryDelete={deleteMemory}
        onMemoryClear={clearMemory}
        onMemoryBackup={backupMemory}
        onMemoryExport={() => { void handleExport(); }}
        memoryExportStatus={exportStatus}
        gdriveAppsScriptUrl={gdriveAppsScriptUrl}
        onGdriveAppsScriptUrl={(v) => { setGdriveAppsScriptUrl(v); db.setKv("gdriveAppsScriptUrl", v).catch(() => {}); }}
        aiTeamChoice={aiTeamChoice}
        onAiTeamChoice={(c) => changeAiTeam({ choice: c })}
        aiTeamOracleKey={aiTeamOracleKey}
        onAiTeamOracleKey={(v) => changeAiTeam({ oracleKey: v })}
        aiTeamCloudKey={aiTeamCloudKey}
        onAiTeamCloudKey={(v) => changeAiTeam({ cloudKey: v })}
        onOpenPhoneControl={() => setPhoneControlOpen(true)}
        recipes={recipes}
        onRunRecipe={(id) => startRecipe(id)}
        onDeleteRecipe={(id) => {
          void deleteRecipe(id).then(() => loadRecipes()).then(setRecipes);
        }}
        onOpenIphoneGuide={() => {
          setSettingsOpen(false);
          setIphoneGuideOpen(true);
        }}
        onClose={() => setSettingsOpen(false)}
      />

      <IphoneGuide open={iphoneGuideOpen} onClose={dismissIphoneGuide} />

      <PhoneControlModal
        open={phoneControlOpen}
        phoneChat={phoneChat}
        onPhoneChatChange={changePhoneChat}
        onClose={() => setPhoneControlOpen(false)}
      />

      <FeaturesModal open={featuresOpen} onClose={() => setFeaturesOpen(false)} />

      {privacyMode && (
        <PrivacyModal
          review={privacyMode === "review"}
          onAccept={() => {
            acceptPrivacy();
            setPrivacyMode(null);
          }}
          onClose={() => setPrivacyMode(null)}
        />
      )}

      {keyPromptMode && (
        <KeyPromptModal
          onAdd={() => {
            setKeyPromptMode(false);
            try {
              localStorage.setItem("skydriver.keyPrompt.v1", "1");
            } catch {
              // ignore
            }
            setSettingsOpen(true);
          }}
          onSkip={() => {
            setKeyPromptMode(false);
            try {
              localStorage.setItem("skydriver.keyPrompt.v1", "1");
            } catch {
              // ignore
            }
          }}
        />
      )}

      {commandConsentOpen && (
        <CommandConsentModal
          onAccept={() => {
            try {
              localStorage.setItem(CONSENT_KEY, "1");
            } catch {
              // ignore
            }
            setCommandConsentAccepted(true);
            setCommandConsentOpen(false);
            const pending = pendingCommandRef.current;
            pendingCommandRef.current = null;
            if (pending) pending();
          }}
          onClose={() => {
            pendingCommandRef.current = null;
            setCommandConsentOpen(false);
          }}
        />
      )}

      {showBoot && <LoadingScreen done={loaded} onFinished={() => setShowBoot(false)} />}
    </div>
  );
}
