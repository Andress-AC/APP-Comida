import { createClient } from "@/lib/supabase/server";
import { DailyLog, MacroTotals, UserGoal } from "@/lib/types";
import { calcLogMacros, addMacros } from "@/lib/macros";
import CaloriesChart from "@/components/CaloriesChart";
import MacrosChart from "@/components/MacrosChart";
import WeightChart from "@/components/WeightChart";
import WeeklySummary from "@/components/WeeklySummary";
import PeriodSelector from "@/components/PeriodSelector";
import { Suspense } from "react";

const ZERO: MacroTotals = { kcal: 0, protein: 0, fat: 0, saturated_fat: 0, carbs: 0, sugar: 0, fiber: 0, salt: 0 };

function toLabel(date: string) {
  return date.slice(5).replace("-", "/");
}

const VALID_DAYS = [7, 30, 90];

export default async function EstadisticasPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const sp = await searchParams;
  const days = VALID_DAYS.includes(Number(sp?.days)) ? Number(sp.days) : 30;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const fromDate = new Date();
  fromDate.setDate(fromDate.getDate() - (days - 1));
  const fromDateStr = fromDate.toISOString().split("T")[0];

  const [logsResult, weightsResult, goalsResult] = await Promise.all([
    supabase
      .from("daily_logs")
      .select("*, food:foods(*), recipe:recipes(*, recipe_ingredients(*, food:foods(*)))")
      .eq("user_id", user!.id)
      .gte("date", fromDateStr)
      .order("date"),
    supabase
      .from("weight_logs")
      .select("date, weight_kg")
      .eq("user_id", user!.id)
      .gte("date", fromDateStr)
      .order("date"),
    supabase
      .from("user_goals")
      .select("*")
      .eq("user_id", user!.id),
  ]);

  const dayMap = new Map<string, MacroTotals>();
  for (let i = 0; i < days; i++) {
    const d = new Date(fromDate);
    d.setDate(d.getDate() + i);
    dayMap.set(d.toISOString().split("T")[0], { ...ZERO });
  }
  for (const log of (logsResult.data ?? []) as DailyLog[]) {
    const existing = dayMap.get(log.date) ?? { ...ZERO };
    dayMap.set(log.date, addMacros(existing, calcLogMacros(log)));
  }
  const chartData = Array.from(dayMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, t]) => ({ date, label: toLabel(date), kcal: t.kcal, protein: t.protein, carbs: t.carbs, fat: t.fat }));

  const weightData = (weightsResult.data ?? []).map((w: any) => ({
    date: w.date,
    label: toLabel(w.date),
    weight_kg: Number(w.weight_kg),
  }));

  const goals = (goalsResult.data ?? []) as UserGoal[];
  const kcalGoal = goals.find((g) => g.macro === "kcal");
  const kcalTarget = kcalGoal?.value_min ?? kcalGoal?.value_max ?? null;

  const daysWithData = chartData.filter((d) => d.kcal > 0);
  const avgKcal    = daysWithData.length ? Math.round(daysWithData.reduce((s, d) => s + d.kcal,    0) / daysWithData.length) : 0;
  const avgProtein = daysWithData.length ? Math.round(daysWithData.reduce((s, d) => s + d.protein, 0) / daysWithData.length) : 0;
  const avgCarbs   = daysWithData.length ? Math.round(daysWithData.reduce((s, d) => s + d.carbs,   0) / daysWithData.length) : 0;
  const avgFat     = daysWithData.length ? Math.round(daysWithData.reduce((s, d) => s + d.fat,     0) / daysWithData.length) : 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="heading-display text-2xl">Estadísticas</h1>
        <Suspense>
          <PeriodSelector current={days} />
        </Suspense>
      </div>

      {/* Semana actual */}
      <div className="glass-card-static p-4 space-y-3">
        <p className="text-sm font-semibold" style={{ color: "var(--text-secondary)" }}>
          Semana actual
        </p>
        <WeeklySummary data={chartData} kcalTarget={kcalTarget} />
      </div>

      {/* Promedio del período */}
      {daysWithData.length > 0 && (
        <div className="glass-card-static p-4">
          <p className="text-xs uppercase tracking-wider mb-3" style={{ color: "var(--text-muted)" }}>
            Promedio · {days}d ({daysWithData.length} días con datos)
          </p>
          <div className="grid grid-cols-4 gap-2 text-center">
            <div>
              <p className="text-lg font-bold" style={{ color: "var(--amber)" }}>{avgKcal}</p>
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>kcal</p>
            </div>
            <div>
              <p className="text-lg font-bold" style={{ color: "var(--sage)" }}>{avgProtein}g</p>
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>proteína</p>
            </div>
            <div>
              <p className="text-lg font-bold" style={{ color: "var(--amber)" }}>{avgCarbs}g</p>
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>carbos</p>
            </div>
            <div>
              <p className="text-lg font-bold" style={{ color: "var(--coral)" }}>{avgFat}g</p>
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>grasas</p>
            </div>
          </div>
        </div>
      )}

      {/* Calorías diarias */}
      <div className="glass-card-static p-4 space-y-2">
        <p className="text-sm font-semibold" style={{ color: "var(--text-secondary)" }}>
          Calorías diarias
          {kcalTarget && (
            <span className="text-xs font-normal ml-2" style={{ color: "var(--text-muted)" }}>objetivo {kcalTarget} kcal</span>
          )}
        </p>
        <CaloriesChart data={chartData} kcalTarget={kcalTarget} />
      </div>

      {/* Macros */}
      <div className="glass-card-static p-4 space-y-2">
        <p className="text-sm font-semibold" style={{ color: "var(--text-secondary)" }}>Macros (g)</p>
        <MacrosChart data={chartData} />
      </div>

      {/* Peso corporal */}
      <div className="glass-card-static p-4 space-y-3">
        <p className="text-sm font-semibold" style={{ color: "var(--text-secondary)" }}>Peso corporal</p>
        <WeightChart data={weightData} />
      </div>
    </div>
  );
}
