"use client";

import { useState, useTransition } from "react";
import { bulkDeleteFoods } from "@/actions/foods";

interface Food {
  id: string;
  name: string;
  brand: string;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
}

function norm(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
}

function groupDuplicates(foods: Food[]): Map<string, Food[]> {
  const groups = new Map<string, Food[]>();
  for (const f of foods) {
    const key = norm(f.name);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(f);
  }
  // Keep only groups with 2+ items
  for (const [k, v] of groups) {
    if (v.length < 2) groups.delete(k);
  }
  return groups;
}

export default function AdminDuplicates({ foods }: { foods: Food[] }) {
  const groups = groupDuplicates(foods);
  const [toDelete, setToDelete] = useState<Set<string>>(new Set());
  const [isPending, startTransition] = useTransition();
  const [done, setDone] = useState(false);

  if (groups.size === 0) {
    return <p className="text-sm" style={{ color: "var(--text-muted)" }}>No se encontraron duplicados exactos.</p>;
  }

  function toggleAll(group: Food[]) {
    // Keep the first (most complete by kcal), select the rest for deletion
    const toToggle = group.slice(1).map((f) => f.id);
    setToDelete((prev) => {
      const next = new Set(prev);
      const allSelected = toToggle.every((id) => next.has(id));
      if (allSelected) {
        toToggle.forEach((id) => next.delete(id));
      } else {
        toToggle.forEach((id) => next.add(id));
      }
      return next;
    });
  }

  function toggle(id: string) {
    setToDelete((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function selectAllDuplicates() {
    const ids = new Set<string>();
    for (const group of groups.values()) {
      group.slice(1).forEach((f) => ids.add(f.id));
    }
    setToDelete(ids);
  }

  function handleDelete() {
    if (!toDelete.size) return;
    startTransition(async () => {
      await bulkDeleteFoods([...toDelete]);
      setDone(true);
    });
  }

  if (done) {
    return (
      <p className="text-sm font-medium" style={{ color: "var(--amber)" }}>
        ✓ {toDelete.size} alimentos eliminados. Recarga la página para ver los cambios.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-sm" style={{ color: "var(--text-secondary)" }}>
          {groups.size} grupos · {[...groups.values()].reduce((s, g) => s + g.length - 1, 0)} duplicados
        </span>
        <button
          onClick={selectAllDuplicates}
          className="text-xs px-3 py-1 rounded-full"
          style={{ background: "var(--amber-glow)", color: "var(--amber)", border: "1px solid var(--border-warm)" }}
        >
          Seleccionar todos los duplicados
        </button>
        {toDelete.size > 0 && (
          <button
            onClick={handleDelete}
            disabled={isPending}
            className="btn-danger text-xs px-4 py-1.5"
          >
            {isPending ? "Borrando..." : `Borrar ${toDelete.size} seleccionados`}
          </button>
        )}
      </div>

      <div className="space-y-2">
        {[...groups.entries()].sort(([, a], [, b]) => b.length - a.length).map(([key, group]) => (
          <div
            key={key}
            className="glass-card-static p-3 space-y-2"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>
                {group[0].name}
                <span className="ml-2 text-xs font-normal px-1.5 py-0.5 rounded-full" style={{ background: "var(--coral-soft)", color: "var(--coral)" }}>
                  ×{group.length}
                </span>
              </p>
              <button
                onClick={() => toggleAll(group)}
                className="text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                Marcar duplicados
              </button>
            </div>
            <div className="space-y-1">
              {group.map((f, i) => (
                <label key={f.id} className="flex items-center gap-3 cursor-pointer py-1">
                  <input
                    type="checkbox"
                    checked={toDelete.has(f.id)}
                    onChange={() => toggle(f.id)}
                    disabled={i === 0}
                    className="accent-emerald-600"
                  />
                  <span className="text-xs flex-1 truncate" style={{ color: i === 0 ? "var(--text-primary)" : "var(--text-secondary)" }}>
                    {i === 0 && <span className="text-xs mr-1" style={{ color: "var(--amber)" }}>✓ conservar</span>}
                    {f.brand && `${f.brand} · `}{f.kcal} kcal · {f.protein}g prot · {f.carbs}g carbs · {f.fat}g grasa
                  </span>
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
