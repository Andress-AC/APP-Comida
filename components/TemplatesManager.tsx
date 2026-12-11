"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { DayTemplate, LogFoodOption, MEAL_CATEGORIES, MEAL_CATEGORY_LABELS, MealCategory } from "@/lib/types";
import { saveTemplate, deleteTemplate } from "@/actions/templates";
import FoodSelector from "@/components/FoodSelector";
import RecipeSelector, { RecipeOption } from "@/components/RecipeSelector";

export interface DraftItem {
  key: string;
  food_id: string | null;
  recipe_id: string | null;
  name: string;
  /** grams for foods, servings for recipes */
  quantity: string;
  meal_type: MealCategory;
}

interface Props {
  templates: DayTemplate[];
  foods: LogFoodOption[];
  recipes: RecipeOption[];
  favoriteFoodIds?: Set<string>;
  favoriteRecipeIds?: Set<string>;
  todayItems: Omit<DraftItem, "key">[];
}

interface Draft {
  id?: string;
  name: string;
  items: DraftItem[];
}

let keySeq = 0;
const newKey = () => `k${++keySeq}`;

function templateToDraft(tpl: DayTemplate): Draft {
  return {
    id: tpl.id,
    name: tpl.name,
    items: (tpl.day_template_items ?? []).map((i) => ({
      key: newKey(),
      food_id: i.food_id,
      recipe_id: i.recipe_id,
      name: i.food?.name ?? i.recipe?.name ?? "?",
      quantity: i.food_id ? String(i.quantity_grams ?? 100) : String(i.multiplier ?? 1),
      meal_type: i.meal_type,
    })),
  };
}

export default function TemplatesManager({ templates, foods, recipes, favoriteFoodIds, favoriteRecipeIds, todayItems }: Props) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete(id: string) {
    setBusy(true);
    const res = await deleteTemplate(id);
    setBusy(false);
    setConfirmDeleteId(null);
    if (res.error) setError(res.error);
    else router.refresh();
  }

  async function handleSave() {
    if (!draft) return;
    setBusy(true);
    setError(null);
    const res = await saveTemplate({
      id: draft.id,
      name: draft.name,
      items: draft.items.map((i) => ({
        food_id: i.food_id,
        recipe_id: i.recipe_id,
        quantity_grams: i.food_id ? Number(i.quantity) || 0 : null,
        multiplier: i.recipe_id ? Number(i.quantity) || 1 : 1,
        meal_type: i.meal_type,
      })),
    });
    setBusy(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setDraft(null);
    router.refresh();
  }

  if (draft) {
    return (
      <TemplateEditor
        draft={draft}
        setDraft={setDraft}
        foods={foods}
        recipes={recipes}
        favoriteFoodIds={favoriteFoodIds}
        favoriteRecipeIds={favoriteRecipeIds}
        todayItems={todayItems}
        busy={busy}
        error={error}
        onCancel={() => { setDraft(null); setError(null); }}
        onSave={handleSave}
      />
    );
  }

  return (
    <div className="space-y-3">
      <button
        onClick={() => setDraft({ name: "", items: [] })}
        className="btn-primary w-full py-3"
      >
        + Nueva plantilla
      </button>

      {error && <p className="text-sm" style={{ color: "var(--coral)" }}>{error}</p>}

      {templates.length === 0 && (
        <p className="text-sm text-center py-6" style={{ color: "var(--text-muted)" }}>
          Aún no tienes plantillas. Crea una con los alimentos y recetas de un día tipo.
        </p>
      )}

      {templates.map((tpl) => {
        const items = tpl.day_template_items ?? [];
        const meals = MEAL_CATEGORIES.filter((m) => items.some((i) => i.meal_type === m.value));
        return (
          <div key={tpl.id} className="glass-card-static p-4 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold truncate" style={{ color: "var(--text-primary)" }}>{tpl.name}</p>
                <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                  {items.length} elemento{items.length !== 1 ? "s" : ""}
                  {meals.length > 0 && ` · ${meals.map((m) => m.label).join(", ")}`}
                </p>
              </div>
              {confirmDeleteId === tpl.id ? (
                <div className="flex gap-1.5 flex-shrink-0">
                  <button onClick={() => handleDelete(tpl.id)} disabled={busy} className="btn-danger text-xs px-3 py-2">
                    {busy ? "..." : "Borrar"}
                  </button>
                  <button onClick={() => setConfirmDeleteId(null)} className="btn-ghost text-xs px-3 py-2">
                    No
                  </button>
                </div>
              ) : (
                <div className="flex gap-1.5 flex-shrink-0">
                  <button onClick={() => setDraft(templateToDraft(tpl))} className="btn-sage text-xs px-3 py-2">
                    Editar
                  </button>
                  <button
                    onClick={() => setConfirmDeleteId(tpl.id)}
                    aria-label="Borrar plantilla"
                    className="btn-ghost text-xs px-3 py-2"
                    style={{ color: "var(--coral)" }}
                  >
                    ✕
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function TemplateEditor({
  draft, setDraft, foods, recipes, favoriteFoodIds, favoriteRecipeIds, todayItems, busy, error, onCancel, onSave,
}: {
  draft: Draft;
  setDraft: (d: Draft) => void;
  foods: LogFoodOption[];
  recipes: RecipeOption[];
  favoriteFoodIds?: Set<string>;
  favoriteRecipeIds?: Set<string>;
  todayItems: Omit<DraftItem, "key">[];
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onSave: () => void;
}) {
  const [addType, setAddType] = useState<"food" | "recipe">("food");
  const [addMeal, setAddMeal] = useState<MealCategory>("desayuno");
  const [pickedFood, setPickedFood] = useState<LogFoodOption | null>(null);
  const [pickedRecipe, setPickedRecipe] = useState<RecipeOption | null>(null);
  const [addQty, setAddQty] = useState("");
  const [addUnit, setAddUnit] = useState("grams");
  const [selectorKey, setSelectorKey] = useState(0);

  function updateItem(key: string, patch: Partial<DraftItem>) {
    setDraft({ ...draft, items: draft.items.map((i) => (i.key === key ? { ...i, ...patch } : i)) });
  }

  function removeItem(key: string) {
    setDraft({ ...draft, items: draft.items.filter((i) => i.key !== key) });
  }

  function addItem() {
    let item: DraftItem | null = null;
    if (addType === "food" && pickedFood) {
      let grams = Number(addQty) || 0;
      if (addUnit !== "grams") {
        const u = pickedFood.food_units.find((fu) => fu.name === addUnit);
        if (u) grams = u.grams * (Number(addQty) || 1);
      }
      if (grams <= 0) return;
      item = { key: newKey(), food_id: pickedFood.id, recipe_id: null, name: pickedFood.name, quantity: String(Math.round(grams * 10) / 10), meal_type: addMeal };
    } else if (addType === "recipe" && pickedRecipe) {
      item = { key: newKey(), food_id: null, recipe_id: pickedRecipe.id, name: pickedRecipe.name, quantity: addQty || "1", meal_type: addMeal };
    }
    if (!item) return;
    setDraft({ ...draft, items: [...draft.items, item] });
    setPickedFood(null);
    setPickedRecipe(null);
    setAddQty("");
    setAddUnit("grams");
    setSelectorKey((k) => k + 1);
  }

  function copyToday() {
    setDraft({ ...draft, items: [...draft.items, ...todayItems.map((i) => ({ ...i, key: newKey() }))] });
  }

  const canAdd =
    addType === "food" ? !!pickedFood && Number(addQty) > 0 : !!pickedRecipe;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button onClick={onCancel} className="text-sm" style={{ color: "var(--text-muted)" }}>
          ← Volver
        </button>
        <span className="text-xs" style={{ color: "var(--text-muted)" }}>
          {draft.id ? "Editando plantilla" : "Nueva plantilla"}
        </span>
      </div>

      <input
        type="text"
        value={draft.name}
        onChange={(e) => setDraft({ ...draft, name: e.target.value })}
        placeholder='Nombre (ej: "Día de entreno")'
        className="input-dark text-base"
      />

      {/* Items grouped by meal */}
      <div className="glass-card-static p-4 space-y-3">
        {draft.items.length === 0 ? (
          <p className="text-sm text-center py-2" style={{ color: "var(--text-muted)" }}>
            Añade alimentos o recetas abajo.
          </p>
        ) : (
          MEAL_CATEGORIES.filter((m) => draft.items.some((i) => i.meal_type === m.value)).map((m) => (
            <div key={m.value} className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                {m.label}
              </p>
              {draft.items.filter((i) => i.meal_type === m.value).map((i) => (
                <div key={i.key} className="flex items-center gap-2">
                  <p className="flex-1 min-w-0 text-sm truncate" style={{ color: "var(--text-primary)" }}>{i.name}</p>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={i.quantity}
                    onChange={(e) => updateItem(i.key, { quantity: e.target.value })}
                    className="w-20 text-base text-right px-2 py-1.5 rounded-lg"
                    style={{ background: "#FFFFFF", border: "1px solid var(--border-subtle)", color: "var(--text-primary)", outline: "none" }}
                  />
                  <span className="text-xs w-6" style={{ color: "var(--text-muted)" }}>{i.food_id ? "g" : "rac"}</span>
                  <button
                    onClick={() => removeItem(i.key)}
                    aria-label="Quitar"
                    className="w-10 h-10 flex-shrink-0 flex items-center justify-center rounded-lg"
                    style={{ color: "var(--coral)" }}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          ))
        )}
      </div>

      {/* Add item */}
      <div className="glass-card-static p-4 space-y-3">
        <p className="text-sm font-semibold" style={{ color: "var(--text-secondary)" }}>Añadir</p>

        <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
          {MEAL_CATEGORIES.map((m) => (
            <button
              key={m.value}
              onClick={() => setAddMeal(m.value)}
              className="text-xs px-3 py-2 rounded-full font-medium flex-shrink-0"
              style={addMeal === m.value
                ? { background: "var(--amber)", color: "#fff" }
                : { background: "var(--bg-elevated)", color: "var(--text-secondary)" }}
            >
              {MEAL_CATEGORY_LABELS[m.value]}
            </button>
          ))}
        </div>

        <div className="flex gap-1 p-1 rounded-lg" style={{ background: "var(--bg-elevated)" }}>
          {(["food", "recipe"] as const).map((t) => (
            <button
              key={t}
              onClick={() => { setAddType(t); setPickedFood(null); setPickedRecipe(null); setAddQty(""); setAddUnit("grams"); }}
              className="flex-1 text-sm py-2 rounded-md font-medium"
              style={addType === t
                ? { background: "#fff", color: "var(--text-primary)", boxShadow: "0 1px 2px rgba(0,0,0,0.08)" }
                : { color: "var(--text-muted)" }}
            >
              {t === "food" ? "Alimento" : "Receta"}
            </button>
          ))}
        </div>

        {addType === "food" ? (
          <FoodSelector
            key={`f${selectorKey}`}
            foods={foods}
            favoriteFoodIds={favoriteFoodIds}
            showCategoryFilter={false}
            onSelect={(f) => { setPickedFood(f as LogFoodOption); setAddUnit("grams"); }}
          />
        ) : (
          <RecipeSelector
            key={`r${selectorKey}`}
            recipes={recipes}
            favoriteIds={favoriteRecipeIds}
            onSelect={setPickedRecipe}
          />
        )}

        {(pickedFood || pickedRecipe) && (
          <div className="flex gap-2">
            <input
              type="number"
              inputMode="decimal"
              min="0"
              value={addQty}
              onChange={(e) => setAddQty(e.target.value)}
              placeholder={addType === "food" ? "Cantidad" : "Raciones (1)"}
              className="input-dark text-base flex-1"
            />
            {addType === "food" && (pickedFood?.food_units.length ?? 0) > 0 && (
              <select value={addUnit} onChange={(e) => setAddUnit(e.target.value)} className="input-dark text-base w-36">
                <option value="grams">gramos</option>
                {pickedFood!.food_units.map((u) => (
                  <option key={u.id} value={u.name}>{u.name} ({u.grams}g)</option>
                ))}
              </select>
            )}
          </div>
        )}

        <button onClick={addItem} disabled={!canAdd} className="btn-sage w-full py-2.5">
          Añadir a {MEAL_CATEGORY_LABELS[addMeal].toLowerCase()}
        </button>

        {todayItems.length > 0 && (
          <button onClick={copyToday} className="w-full text-xs py-2" style={{ color: "var(--text-muted)" }}>
            Copiar lo registrado hoy ({todayItems.length})
          </button>
        )}
      </div>

      {error && <p className="text-sm" style={{ color: "var(--coral)" }}>{error}</p>}

      <div className="flex gap-2 sticky bottom-24">
        <button onClick={onCancel} className="btn-ghost flex-1 py-3">Cancelar</button>
        <button
          onClick={onSave}
          disabled={busy || !draft.name.trim() || draft.items.length === 0}
          className="btn-primary flex-[2] py-3"
        >
          {busy ? "Guardando..." : "Guardar plantilla"}
        </button>
      </div>
    </div>
  );
}
