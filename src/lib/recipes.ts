import * as db from "./db";
import type { Message } from "./types";
import { newId } from "./types";
import { isKnownTool, toolRisk } from "../../shared/toolCatalog";

// Phase 9 recipes: save the steps of a finished task on this device, then
// replay them in order without any AI call. Every replayed step still goes
// through the policy engine and still needs Allow. Phone steps stay on the
// built-in test screen until the owner approves more apps.

export type RecipeStep = {
  name: string;
  args: Record<string, unknown>;
  title?: string;
};

export type Recipe = {
  id: string;
  name: string;
  steps: RecipeStep[];
  createdAt: number;
  updatedAt: number;
};

export const RECIPES_KEY = "recipes";
export const MAX_RECIPE_STEPS = 15;
export const MAX_RECIPES = 50;
export const MAX_RECIPE_NAME = 60;
const MAX_ARG_CHARS = 2000;

function cleanArgs(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length > 12) return null;
  const out: Record<string, unknown> = {};
  for (const [key, value] of entries) {
    if (!/^[A-Za-z][A-Za-z0-9_]{0,30}$/.test(key)) return null;
    if (typeof value === "string") {
      if (value.length > MAX_ARG_CHARS) return null;
      out[key] = value;
    } else if (typeof value === "number" || typeof value === "boolean") {
      out[key] = value;
    } else {
      // No nested objects or arrays in saved steps.
      return null;
    }
  }
  return out;
}

/** Validate one saved step. Only action tools (confirm risk); never ask_user or finish. */
export function sanitizeRecipeStep(raw: {
  name?: unknown;
  args?: unknown;
  title?: unknown;
}): RecipeStep | null {
  const name = raw.name;
  if (!isKnownTool(name)) return null;
  if (toolRisk(name) !== "confirm") return null;
  const args = cleanArgs(raw.args ?? {});
  if (!args) return null;
  const title = typeof raw.title === "string" ? raw.title.trim().slice(0, 120) : "";
  return title ? { name, args, title } : { name, args };
}

/** Action steps that the user already allowed and that ran, newest task order. */
export function stepsFromMessages(messages: readonly Message[]): RecipeStep[] {
  const out: RecipeStep[] = [];
  for (const m of messages) {
    if (m.kind !== "action" || m.actionState !== "allowed" || !m.tool) continue;
    const step = sanitizeRecipeStep({ name: m.tool.name, args: m.tool.args, title: m.action?.title });
    if (!step) continue;
    out.push(step);
    if (out.length >= MAX_RECIPE_STEPS) break;
  }
  return out;
}

export function cleanRecipeName(raw: string, fallback = "Recipe"): string {
  const name = (raw ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_RECIPE_NAME);
  return name || fallback;
}

export function sanitizeRecipe(raw: unknown): Recipe | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || !r.id) return null;
  const steps: RecipeStep[] = [];
  if (Array.isArray(r.steps)) {
    for (const item of r.steps) {
      const step = sanitizeRecipeStep((item ?? {}) as { name?: unknown; args?: unknown; title?: unknown });
      if (step) steps.push(step);
      if (steps.length >= MAX_RECIPE_STEPS) break;
    }
  }
  if (steps.length === 0) return null;
  const now = Date.now();
  return {
    id: r.id,
    name: cleanRecipeName(typeof r.name === "string" ? r.name : ""),
    steps,
    createdAt: typeof r.createdAt === "number" ? r.createdAt : now,
    updatedAt: typeof r.updatedAt === "number" ? r.updatedAt : now,
  };
}

export async function loadRecipes(): Promise<Recipe[]> {
  try {
    const saved = await db.getKv<unknown>(RECIPES_KEY);
    if (!Array.isArray(saved)) return [];
    return saved
      .map(sanitizeRecipe)
      .filter((r): r is Recipe => r !== null)
      .slice(-MAX_RECIPES);
  } catch {
    return [];
  }
}

export async function saveRecipes(list: readonly Recipe[]): Promise<void> {
  await db.setKv(RECIPES_KEY, list.slice(-MAX_RECIPES));
}

export async function addRecipe(name: string, rawSteps: readonly RecipeStep[]): Promise<Recipe> {
  const steps = rawSteps
    .map((s) => sanitizeRecipeStep({ name: s.name, args: s.args, title: s.title }))
    .filter((s): s is RecipeStep => s !== null)
    .slice(0, MAX_RECIPE_STEPS);
  if (steps.length === 0) throw new Error("empty_recipe");
  const now = Date.now();
  const recipe: Recipe = {
    id: newId(),
    name: cleanRecipeName(name),
    steps,
    createdAt: now,
    updatedAt: now,
  };
  const list = await loadRecipes();
  await saveRecipes([...list, recipe].slice(-MAX_RECIPES));
  return recipe;
}

export async function deleteRecipe(id: string): Promise<void> {
  const list = await loadRecipes();
  await saveRecipes(list.filter((r) => r.id !== id));
}
