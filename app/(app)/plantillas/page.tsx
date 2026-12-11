import { createClient } from "@/lib/supabase/server";
import { LOG_FOOD_COLUMNS, LogFoodOption, MealCategory } from "@/lib/types";
import { getEffectiveDateStr } from "@/lib/dates";
import { fetchAllRows } from "@/lib/fetch-all-foods";
import { getTemplates } from "@/actions/templates";
import { getFavorites } from "@/actions/favorites";
import TemplatesManager, { DraftItem } from "@/components/TemplatesManager";

export default async function PlantillasPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { data: profile } = await supabase
    .from("profiles")
    .select("day_start_hour")
    .eq("id", user!.id)
    .single();
  const today = getEffectiveDateStr(profile?.day_start_hour ?? 5);

  const [templates, foods, recipesRes, favs, todayLogsRes] = await Promise.all([
    getTemplates(),
    fetchAllRows(supabase, "foods", LOG_FOOD_COLUMNS),
    supabase.from("recipes").select("id, name, categories").order("name"),
    getFavorites(),
    supabase
      .from("daily_logs")
      .select("food_id, recipe_id, quantity_grams, multiplier, meal_type, food:foods(name), recipe:recipes(name)")
      .eq("user_id", user!.id)
      .eq("date", today)
      .order("logged_at"),
  ]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const todayItems: Omit<DraftItem, "key">[] = (todayLogsRes.data ?? []).flatMap((l: any) => {
    if (l.food_id && l.food) {
      return [{ food_id: l.food_id, recipe_id: null, name: l.food.name, quantity: String(l.quantity_grams ?? 100), meal_type: l.meal_type as MealCategory }];
    }
    if (l.recipe_id && l.recipe) {
      return [{ food_id: null, recipe_id: l.recipe_id, name: l.recipe.name, quantity: String(l.multiplier ?? 1), meal_type: l.meal_type as MealCategory }];
    }
    return [];
  });

  return (
    <div className="space-y-4">
      <h1 className="heading-display text-2xl">Plantillas</h1>
      <TemplatesManager
        templates={templates}
        foods={foods as LogFoodOption[]}
        recipes={recipesRes.data ?? []}
        favoriteFoodIds={favs.foodIds}
        favoriteRecipeIds={favs.recipeIds}
        todayItems={todayItems}
      />
    </div>
  );
}
