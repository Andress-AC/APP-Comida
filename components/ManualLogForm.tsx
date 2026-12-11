"use client";

import { useMemo, useState } from "react";
import { LogFoodOption, LogRecipeOption, MEAL_CATEGORIES, MealCategory } from "@/lib/types";
import { logFood, logRecipe, logCustomMacros } from "@/actions/daily-logs";
import FoodSelector from "@/components/FoodSelector";
import RecipeSelector from "@/components/RecipeSelector";

type LogType = "food" | "recipe" | "custom";

interface Props {
  foods: LogFoodOption[];
  recipes: LogRecipeOption[];
  favoriteFoodIds?: Set<string>;
  favoriteRecipeIds?: Set<string>;
  recentFoods?: LogFoodOption[];
  /** If provided, logs are added to this date instead of today */
  date?: string;
}

function getDefaultMealType(): MealCategory {
  const hour = new Date().getHours();
  if (hour < 11) return "desayuno";
  if (hour < 14) return "comida";
  if (hour < 17) return "merienda";
  if (hour < 21) return "cena";
  return "cena";
}

export default function ManualLogForm({ foods, recipes, favoriteFoodIds, favoriteRecipeIds, recentFoods = [], date }: Props) {
  const [type, setType] = useState<LogType>("food");
  const [selectedFood, setSelectedFood] = useState<LogFoodOption | null>(null);
  const [selectedRecipe, setSelectedRecipe] = useState<LogRecipeOption | null>(null);
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("grams");
  const [mealType, setMealType] = useState<MealCategory>(getDefaultMealType);
  const [saving, setSaving] = useState(false);

  // Recipe ingredient editor
  const [removedIngredients, setRemovedIngredients] = useState<Set<string>>(new Set());
  // ingredientOverrides: ingredient id → custom grams (overrides original)
  const [ingredientOverrides, setIngredientOverrides] = useState<Record<string, string>>({});

  // Custom entry fields
  const [customName, setCustomName] = useState("");
  const [customKcal, setCustomKcal] = useState("");
  const [customProtein, setCustomProtein] = useState("");
  const [customFat, setCustomFat] = useState("");
  const [customCarbs, setCustomCarbs] = useState("");
  const [customFiber, setCustomFiber] = useState("");

  const sortedRecipes = useMemo(
    () =>
      [...recipes].sort((a, b) => {
        const af = favoriteRecipeIds?.has(a.id) ? 0 : 1;
        const bf = favoriteRecipeIds?.has(b.id) ? 0 : 1;
        return af - bf;
      }),
    [recipes, favoriteRecipeIds]
  );

  function switchType(t: LogType) {
    setType(t);
    setSelectedFood(null);
    setSelectedRecipe(null);
    setQuantity(t === "recipe" ? "1" : "");
    setUnit("grams");
    setRemovedIngredients(new Set());
    setIngredientOverrides({});
  }

  function resetForm() {
    setSelectedFood(null);
    setSelectedRecipe(null);
    setQuantity("");
    setUnit("grams");
    setRemovedIngredients(new Set());
    setIngredientOverrides({});
    setCustomName("");
    setCustomKcal("");
    setCustomProtein("");
    setCustomFat("");
    setCustomCarbs("");
    setCustomFiber("");
  }

  function handleSelectRecipe(r: { id: string; name: string }) {
    const full = sortedRecipes.find((x) => x.id === r.id) ?? null;
    setSelectedRecipe(full);
    setRemovedIngredients(new Set());
    setIngredientOverrides({});
  }

  // Compute totals from edited ingredient quantities
  function computeIngredientMacros(): { kcal: number; protein: number; fat: number; carbs: number; fiber: number } | null {
    if (!selectedRecipe) return null;
    const mult = Number(quantity) || 1;
    let kcal = 0, protein = 0, fat = 0, carbs = 0, fiber = 0;
    for (const ing of selectedRecipe.recipe_ingredients) {
      if (removedIngredients.has(ing.id)) continue;
      const override = ingredientOverrides[ing.id];
      const grams = override !== undefined ? Number(override) || 0 : (ing.quantity_grams ?? 0);
      const factor = grams / 100;
      kcal    += (ing.food?.kcal    ?? 0) * factor;
      protein += (ing.food?.protein ?? 0) * factor;
      fat     += (ing.food?.fat     ?? 0) * factor;
      carbs   += (ing.food?.carbs   ?? 0) * factor;
      fiber   += (ing.food?.fiber   ?? 0) * factor;
    }
    return {
      kcal:    Math.round(kcal    * mult * 10) / 10,
      protein: Math.round(protein * mult * 10) / 10,
      fat:     Math.round(fat     * mult * 10) / 10,
      carbs:   Math.round(carbs   * mult * 10) / 10,
      fiber:   Math.round(fiber   * mult * 10) / 10,
    };
  }

  const hasIngredientEdits =
    removedIngredients.size > 0 ||
    (selectedRecipe?.recipe_ingredients ?? []).some((ing) => {
      const o = ingredientOverrides[ing.id];
      return o !== undefined && Number(o) !== Number(ing.quantity_grams ?? 0);
    });

  function toggleRemoved(id: string) {
    setRemovedIngredients((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleSubmit() {
    setSaving(true);
    if (type === "food" && selectedFood) {
      let grams = Number(quantity);
      if (unit !== "grams") {
        const fu = selectedFood.food_units.find((u) => u.name === unit);
        if (fu) grams = fu.grams * Number(quantity);
      }
      await logFood(selectedFood.id, grams, mealType, date);
    } else if (type === "recipe" && selectedRecipe) {
      if (hasIngredientEdits) {
        const m = computeIngredientMacros()!;
        await logCustomMacros(
          `${selectedRecipe.name} (ajustada)`,
          m.kcal,
          m.protein,
          m.fat,
          m.carbs,
          m.fiber,
          mealType,
          date,
        );
      } else {
        await logRecipe(selectedRecipe.id, Number(quantity) || 1, mealType, date);
      }
    } else if (type === "custom" && customKcal) {
      await logCustomMacros(
        customName,
        Number(customKcal),
        customProtein ? Number(customProtein) : null,
        customFat ? Number(customFat) : null,
        customCarbs ? Number(customCarbs) : null,
        customFiber ? Number(customFiber) : null,
        mealType,
        date,
      );
    }
    resetForm();
    setSaving(false);
  }

  const canSubmit =
    type === "food" ? !!selectedFood && !!quantity
    : type === "recipe" ? !!selectedRecipe && !!quantity &&
        (removedIngredients.size === 0 || removedIngredients.size < selectedRecipe.recipe_ingredients.length)
    : !!customKcal;

  const TABS: { key: LogType; label: string }[] = [
    { key: "food", label: "Alimento" },
    { key: "recipe", label: "Receta" },
    { key: "custom", label: "Macros" },
  ];

  const previewMacros = hasIngredientEdits ? computeIngredientMacros() : null;

  return (
    <div className="glass-card-static p-5 space-y-4 animate-in animate-in-delay-3">
      <h3 className="text-sm font-semibold" style={{ color: "var(--text-secondary)" }}>
        Añadir{date ? ` al ${date}` : " manualmente"}
      </h3>

      {/* Tabs */}
      <div className="flex gap-2">
        {TABS.map(({ key, label }) => (
          <button
            key={key}
            onClick={() => switchType(key)}
            className="px-3 py-2 rounded-lg text-sm font-medium transition-all duration-200 flex-1"
            style={{
              background: type === key ? "var(--amber-glow)" : "var(--bg-card)",
              color: type === key ? "var(--amber)" : "var(--text-muted)",
              border: `1px solid ${type === key ? "var(--border-warm-strong)" : "var(--border-subtle)"}`,
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Food search */}
      {type === "food" && (
        <>
          {recentFoods.length > 0 && !selectedFood && (
            <div>
              <p className="text-xs mb-1.5" style={{ color: "var(--text-muted)" }}>Recientes</p>
              <div className="flex gap-1.5 flex-wrap">
                {recentFoods.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => { setSelectedFood(f); setUnit("grams"); }}
                    className="text-xs px-2.5 py-1 rounded-full transition-all"
                    style={{ background: "var(--bg-card)", border: "1px solid var(--border-subtle)", color: "var(--text-secondary)" }}
                  >
                    {f.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          <FoodSelector
            foods={foods}
            onSelect={(food) => { setSelectedFood(food as LogFoodOption); setUnit("grams"); }}
            placeholder="Buscar alimento..."
            showCategoryFilter={false}
            favoriteFoodIds={favoriteFoodIds}
          />
          {selectedFood && (
            <p className="text-xs px-2 py-1 rounded-lg" style={{ color: "var(--amber)", background: "var(--amber-glow)" }}>
              ✓ {selectedFood.name}
            </p>
          )}
        </>
      )}

      {/* Recipe search */}
      {type === "recipe" && (
        <>
          <RecipeSelector
            recipes={sortedRecipes}
            favoriteIds={favoriteRecipeIds}
            value={selectedRecipe?.name ?? ""}
            onSelect={(r) => handleSelectRecipe(r)}
            placeholder="Buscar receta..."
          />
          {selectedRecipe && (
            <>
              <p className="text-xs px-2 py-1 rounded-lg" style={{ color: "var(--amber)", background: "var(--amber-glow)" }}>
                ✓ {selectedRecipe.name}
              </p>

              {selectedRecipe.recipe_ingredients.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                      Ingredientes (por ración)
                    </p>
                    {hasIngredientEdits && (
                      <button
                        type="button"
                        onClick={() => { setIngredientOverrides({}); setRemovedIngredients(new Set()); }}
                        className="text-xs"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Restaurar
                      </button>
                    )}
                  </div>

                  <div className="rounded-xl overflow-hidden" style={{ border: "1px solid var(--border-subtle)" }}>
                    {selectedRecipe.recipe_ingredients.map((ing) => {
                      const removed = removedIngredients.has(ing.id);
                      const override = ingredientOverrides[ing.id];
                      const displayVal = override !== undefined ? override : String(ing.quantity_grams ?? "");
                      const isEdited = override !== undefined && Number(override) !== Number(ing.quantity_grams ?? 0);
                      return (
                        <div
                          key={ing.id}
                          className="flex items-center gap-2 pl-3 pr-1 py-1.5 border-b last:border-b-0"
                          style={{
                            borderColor: "var(--border-subtle)",
                            background: isEdited && !removed ? "var(--amber-glow)" : undefined,
                            opacity: removed ? 0.45 : 1,
                          }}
                        >
                          <p
                            className="flex-1 min-w-0 text-sm truncate"
                            style={{ color: "var(--text-primary)", textDecoration: removed ? "line-through" : undefined }}
                          >
                            {ing.food?.name ?? "?"}
                          </p>
                          {!removed && (
                            <div className="flex items-center gap-1 flex-shrink-0">
                              <input
                                type="number"
                                inputMode="decimal"
                                min="0"
                                value={displayVal}
                                onChange={(e) =>
                                  setIngredientOverrides((prev) => ({ ...prev, [ing.id]: e.target.value }))
                                }
                                className="w-20 text-base text-right px-2 py-1.5 rounded-lg"
                                style={{
                                  background: "#FFFFFF",
                                  border: `1px solid ${isEdited ? "var(--border-warm-strong)" : "var(--border-subtle)"}`,
                                  color: isEdited ? "var(--amber)" : "var(--text-primary)",
                                  outline: "none",
                                }}
                              />
                              <span className="text-xs" style={{ color: "var(--text-muted)" }}>g</span>
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleRemoved(ing.id)}
                            aria-label={removed ? "Recuperar ingrediente" : "Quitar ingrediente"}
                            className="w-10 h-10 flex-shrink-0 flex items-center justify-center rounded-lg"
                            style={{ color: removed ? "var(--amber)" : "var(--coral)" }}
                          >
                            {removed ? "↺" : "✕"}
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {previewMacros && (
                    <p className="text-xs px-2 py-1 rounded-lg" style={{ color: "var(--text-secondary)", background: "var(--bg-card)" }}>
                      Total ajustado: {Math.round(previewMacros.kcal)} kcal · {previewMacros.protein}g P · {previewMacros.fat}g G · {previewMacros.carbs}g C
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* Custom macro entry */}
      {type === "custom" && (
        <div className="space-y-2">
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            Para cuando no sabes el alimento exacto pero puedes aproximar los macros.
          </p>
          <input
            type="text"
            placeholder='Descripción (ej: "Cena restaurante")'
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            className="input-dark w-full"
          />
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs mb-1 block" style={{ color: "var(--text-muted)" }}>Calorías *</label>
              <input type="number" placeholder="kcal" min="0" value={customKcal} onChange={(e) => setCustomKcal(e.target.value)} className="input-dark w-full" />
            </div>
            <div>
              <label className="text-xs mb-1 block" style={{ color: "var(--text-muted)" }}>Proteínas</label>
              <input type="number" placeholder="g" min="0" value={customProtein} onChange={(e) => setCustomProtein(e.target.value)} className="input-dark w-full" />
            </div>
            <div>
              <label className="text-xs mb-1 block" style={{ color: "var(--text-muted)" }}>Grasas</label>
              <input type="number" placeholder="g" min="0" value={customFat} onChange={(e) => setCustomFat(e.target.value)} className="input-dark w-full" />
            </div>
            <div>
              <label className="text-xs mb-1 block" style={{ color: "var(--text-muted)" }}>Carbohidratos</label>
              <input type="number" placeholder="g" min="0" value={customCarbs} onChange={(e) => setCustomCarbs(e.target.value)} className="input-dark w-full" />
            </div>
            <div>
              <label className="text-xs mb-1 block" style={{ color: "var(--text-muted)" }}>Fibra</label>
              <input type="number" placeholder="g" min="0" value={customFiber} onChange={(e) => setCustomFiber(e.target.value)} className="input-dark w-full" />
            </div>
          </div>
        </div>
      )}

      {/* Quantity + unit (food/recipe only) */}
      {type !== "custom" && (
        <div className="flex gap-2">
          <input
            type="number"
            placeholder={type === "food" ? "Cantidad" : "Multiplicador"}
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className="input-dark flex-1"
            min={0}
          />
          {type === "food" && (selectedFood?.food_units?.length ?? 0) > 0 && (
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="input-dark"
              style={{ width: "auto" }}
            >
              <option value="grams">gramos</option>
              {selectedFood?.food_units.map((u) => (
                <option key={u.id} value={u.name}>{u.name} ({u.grams}g)</option>
              ))}
            </select>
          )}
        </div>
      )}

      {/* Meal type */}
      <select
        value={mealType}
        onChange={(e) => setMealType(e.target.value as MealCategory)}
        className="input-dark w-full"
      >
        {MEAL_CATEGORIES.map((c) => (
          <option key={c.value} value={c.value}>{c.label}</option>
        ))}
      </select>

      <button
        onClick={handleSubmit}
        disabled={!canSubmit || saving}
        className="btn-sage w-full"
      >
        {saving ? "Guardando..." : "Registrar"}
      </button>
    </div>
  );
}
