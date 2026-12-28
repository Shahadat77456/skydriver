import { z } from "zod";
import { TOOL_NAMES, toolsForModel, type ToolMeta, type ToolName } from "../shared/toolCatalog";

export { TOOL_NAMES, type ToolName };

// Phone number as typed by a person: digits, spaces, dashes, brackets, optional leading +.
const phone = z
  .string()
  .trim()
  .min(5)
  .max(24)
  .regex(/^\+?[0-9][0-9 ()\-]*$/, "digits only")
  .refine((v) => {
    const digits = v.replace(/\D/g, "").length;
    return digits >= 5 && digits <= 15;
  }, "5 to 15 digits")
  .transform((v) => v.replace(/[ ()\-]/g, ""));

const text = (max: number) => z.string().trim().min(1).max(max);

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

const httpsUrl = z.string().trim().max(2000).refine(isHttpsUrl, "https links only");

// One schema per tool name in shared/toolCatalog.ts. The Record type makes the
// type check fail if a tool is added to the catalog without its schema here.
export const toolArgs: Record<ToolName, z.ZodType> = {
  ask_user: z.object({ question: text(500) }).strict(),
  finish: z.object({ message: text(1000) }).strict(),
  open_url: z.object({ url: httpsUrl }).strict(),
  dial: z.object({ number: phone }).strict(),
  draft_sms: z.object({ to: phone, body: text(1000) }).strict(),
  draft_whatsapp: z
    .object({ to: z.string().trim().max(80).optional(), body: text(1000) })
    .strict(),
  draft_email: z
    .object({
      to: z.string().trim().max(254).optional(),
      subject: z.string().trim().max(200).optional(),
      body: text(2000),
    })
    .strict(),
  open_maps: z.object({ destination: text(300) }).strict(),
  create_calendar_file: z
    .object({
      title: text(200),
      start: text(40),
      end: z.string().trim().max(40).optional(),
      location: z.string().trim().max(200).optional(),
      notes: z.string().trim().max(1000).optional(),
    })
    .strict(),
  save_note: z.object({ title: text(200), body: text(5000) }).strict(),
  phone_open_app: z
    .object({
      package: z
        .string()
        .trim()
        .min(3)
        .max(120)
        .regex(/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/, "package name only"),
    })
    .strict(),
  phone_tap: z.object({ element: z.string().trim().regex(/^[0-9]{1,2}$/, "element number") }).strict(),
  phone_type: z
    .object({
      text: text(500),
      element: z.string().trim().regex(/^[0-9]{1,2}$/, "element number").optional(),
    })
    .strict(),
  phone_scroll: z
    .object({
      direction: z.enum(["forward", "backward"]).optional(),
      element: z.string().trim().regex(/^[0-9]{1,2}$/, "element number").optional(),
    })
    .strict(),
  phone_back: z.object({}).strict(),
};

export type ToolCall = { name: ToolName; args: Record<string, unknown> };

/** Validate one model tool call with zod. Never trust the model. */
export function validateToolCall(
  rawName: unknown,
  rawArgs: unknown,
): { ok: true; call: ToolCall } | { ok: false; reason: "unknown_tool" | "bad_args" } {
  if (typeof rawName !== "string" || !Object.hasOwn(toolArgs, rawName)) {
    return { ok: false, reason: "unknown_tool" };
  }
  const name = rawName as ToolName;
  const parsed = toolArgs[name].safeParse(rawArgs ?? {});
  if (!parsed.success) return { ok: false, reason: "bad_args" };
  return { ok: true, call: { name, args: parsed.data as Record<string, unknown> } };
}

// Gemini generateContent function declarations, built from the shared catalog.
// Phone tools are added only when the phone asks for phone control.
export function geminiToolDeclarations(phoneControl = false) {
  return toolsForModel(phoneControl).map((t: ToolMeta) => ({
    name: t.name,
    description: t.description,
    parameters: {
      type: "OBJECT",
      properties: Object.fromEntries(
        t.params.map((param) => [param.name, { type: param.type, description: param.description }]),
      ),
      required: t.params.filter((param) => param.required).map((param) => param.name),
    },
  }));
}

// OpenAI-compatible tools (OpenRouter, Groq, Alibaba Qwen), same catalog.
export function openAiToolDeclarations(phoneControl = false) {
  return toolsForModel(phoneControl).map((t: ToolMeta) => ({
    type: "function" as const,
    function: {
      name: t.name,
      description: t.description,
      parameters: {
        type: "object",
        properties: Object.fromEntries(
          t.params.map((param) => [
            param.name,
            { type: param.type.toLowerCase(), description: param.description },
          ]),
        ),
        required: t.params.filter((param) => param.required).map((param) => param.name),
      },
    },
  }));
}

// Web-only lists kept for existing imports and tests.
export const TOOL_DECLARATIONS = geminiToolDeclarations(false);
export const OPENAI_TOOL_DECLARATIONS = openAiToolDeclarations(false);
