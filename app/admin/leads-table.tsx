"use client";

import { useMemo, useState } from "react";

export type LeadRow = {
  id: string;
  first_name: string;
  email: string | null;
  phone: string;
  interest: string | null;
  source: string;
  notes?: string | null;
  created_at: string;
};

const SOURCE_LABEL: Record<string, string> = {
  popup_evento: "Ventana del evento",
  inline_evento: "Página del evento",
  home_clase: "Clase de regalo",
  home_transformarte: "Quiere Transformarte",
  home_adn: "Quiere agendar ADN",
  aplicacion_platino: "Aplicó a Platino",
  reserva: "Reserva",
  sumate_evento: "Quiere ser parte (sponsor/ponente)",
};

const INTEREST_LABEL: Record<string, string> = {
  general: "General",
  vip: "VIP",
  platino: "Platino",
  transformarte: "Transformarte",
  adn: "Método ADN",
  ponencia: "Ponencia",
  mesa_redonda: "Mesa redonda",
  sponsor: "Sponsor / marca",
  stand: "Stand",
  otra: "Otra forma de sumarse",
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function waLink(phone: string, name: string): string {
  let digits = phone.replace(/\D/g, "");
  if (digits.length === 10) digits = `549${digits}`;
  const text = `Hola ${name}! Soy Valen, de Estoy Para Más ✨`;
  return `https://api.whatsapp.com/send?phone=${digits}&text=${encodeURIComponent(text)}`;
}

function toCsv(rows: LeadRow[]): string {
  const esc = (v: string | null) => `"${(v ?? "").replace(/"/g, '""')}"`;
  const header = ["Nombre", "WhatsApp", "Email", "Interés", "Origen", "Notas", "Fecha"].join(",");
  const lines = rows.map((r) =>
    [
      esc(r.first_name),
      esc(r.phone),
      esc(r.email),
      esc(r.interest ? INTEREST_LABEL[r.interest] ?? r.interest : ""),
      esc(SOURCE_LABEL[r.source] ?? r.source),
      esc(r.notes ?? ""),
      esc(formatDate(r.created_at)),
    ].join(","),
  );
  return [header, ...lines].join("\n");
}

export function LeadsTable({
  rows: initialRows,
  suspicious = {},
}: {
  rows: LeadRow[];
  /** id → motivo, para los contactos que parecen bots. */
  suspicious?: Record<string, string>;
}) {
  const [rows, setRows] = useState(initialRows);
  const [showBots, setShowBots] = useState(false);
  const botRows = useMemo(() => rows.filter((r) => suspicious[r.id]), [rows, suspicious]);
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("all");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (Boolean(suspicious[r.id]) !== showBots) return false;
      if (source !== "all" && r.source !== source) return false;
      if (!q) return true;
      return `${r.first_name} ${r.email ?? ""} ${r.phone}`.toLowerCase().includes(q);
    });
  }, [rows, search, source, showBots, suspicious]);

  async function removeLead(r: LeadRow) {
    if (!confirm(`¿Eliminar el contacto de ${r.first_name}? No se puede deshacer.`)) return;
    const res = await fetch("/api/admin/leads", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: r.id }),
    }).catch(() => null);
    if (!res || !res.ok) {
      alert("No se pudo eliminar. Probá de nuevo.");
      return;
    }
    setRows((prev) => prev.filter((x) => x.id !== r.id));
  }

  async function removeBots() {
    const ids = botRows.map((r) => r.id);
    if (ids.length === 0) return;
    if (!confirm(`¿Eliminar los ${ids.length} contactos sospechosos? No se puede deshacer.`)) return;
    const res = await fetch("/api/admin/leads", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    }).catch(() => null);
    if (!res || !res.ok) {
      alert("No se pudieron eliminar. Probá de nuevo.");
      return;
    }
    const gone = new Set(ids);
    setRows((prev) => prev.filter((x) => !gone.has(x.id)));
    setShowBots(false);
  }

  function download() {
    const blob = new Blob(["﻿" + toCsv(filtered)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "contactos-estoy-para-mas.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      {botRows.length > 0 && (
        <div className="admin-toolbar" style={{ alignItems: "center" }}>
          <span style={{ fontSize: ".9rem" }}>
            {showBots
              ? `Estás viendo ${botRows.length} contactos sospechosos (bots). No reciben mails automáticos.`
              : `Ocultamos ${botRows.length} contactos sospechosos (bots). No cuentan en los números ni reciben mails.`}
          </span>
          <button type="button" className="admin-action" onClick={() => setShowBots((v) => !v)}>
            {showBots ? "Volver a los contactos reales" : "Ver sospechosos"}
          </button>
          {showBots && (
            <button type="button" className="admin-del" onClick={removeBots}>
              Eliminar los {botRows.length} sospechosos
            </button>
          )}
        </div>
      )}
      <div className="admin-toolbar">
        <input
          type="search"
          placeholder="Buscar por nombre, email o WhatsApp..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Buscar contactos"
        />
        <select value={source} onChange={(e) => setSource(e.target.value)} aria-label="Filtrar por origen">
          <option value="all">Todos los orígenes</option>
          <option value="popup_evento">Ventana del evento</option>
          <option value="inline_evento">Página del evento</option>
          <option value="home_clase">Clase de regalo</option>
          <option value="home_transformarte">Quiere Transformarte</option>
          <option value="home_adn">Quiere agendar ADN</option>
          <option value="aplicacion_platino">Aplicó a Platino</option>
          <option value="reserva">Reserva</option>
          <option value="sumate_evento">Quiere ser parte (sponsor/ponente)</option>
        </select>
        <button type="button" className="admin-action" onClick={download} disabled={filtered.length === 0}>
          Descargar Excel
        </button>
      </div>

      <div className="admin-table-wrap">
        {filtered.length === 0 ? (
          <div className="admin-empty">
            {rows.length === 0 ? "Todavía no hay contactos." : "Nada coincide con ese filtro."}
          </div>
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Nombre</th>
                <th>WhatsApp</th>
                <th>Email</th>
                <th>Interés</th>
                <th>Origen</th>
                <th>Notas</th>
                <th>Fecha</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id}>
                  <td>
                    {r.first_name}
                    {suspicious[r.id] && (
                      <div style={{ fontSize: ".75rem", opacity: 0.7 }}>Sospechoso: {suspicious[r.id]}</div>
                    )}
                  </td>
                  <td>
                    <a href={waLink(r.phone, r.first_name.split(" ")[0])} target="_blank" rel="noopener noreferrer">
                      {r.phone}
                    </a>
                  </td>
                  <td>{r.email ?? "—"}</td>
                  <td>{r.interest ? INTEREST_LABEL[r.interest] ?? r.interest : "—"}</td>
                  <td>{SOURCE_LABEL[r.source] ?? r.source}</td>
                  <td style={{ whiteSpace: "pre-line", maxWidth: 320, fontSize: ".82rem" }}>{r.notes ?? "—"}</td>
                  <td>{formatDate(r.created_at)}</td>
                  <td>
                    <button type="button" className="admin-del" onClick={() => removeLead(r)} aria-label="Eliminar contacto">
                      Eliminar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
