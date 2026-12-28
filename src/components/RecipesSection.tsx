import { useState } from "react";
import { tr } from "../i18n";
import type { Recipe } from "../lib/recipes";

type Props = {
  recipes: Recipe[];
  onRun: (id: string) => void;
  onDelete: (id: string) => void;
};

/** Phase 9: saved steps on this device. Replay uses no AI and still asks Allow. */
export default function RecipesSection({ recipes, onRun, onDelete }: Props) {
  const [confirmId, setConfirmId] = useState<string | null>(null);

  return (
    <div className="setting-field">
      <span className="setting-label">{tr("recipe.sectionTitle")}</span>
      <small className="setting-hint">{tr("recipe.hint")}</small>
      {recipes.length === 0 ? (
        <p className="setting-hint">{tr("recipe.empty")}</p>
      ) : (
        <div className="recipe-list">
          {recipes.map((recipe) => (
            <div key={recipe.id} className="recipe-row">
              <div className="recipe-copy">
                <span className="setting-label">{recipe.name}</span>
                <small className="setting-hint">
                  {tr("recipe.steps", { count: recipe.steps.length })}
                </small>
              </div>
              <div className="action-card-buttons recipe-actions">
                {confirmId === recipe.id ? (
                  <>
                    <button
                      type="button"
                      className="btn-3d btn-cancel btn-danger-3d"
                      onClick={() => {
                        setConfirmId(null);
                        onDelete(recipe.id);
                      }}
                    >
                      {tr("recipe.confirmDelete")}
                    </button>
                    <button
                      type="button"
                      className="btn-3d btn-cancel"
                      onClick={() => setConfirmId(null)}
                    >
                      {tr("recipe.cancel")}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn-3d btn-allow"
                      onClick={() => onRun(recipe.id)}
                    >
                      {tr("recipe.run")}
                    </button>
                    <button
                      type="button"
                      className="btn-3d btn-cancel"
                      onClick={() => setConfirmId(recipe.id)}
                    >
                      {tr("recipe.delete")}
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
