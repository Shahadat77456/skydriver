import { beforeEach, describe, expect, it } from "vitest";
import * as db from "./db";
import {
  RECIPES_KEY,
  addRecipe,
  cleanRecipeName,
  deleteRecipe,
  loadRecipes,
  sanitizeRecipe,
  sanitizeRecipeStep,
  stepsFromMessages,
} from "./recipes";
import { classifyToolCall } from "./policy";
import type { Message } from "./types";

describe("recipe steps", () => {
  it("keeps a confirm action step with plain args", () => {
    const step = sanitizeRecipeStep({
      name: "dial",
      args: { number: "0780000000" },
      title: "Call 0780000000",
    });
    expect(step).toEqual({ name: "dial", args: { number: "0780000000" }, title: "Call 0780000000" });
  });

  it("drops automatic tools, unknown tools and nested or oversized args", () => {
    expect(sanitizeRecipeStep({ name: "ask_user", args: { question: "Which Sam?" } })).toBeNull();
    expect(sanitizeRecipeStep({ name: "finish", args: { message: "Done." } })).toBeNull();
    expect(sanitizeRecipeStep({ name: "shell", args: {} })).toBeNull();
    expect(sanitizeRecipeStep({ name: "phon", args: {} })).toBeNull();
    expect(sanitizeRecipeStep({ name: "dial", args: { number: { nested: true } } })).toBeNull();
    expect(sanitizeRecipeStep({ name: "save_note", args: { title: "x", body: "a".repeat(3000) } })).toBeNull();
    expect(sanitizeRecipeStep({ name: "dial", args: [] })).toBeNull();
  });

  it("collects only steps that were allowed and ran", () => {
    const base = { role: "agent" as const, kind: "action" as const, text: "", at: 1 };
    const messages: Message[] = [
      {
        ...base,
        id: "1",
        actionState: "allowed",
        action: { title: "Call Sam", app: "Phone dialer", detail: "0780000000", tool: "dial", risk: "confirm" },
        tool: { name: "dial", args: { number: "0780000000" } },
      },
      {
        ...base,
        id: "2",
        actionState: "cancelled",
        action: { title: "Open maps", app: "Maps", detail: "Kigali", tool: "open_maps", risk: "confirm" },
        tool: { name: "open_maps", args: { destination: "Kigali" } },
      },
      {
        ...base,
        id: "3",
        actionState: "allowed",
        action: { title: "Save note", app: "Notes", detail: "buy milk", tool: "save_note", risk: "confirm" },
        tool: { name: "save_note", args: { title: "Milk", body: "buy milk" } },
      },
      // An old/unknown tool must never become a recipe step.
      { ...base, id: "4", actionState: "allowed", tool: { name: "shell", args: { cmd: "ls" } } },
    ];
    const steps = stepsFromMessages(messages);
    expect(steps.map((s) => s.name)).toEqual(["dial", "save_note"]);
    expect(steps[0].title).toBe("Call Sam");
  });

  it("cleans recipe names", () => {
    expect(cleanRecipeName("  Morning   call  ")).toBe("Morning call");
    expect(cleanRecipeName("   ")).toBe("Recipe");
    expect(cleanRecipeName("x".repeat(100)).length).toBe(60);
  });

  it("re-checks old phone steps on replay: blocked when phone control is off", () => {
    const step = sanitizeRecipeStep({ name: "phone_tap", args: { element: "3" } });
    expect(step).not.toBeNull();
    if (!step) return;
    expect(classifyToolCall(step.name, step.args, { phoneControl: false }).allowed).toBe(false);
    expect(classifyToolCall(step.name, step.args, { phoneControl: true }).allowed).toBe(true);
  });
});

describe("recipe storage", () => {
  beforeEach(async () => {
    await db.setKv(RECIPES_KEY, []);
  });

  it("saves, lists and deletes a recipe on this device", async () => {
    const saved = await addRecipe("Call and note", [
      { name: "dial", args: { number: "0780000000" }, title: "Call" },
      { name: "save_note", args: { title: "Milk", body: "buy milk" } },
    ]);
    expect(saved.name).toBe("Call and note");
    expect(saved.steps).toHaveLength(2);
    expect((await loadRecipes()).map((r) => r.id)).toContain(saved.id);

    await deleteRecipe(saved.id);
    expect(await loadRecipes()).toHaveLength(0);
  });

  it("refuses to save an empty or invalid recipe", async () => {
    await expect(addRecipe("Empty", [])).rejects.toThrow("empty_recipe");
    await expect(addRecipe("Bad", [{ name: "finish", args: { message: "x" } }])).rejects.toThrow("empty_recipe");
  });

  it("drops invalid saved records and keeps valid ones", () => {
    const good = sanitizeRecipe({
      id: "r1",
      name: "Good",
      steps: [
        { name: "dial", args: { number: "0780000000" } },
        { name: "finish", args: { message: "x" } },
      ],
      createdAt: 1,
      updatedAt: 2,
    });
    expect(good?.steps).toHaveLength(1);
    expect(sanitizeRecipe({ id: "r2", name: "Bad", steps: [{ name: "shell", args: {} }] })).toBeNull();
    expect(sanitizeRecipe(null)).toBeNull();
  });
});
