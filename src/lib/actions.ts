import * as db from "./db";
import { newId } from "./types";
import {
  buildDialUri,
  buildIcs,
  buildMailtoUri,
  buildMapsUri,
  buildSmsUri,
  buildWhatsAppUri,
  classifyToolCall,
  isSafeActionUri,
  toolResultSummary,
} from "./policy";

export type WebToolCall = { name: string; args: Record<string, unknown> };

export type ActionOutcome = {
  ok: boolean;
  /** Locale key for the notice shown in the thread. */
  noticeKey: string;
  noticeVars?: Record<string, string>;
  /** Tool result text that goes back to the model. */
  summary: string;
};

export type NoteRecord = {
  id: string;
  title: string;
  body: string;
  at: number;
};

export const NOTES_KEY = "notes";

function s(args: Record<string, unknown>, key: string): string {
  return typeof args[key] === "string" ? (args[key] as string) : "";
}

function clickLink(href: string, target?: string, download?: string): void {
  // Final check: only safe schemes may open.
  if (!isSafeActionUri(href)) return;
  const link = document.createElement("a");
  link.href = href;
  if (target) {
    link.target = target;
    link.rel = "noopener noreferrer";
  }
  if (download) {
    link.download = download;
  }
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/** Open a new tab. Falls back to a link click when popups are blocked. */
function openInNewTab(url: string): void {
  // Final check: only safe schemes may open.
  if (!isSafeActionUri(url)) return;
  let opened: Window | null = null;
  try {
    opened = window.open(url, "_blank", "noopener,noreferrer");
  } catch {
    opened = null;
  }
  if (!opened) {
    try {
      clickLink(url, "_blank");
    } catch {
      // The notice still tells the user what happened.
    }
  }
}

function fail(): ActionOutcome {
  return {
    ok: false,
    noticeKey: "status.actionFailed",
    summary: "The step could not run. Nothing was opened.",
  };
}

/**
 * Run one web action the user allowed. Drafts only open with the content filled in.
 * Nothing here sends a message, calls a number or pays.
 */
export async function runWebAction(tool: WebToolCall): Promise<ActionOutcome> {
  const args = tool.args ?? {};
  // Final phone-side policy check before any action runs or a link opens.
  const decision = classifyToolCall(tool.name, args);
  if (!decision.allowed) {
    return {
      ok: false,
      noticeKey: "policy.blockedTool",
      summary: "Blocked by the safety policy. Nothing ran.",
    };
  }
  try {
    switch (tool.name) {
      case "dial": {
        const number = s(args, "number");
        const uri = buildDialUri(number);
        if (!uri) return fail();
        clickLink(uri);
        return {
          ok: true,
          noticeKey: "status.dialerOpened",
          noticeVars: { number },
          summary: toolResultSummary("dial", args),
        };
      }
      case "open_url": {
        const url = s(args, "url");
        if (!isSafeActionUri(url) || !url.startsWith("https:")) return fail();
        openInNewTab(url);
        return { ok: true, noticeKey: "status.linkOpened", summary: toolResultSummary("open_url", args) };
      }
      case "draft_sms": {
        const to = s(args, "to");
        const body = s(args, "body");
        const uri = buildSmsUri(to, body);
        if (!uri) return fail();
        clickLink(uri);
        return {
          ok: true,
          noticeKey: "status.draftOpened",
          noticeVars: { app: "Messages" },
          summary: toolResultSummary("draft_sms", args),
        };
      }
      case "draft_whatsapp": {
        const uri = buildWhatsAppUri(s(args, "to") || undefined, s(args, "body"));
        if (!isSafeActionUri(uri)) return fail();
        openInNewTab(uri);
        return {
          ok: true,
          noticeKey: "status.draftOpened",
          noticeVars: { app: "WhatsApp" },
          summary: toolResultSummary("draft_whatsapp", args),
        };
      }
      case "draft_email": {
        const uri = buildMailtoUri({
          to: s(args, "to") || undefined,
          subject: s(args, "subject") || undefined,
          body: s(args, "body"),
        });
        if (!uri) return fail();
        clickLink(uri);
        return {
          ok: true,
          noticeKey: "status.draftOpened",
          noticeVars: { app: "Email" },
          summary: toolResultSummary("draft_email", args),
        };
      }
      case "open_maps": {
        const uri = buildMapsUri(s(args, "destination"));
        if (!uri) return fail();
        openInNewTab(uri);
        return {
          ok: true,
          noticeKey: "status.mapsOpened",
          noticeVars: { place: s(args, "destination") },
          summary: toolResultSummary("open_maps", args),
        };
      }
      case "create_calendar_file": {
        const title = s(args, "title");
        const ics = buildIcs({
          title,
          start: s(args, "start"),
          end: s(args, "end") || undefined,
          location: s(args, "location") || undefined,
          notes: s(args, "notes") || undefined,
        });
        if (!ics) return fail();
        const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        try {
          clickLink(url, undefined, "skydriver-event.ics");
        } finally {
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
        return {
          ok: true,
          noticeKey: "status.calendarSaved",
          noticeVars: { title },
          summary: toolResultSummary("create_calendar_file", args),
        };
      }
      case "save_note": {
        const title = s(args, "title");
        const body = s(args, "body");
        const saved = await db.getKv<NoteRecord[]>(NOTES_KEY);
        const list = Array.isArray(saved) ? saved : [];
        const note: NoteRecord = { id: newId(), title, body, at: Date.now() };
        await db.setKv(NOTES_KEY, [...list, note].slice(-200));
        return {
          ok: true,
          noticeKey: "status.noteSaved",
          noticeVars: { title },
          summary: toolResultSummary("save_note", args),
        };
      }
      default:
        return fail();
    }
  } catch {
    return fail();
  }
}
