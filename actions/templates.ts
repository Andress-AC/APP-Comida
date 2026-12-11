"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { getEffectiveDateStr } from "@/lib/dates";
import { DayTemplate } from "@/lib/types";

async function getUserAndDate() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile } = await supabase
    .from("profiles")
    .select("day_start_hour")
    .eq("id", user!.id)
    .single();
  const today = getEffectiveDateStr(profile?.day_start_hour ?? 5);
  return { supabase, user: user!, today };
}

export async function getTemplates(): Promise<DayTemplate[]> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { data } = await supabase
    .from("day_templates")
    .select("*, day_template_items(*, food:foods(name, brand), recipe:recipes(name))")
    .eq("user_id", user!.id)
    .order("created_at", { ascending: false });

  return (data ?? []) as DayTemplate[];
}

export async function applyTemplateItems(templateId: string, selectedItemIds: string[], targetDate?: string) {
  const { supabase, user, today } = await getUserAndDate();
  const date = targetDate ?? today;

  const { data: items, error } = await supabase
    .from("day_template_items")
    .select("*")
    .eq("template_id", templateId)
    .in("id", selectedItemIds);

  if (error) return { error: error.message };
  if (!items || items.length === 0) return { error: "No hay elementos seleccionados" };

  const newLogs = items.map((item) => ({
    user_id: user.id,
    date,
    food_id: item.food_id,
    recipe_id: item.recipe_id,
    quantity_grams: item.quantity_grams,
    multiplier: item.multiplier ?? 1,
    meal_type: item.meal_type,
  }));

  const { error: insertError } = await supabase.from("daily_logs").insert(newLogs);
  if (insertError) return { error: insertError.message };

  revalidatePath("/hoy");
  revalidatePath("/historial", "layout");
  return { success: true, count: newLogs.length };
}

export interface TemplateItemInput {
  food_id: string | null;
  recipe_id: string | null;
  quantity_grams: number | null;
  multiplier: number;
  meal_type: string;
}

// Edits are saved as "insert new + delete old" so they only rely on insert/delete permissions
export async function saveTemplate(input: { id?: string; name: string; items: TemplateItemInput[] }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "No autenticado" };

  const name = input.name.trim();
  if (!name) return { error: "Ponle un nombre a la plantilla" };
  const items = input.items.filter((i) => i.food_id || i.recipe_id);
  if (items.length === 0) return { error: "Añade al menos un alimento o receta" };

  const { data: template, error: tplError } = await supabase
    .from("day_templates")
    .insert({ user_id: user.id, name })
    .select()
    .single();
  if (tplError) return { error: tplError.message };

  const { error: itemsError } = await supabase.from("day_template_items").insert(
    items.map((i) => ({
      template_id: template.id,
      food_id: i.food_id,
      recipe_id: i.recipe_id,
      quantity_grams: i.food_id ? i.quantity_grams : null,
      multiplier: i.recipe_id ? i.multiplier || 1 : 1,
      meal_type: i.meal_type,
    }))
  );
  if (itemsError) {
    await supabase.from("day_templates").delete().eq("id", template.id);
    return { error: itemsError.message };
  }

  if (input.id) {
    await supabase.from("day_templates").delete().eq("id", input.id).eq("user_id", user.id);
  }

  revalidatePath("/hoy");
  revalidatePath("/plantillas");
  return { success: true };
}

export async function deleteTemplate(templateId: string) {
  const supabase = await createClient();

  const { error } = await supabase
    .from("day_templates")
    .delete()
    .eq("id", templateId);

  if (error) return { error: error.message };

  revalidatePath("/hoy");
  revalidatePath("/plantillas");
  return { success: true };
}
