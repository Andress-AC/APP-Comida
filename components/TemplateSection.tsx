"use client";

import { useState } from "react";
import { DayTemplate, DayTemplateItem, MEAL_CATEGORY_LABELS, MealCategory } from "@/lib/types";
import { saveAsTemplate, applyTemplateItems, deleteTemplate } from "@/actions/templates";

interface Props {
  templates: DayTemplate[];
  hasLogsToday: boolean;
  date?: string;
}

function itemLabel(item: DayTemplateItem): string {
  if (item.food) {
    const name = item.food.name;
    const qty = item.quantity_grams ? `${item.quantity_grams}g` : "";
    return qty ? `${name} · ${qty}` : name;
  }
  if (item.recipe) {
    const name = item.recipe.name;
    const mult = item.multiplier && item.multiplier !== 1 ? ` ×${item.multiplier}` : "";
    return `${name}${mult}`;
  }
  return "Elemento desconocido";
}

export default function TemplateSection({ templates: initialTemplates, hasLogsToday, date }: Props) {
  const [templates, setTemplates] = useState(initialTemplates);
  const [saving, setSaving] = useState(false);
  const [newName, setNewName] = useState("");
  const [showInput, setShowInput] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  // Per-template selection state: templateId → Set of selected item ids (null = not open)
  const [selectionState, setSelectionState] = useState<Record<string, Set<string> | null>>({});

  function flash(text: string, ok: boolean) {
    setMessage({ text, ok });
    setTimeout(() => setMessage(null), 2500);
  }

  async function handleSave() {
    const name = newName.trim();
    if (!name) return;
    setSaving(true);
    const result = await saveAsTemplate(name, date);
    setSaving(false);
    if (result.error) {
      flash(result.error, false);
    } else {
      setNewName("");
      setShowInput(false);
      flash("Plantilla guardada", true);
    }
  }

  function openSelection(tpl: DayTemplate) {
    const items = tpl.day_template_items ?? [];
    const allIds = new Set(items.map((i) => i.id));
    setSelectionState((prev) => ({ ...prev, [tpl.id]: allIds }));
  }

  function closeSelection(templateId: string) {
    setSelectionState((prev) => ({ ...prev, [templateId]: null }));
  }

  function toggleItem(templateId: string, itemId: string) {
    setSelectionState((prev) => {
      const current = prev[templateId];
      if (!current) return prev;
      const next = new Set(current);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return { ...prev, [templateId]: next };
    });
  }

  async function handleApply(tpl: DayTemplate) {
    const selection = selectionState[tpl.id];
    if (!selection) {
      openSelection(tpl);
      return;
    }
    if (selection.size === 0) {
      flash("Selecciona al menos un elemento", false);
      return;
    }
    setApplyingId(tpl.id);
    const result = await applyTemplateItems(tpl.id, [...selection], date);
    setApplyingId(null);
    if (result.error) {
      flash(result.error, false);
    } else {
      closeSelection(tpl.id);
      flash(`${result.count} registro${result.count !== 1 ? "s" : ""} añadido${result.count !== 1 ? "s" : ""}`, true);
    }
  }

  async function handleDelete(templateId: string) {
    setDeletingId(templateId);
    const result = await deleteTemplate(templateId);
    setDeletingId(null);
    if (result.error) {
      flash(result.error, false);
    } else {
      setTemplates((prev) => prev.filter((t) => t.id !== templateId));
      closeSelection(templateId);
    }
  }

  return (
    <div className="glass-card-static p-5 space-y-3 animate-in animate-in-delay-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold" style={{ color: "var(--text-secondary)" }}>
          Plantillas
        </h3>
        {hasLogsToday && !showInput && (
          <button
            onClick={() => setShowInput(true)}
            className="text-xs px-2.5 py-1 rounded-lg font-medium transition-all duration-200"
            style={{
              background: "var(--amber-glow)",
              color: "var(--amber)",
              border: "1px solid var(--border-warm)",
            }}
          >
            Guardar día actual
          </button>
        )}
      </div>

      {showInput && (
        <div className="flex gap-2">
          <input
            autoFocus
            type="text"
            placeholder="Nombre de la plantilla..."
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") handleSave(); if (e.key === "Escape") setShowInput(false); }}
            className="input-dark flex-1 text-sm"
          />
          <button
            onClick={handleSave}
            disabled={!newName.trim() || saving}
            className="text-xs px-3 py-1.5 rounded-lg font-medium transition-all duration-200"
            style={{
              background: "var(--amber-glow)",
              color: "var(--amber)",
              border: "1px solid var(--border-warm)",
              opacity: !newName.trim() || saving ? 0.5 : 1,
            }}
          >
            {saving ? "..." : "Guardar"}
          </button>
          <button
            onClick={() => { setShowInput(false); setNewName(""); }}
            className="text-xs px-2 py-1.5 rounded-lg font-medium text-white/40 hover:text-white/60 transition-colors"
          >
            ✕
          </button>
        </div>
      )}

      {message && (
        <p className={`text-xs font-medium ${message.ok ? "text-emerald-400" : "text-red-400"}`}>
          {message.text}
        </p>
      )}

      {templates.length === 0 && !showInput && (
        <p className="text-sm text-white/30">
          {hasLogsToday
            ? "Guarda el día actual como plantilla para reutilizarlo."
            : "Sin plantillas aún. Registra algo hoy y guárdalo."}
        </p>
      )}

      {templates.length > 0 && (
        <ul className="space-y-2">
          {templates.map((tpl) => {
            const selection = selectionState[tpl.id];
            const isOpen = selection !== undefined && selection !== null;
            const items = tpl.day_template_items ?? [];

            return (
              <li
                key={tpl.id}
                className="rounded-xl overflow-hidden"
                style={{ background: "var(--bg-card)", border: "1px solid var(--border-subtle)" }}
              >
                {/* Template header row */}
                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <div>
                    <p className="text-sm font-medium text-white/80">{tpl.name}</p>
                    <p className="text-xs text-white/30">
                      {items.length} elemento{items.length !== 1 ? "s" : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleApply(tpl)}
                      disabled={applyingId === tpl.id}
                      className="text-xs px-2.5 py-1 rounded-lg font-medium transition-all duration-200"
                      style={{
                        background: isOpen ? "var(--amber-glow)" : "rgba(52,211,153,0.1)",
                        color: isOpen ? "var(--amber)" : "#34d399",
                        border: `1px solid ${isOpen ? "var(--border-warm)" : "rgba(52,211,153,0.25)"}`,
                        opacity: applyingId === tpl.id ? 0.5 : 1,
                      }}
                    >
                      {applyingId === tpl.id
                        ? "..."
                        : isOpen
                        ? `Importar ${selection?.size ?? 0}`
                        : "Aplicar"}
                    </button>
                    {isOpen && (
                      <button
                        onClick={() => closeSelection(tpl.id)}
                        className="text-xs px-2 py-1 rounded-lg font-medium text-white/30 hover:text-white/60 transition-colors"
                      >
                        ✕
                      </button>
                    )}
                    {!isOpen && (
                      <button
                        onClick={() => handleDelete(tpl.id)}
                        disabled={deletingId === tpl.id}
                        className="text-xs px-2 py-1 rounded-lg font-medium transition-all duration-200 text-white/30 hover:text-red-400"
                        style={{ opacity: deletingId === tpl.id ? 0.5 : 1 }}
                      >
                        {deletingId === tpl.id ? "..." : "✕"}
                      </button>
                    )}
                  </div>
                </div>

                {/* Expandable item checklist */}
                {isOpen && items.length > 0 && (
                  <div
                    className="border-t"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    {items.map((item) => {
                      const checked = selection?.has(item.id) ?? false;
                      const mealLabel = MEAL_CATEGORY_LABELS[item.meal_type as MealCategory] ?? item.meal_type;
                      return (
                        <label
                          key={item.id}
                          className="flex items-center gap-3 px-3 py-2 cursor-pointer transition-colors hover:bg-white/5"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleItem(tpl.id, item.id)}
                            className="rounded"
                            style={{ accentColor: "var(--amber)" }}
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-xs text-white/70 truncate">{itemLabel(item)}</p>
                            <p className="text-xs" style={{ color: "var(--text-muted)" }}>{mealLabel}</p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
