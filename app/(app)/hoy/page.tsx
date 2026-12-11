import { createClient } from "@/lib/supabase/server";
import { DailyLog, DailyExercise, LogFoodOption, LogRecipeOption, LOG_FOOD_COLUMNS, LOG_RECIPE_COLUMNS } from "@/lib/types";
import { calcDayTotals } from "@/lib/macros";
import { getEffectiveGoals } from "@/lib/goals";
import { getEffectiveDate, getEffectiveDateStr } from "@/lib/dates";
import MacroDashboard from "@/components/MacroDashboard";
import ManualLogForm from "@/components/ManualLogForm";
import LogsByMeal from "@/components/LogsByMeal";
import AiInput from "@/components/AiInput";
import AiRecommendation from "@/components/AiRecommendation";
import DailyNoteEditor from "@/components/DailyNoteEditor";
import ExerciseSection from "@/components/ExerciseSection";
import TemplateSection from "@/components/TemplateSection";
import ShareDayButton from "@/components/ShareDayButton";
import { getFavorites } from "@/actions/favorites";
import { getTemplates } from "@/actions/templates";
import { fetchAllRows } from "@/lib/fetch-all-foods";
import { Suspense } from "react";

// ── Formulario diferido: foods + recipes se cargan en segundo plano ──────────
async function FormSection({ userId, today, hasLogsToday }: { userId: string; today: string; hasLogsToday: boolean }) {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const thirtyDaysAgoStr = thirtyDaysAgo.toISOString().slice(0, 10);

  const supabase = await createClient();
  const [foodsData, recipesResult, favs, templates, recentLogsResult] = await Promise.all([
    fetchAllRows(supabase, "foods", LOG_FOOD_COLUMNS),
    supabase
      .from("recipes")
      .select(LOG_RECIPE_COLUMNS)
      .order("name"),
    getFavorites(),
    getTemplates(),
    supabase
      .from("daily_logs")
      .select("food_id")
      .eq("user_id", userId)
      .not("food_id", "is", null)
      .gte("date", thirtyDaysAgoStr)
      .order("logged_at", { ascending: false })
      .limit(300),
  ]);

  const allFoods = (foodsData ?? []) as LogFoodOption[];
  const foodById = new Map(allFoods.map((f) => [f.id, f]));
  const freqMap = new Map<string, number>();
  for (const row of recentLogsResult.data ?? []) {
    if (row.food_id) freqMap.set(row.food_id, (freqMap.get(row.food_id) ?? 0) + 1);
  }
  const recentFoods = [...freqMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([id]) => foodById.get(id))
    .filter(Boolean) as LogFoodOption[];

  return (
    <>
      <TemplateSection templates={templates} hasLogsToday={hasLogsToday} />
      <ManualLogForm
        foods={allFoods}
        recipes={(recipesResult.data ?? []) as unknown as LogRecipeOption[]}
        favoriteFoodIds={favs.foodIds}
        favoriteRecipeIds={favs.recipeIds}
        recentFoods={recentFoods}
      />
    </>
  );
}

function FormSkeleton() {
  return (
    <div className="glass-card-static p-4 space-y-3 animate-pulse">
      <div className="h-3 w-24 rounded" style={{ background: "var(--border-subtle)" }} />
      <div className="h-10 w-full rounded-lg" style={{ background: "var(--border-subtle)" }} />
      <div className="h-10 w-full rounded-lg" style={{ background: "var(--border-subtle)" }} />
    </div>
  );
}

// ── Página principal: solo queries rápidas ───────────────────────────────────
export default async function HoyPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { data: profile } = await supabase
    .from("profiles")
    .select("day_start_hour")
    .eq("id", user!.id)
    .single();

  const dayStartHour = profile?.day_start_hour ?? 5;
  const today = getEffectiveDateStr(dayStartHour);

  const [logsResult, goalsResult, overridesResult, noteResult, exerciseResult] = await Promise.all([
    supabase
      .from("daily_logs")
      .select("*, food:foods(*, food_units(*)), recipe:recipes(*, recipe_ingredients(*, food:foods(*)))")
      .eq("user_id", user!.id)
      .eq("date", today)
      .order("logged_at"),
    supabase
      .from("user_goals")
      .select("*")
      .eq("user_id", user!.id),
    supabase
      .from("goal_overrides")
      .select("*")
      .eq("user_id", user!.id)
      .eq("date", today),
    supabase
      .from("daily_notes")
      .select("*")
      .eq("user_id", user!.id)
      .eq("date", today)
      .single(),
    supabase
      .from("daily_exercise")
      .select("*")
      .eq("user_id", user!.id)
      .eq("date", today)
      .order("created_at"),
  ]);

  const logs = (logsResult.data ?? []) as DailyLog[];
  const exercises = (exerciseResult.data ?? []) as DailyExercise[];
  const totals = calcDayTotals(logs);
  const effectiveGoals = getEffectiveGoals(
    goalsResult.data ?? [],
    overridesResult.data ?? [],
    getEffectiveDate(dayStartHour)
  );
  const caloriesBurned = exercises.reduce((sum, e) => sum + (e.calories_burned ?? 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="heading-display text-2xl">Hoy</h1>
        {logs.length > 0 && (
          <ShareDayButton
            date={today}
            dateLabel={new Date(today + "T12:00:00").toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })}
            totals={totals}
          />
        )}
      </div>

      <MacroDashboard totals={totals} effectiveGoals={effectiveGoals} caloriesBurned={caloriesBurned} />

      <AiRecommendation logCount={logs.length} />

      <AiInput />

      {/* Formulario de añadir: carga en streaming mientras el resto ya se ve */}
      <Suspense fallback={<FormSkeleton />}>
        <FormSection userId={user!.id} today={today} hasLogsToday={logs.length > 0} />
      </Suspense>

      <div className="space-y-2">
        <h2 className="text-xs font-medium uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
          Registros de hoy ({logs.length})
        </h2>
        <LogsByMeal logs={logs} />
      </div>

      <ExerciseSection
        date={today}
        exercises={exercises}
        currentSteps={exercises.find((e) => e.steps != null)?.steps ?? null}
      />

      <DailyNoteEditor
        date={today}
        initialContent={noteResult.data?.content ?? ""}
      />
    </div>
  );
}
