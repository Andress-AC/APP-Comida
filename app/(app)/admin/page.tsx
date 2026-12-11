import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { fetchAllRows } from "@/lib/fetch-all-foods";
import AdminFoodsClient from "@/components/AdminFoodsClient";
import AdminDuplicates from "@/components/AdminDuplicates";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .single();

  if (!profile?.is_admin) redirect("/hoy");

  const sp = await searchParams;
  const tab = sp?.tab === "duplicados" ? "duplicados" : "incompletos";

  const allFoods = await fetchAllRows(
    supabase,
    "foods",
    "id, name, brand, kcal, protein, fat, saturated_fat, carbs, sugar, fiber, salt"
  );

  const incomplete = allFoods.filter((f: any) => f.kcal === 0);
  const totalFoods = allFoods.length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="heading-display text-2xl">Admin · Alimentos</h1>
        <span
          className="text-xs px-2 py-0.5 rounded-full font-medium"
          style={{ background: "var(--amber-glow)", color: "var(--amber)", border: "1px solid var(--border-warm-strong)" }}
        >
          {totalFoods} totales
        </span>
      </div>

      {/* Tabs */}
      <div className="flex gap-2">
        <a
          href="/admin"
          className="text-sm px-4 py-1.5 rounded-full font-medium transition-all"
          style={tab === "incompletos"
            ? { background: "var(--amber)", color: "#fff" }
            : { background: "var(--bg-elevated)", color: "var(--text-secondary)" }}
        >
          Sin macros ({incomplete.length})
        </a>
        <a
          href="/admin?tab=duplicados"
          className="text-sm px-4 py-1.5 rounded-full font-medium transition-all"
          style={tab === "duplicados"
            ? { background: "var(--amber)", color: "#fff" }
            : { background: "var(--bg-elevated)", color: "var(--text-secondary)" }}
        >
          Duplicados
        </a>
      </div>

      {tab === "incompletos" && (
        <>
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            Alimentos con kcal = 0 (sin macros rellenos).
          </p>
          <AdminFoodsClient foods={incomplete} />
        </>
      )}

      {tab === "duplicados" && (
        <>
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            Grupos con el mismo nombre exacto. El primero se conserva, los demás se pueden borrar.
          </p>
          <AdminDuplicates foods={allFoods} />
        </>
      )}
    </div>
  );
}
