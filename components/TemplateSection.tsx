"use client";

import { useState } from "react";
import Link from "next/link";
import { DayTemplate, DayTemplateItem, MEAL_CATEGORY_LABELS, MealCategory } from "@/lib/types";
import { applyTemplateItems } from "@/actions/templates";

interface Props {
  templates: DayTemplate[];
  date?: string;
}

function itemLabel(item: DayTemplateItem): string {
  if (item.food) {
    return item.quantity_grams ? `${item.food.name} · ${item.quantity_grams}g` : item.food.name;
  }
  if (item.recipe) {
    const mult = item.multiplier && item.multiplier !== 1 ? ` ×${item.multiplier}` : "";
    return `${item.recipe.name}${mult}`;
  }
  return "Elemento desconocido";
}

export default function TemplateSection({ templates, date }: Props) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [applying, setApplying] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  function flash(text: string, ok: boolean) {
    setMessage({ text, ok });
    setTimeout(() => setMessage(null), 2500);
  }

  function open(tpl: DayTemplate) {
    setOpenId(tpl.id);
    setSelection(new Set((tpl.day_template_items ?? []).map((i) => i.id)));
  }

  function toggle(id: string) {
    setSelection((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleImport(tplId: string) {
    if (selection.size === 0) return;
    setApplying(true);
    const result = await applyTemplateItems(tplId, [...selection], date);
    setApplying(false);
    if (result.error) {
      flash(result.error, false);
    } else {
      setOpenId(null);
      flash(`${result.count} registro${result.count !== 1 ? "s" : ""} añadido${result.count !== 1 ? "s" : ""}`, true);
    }
  }

  return (
    <div className="glass-card-static p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold" style={{ color: "var(--text-secondary)" }}>Plantillas</h3>
        <Link href="/plantillas" className="text-xs font-medium px-2 py-1" style={{ color: "var(--amber)" }}>
          Gestionar →
        </Link>
      </div>

      {message && (
        <p className="text-xs font-medium" style={{ color: message.ok ? "var(--amber)" : "var(--coral)" }}>
          {message.text}
        </p>
      )}

      {templates.length === 0 && (
        <Link href="/plantillas" className="block text-sm" style={{ color: "var(--text-muted)" }}>
          Sin plantillas aún. <span style={{ color: "var(--amber)" }}>Crear una</span>
        </Link>
      )}

      {templates.map((tpl) => {
        const items = tpl.day_template_items ?? [];
        const isOpen = openId === tpl.id;
        return (
          <div
            key={tpl.id}
            className="rounded-xl overflow-hidden"
            style={{ background: "var(--bg-card)", border: "1px solid var(--border-subtle)" }}
          >
            <div className="flex items-center justify-between gap-2 px-3 py-2">
              <div className="min-w-0">
                <p className="text-sm font-medium truncate" style={{ color: "var(--text-primary)" }}>{tpl.name}</p>
                <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                  {items.length} elemento{items.length !== 1 ? "s" : ""}
                </p>
              </div>
              {isOpen ? (
                <div className="flex gap-1.5 flex-shrink-0">
                  <button
                    onClick={() => handleImport(tpl.id)}
                    disabled={applying || selection.size === 0}
                    className="btn-primary text-xs px-3 py-2"
                  >
                    {applying ? "..." : `Importar ${selection.size}`}
                  </button>
                  <button onClick={() => setOpenId(null)} className="btn-ghost text-xs px-3 py-2">✕</button>
                </div>
              ) : (
                <button onClick={() => open(tpl)} className="btn-sage text-xs px-3 py-2 flex-shrink-0">
                  Importar
                </button>
              )}
            </div>

            {isOpen && items.length > 0 && (
              <div className="border-t" style={{ borderColor: "var(--border-subtle)" }}>
                {items.map((item) => (
                  <label key={item.id} className="flex items-center gap-3 px-3 py-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selection.has(item.id)}
                      onChange={() => toggle(item.id)}
                      className="w-5 h-5 flex-shrink-0"
                      style={{ accentColor: "var(--amber)" }}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm truncate" style={{ color: "var(--text-primary)" }}>{itemLabel(item)}</p>
                      <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                        {MEAL_CATEGORY_LABELS[item.meal_type as MealCategory] ?? item.meal_type}
                      </p>
                    </div>
                  </label>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
