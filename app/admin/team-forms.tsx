"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Opt = { code: string; name: string };

const field: React.CSSProperties = {
  padding: "10px 12px",
  border: "1px solid var(--linea)",
  background: "#fff",
  fontFamily: "var(--body)",
  fontSize: ".88rem",
  borderRadius: "var(--r)",
  color: "var(--tinta)",
  minWidth: 0,
};

/** Formulario para cargar una venta hecha fuera de la web (WhatsApp, en persona). */
export function ManualSaleForm({ team, prices }: { team: Opt[]; prices: { general: number; vip: number } }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [ticketType, setTicketType] = useState<"general" | "vip">("general");
  const [unitPrice, setUnitPrice] = useState(String(prices.general));
  const [payment, setPayment] = useState<"nada" | "sena" | "todo">("sena");
  const [email, setEmail] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/admin/sales", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        seller: f.get("seller") || undefined,
        firstName: f.get("firstName"),
        lastName: f.get("lastName"),
        phone: f.get("phone"),
        email,
        ticketType,
        quantity: Number(f.get("quantity")),
        unitPrice: Number(unitPrice),
        payment,
        notes: f.get("notes") || undefined,
        sendTicket: f.get("sendTicket") === "on",
      }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (!res || !res.ok) {
      setMsg(data.error ?? "No se pudo guardar. Probá de nuevo.");
      return;
    }
    setMsg(`Listo, quedó cargada (${data.reference}).${data.ticketSent ? " Le mandamos la entrada por mail." : ""}`);
    e.currentTarget.reset();
    setEmail("");
    router.refresh();
  }

  if (!open) {
    return (
      <button type="button" className="admin-action" onClick={() => setOpen(true)} style={{ marginTop: 14 }}>
        + Cargar una venta por WhatsApp
      </button>
    );
  }

  return (
    <form onSubmit={submit} style={{ marginTop: 18, display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", alignItems: "end" }}>
      <label style={{ display: "grid", gap: 4, fontSize: ".75rem" }}>
        Quién la vendió
        <select name="seller" style={field} defaultValue="">
          <option value="">Sin vendedora (venta mía)</option>
          {team.map((t) => (
            <option key={t.code} value={t.code}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
      <label style={{ display: "grid", gap: 4, fontSize: ".75rem" }}>
        Nombre
        <input name="firstName" required style={field} />
      </label>
      <label style={{ display: "grid", gap: 4, fontSize: ".75rem" }}>
        Apellido
        <input name="lastName" style={field} />
      </label>
      <label style={{ display: "grid", gap: 4, fontSize: ".75rem" }}>
        WhatsApp
        <input name="phone" required inputMode="tel" style={field} />
      </label>
      <label style={{ display: "grid", gap: 4, fontSize: ".75rem" }}>
        Email (opcional)
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} style={field} />
      </label>
      <label style={{ display: "grid", gap: 4, fontSize: ".75rem" }}>
        Entrada
        <select
          value={ticketType}
          onChange={(e) => {
            const t = e.target.value as "general" | "vip";
            setTicketType(t);
            setUnitPrice(String(prices[t]));
          }}
          style={field}
        >
          <option value="general">General</option>
          <option value="vip">VIP</option>
        </select>
      </label>
      <label style={{ display: "grid", gap: 4, fontSize: ".75rem" }}>
        Cantidad
        <input name="quantity" type="number" min={1} max={10} defaultValue={1} required style={field} />
      </label>
      <label style={{ display: "grid", gap: 4, fontSize: ".75rem" }}>
        Precio por entrada (USD)
        <input type="number" min={1} value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} required style={field} />
      </label>
      <label style={{ display: "grid", gap: 4, fontSize: ".75rem" }}>
        Qué pagó
        <select value={payment} onChange={(e) => setPayment(e.target.value as typeof payment)} style={field}>
          <option value="nada">Nada todavía</option>
          <option value="sena">La seña</option>
          <option value="todo">Todo</option>
        </select>
      </label>
      <label style={{ display: "grid", gap: 4, fontSize: ".75rem", gridColumn: "1 / -1" }}>
        Nota (opcional)
        <input name="notes" style={field} placeholder="Ej.: paga el saldo el 15/1" />
      </label>
      {payment === "todo" && email && (
        <label style={{ display: "flex", gap: 8, fontSize: ".8rem", alignItems: "center", gridColumn: "1 / -1" }}>
          <input type="checkbox" name="sendTicket" defaultChecked /> Mandarle la entrada por mail
        </label>
      )}
      <div style={{ display: "flex", gap: 8, gridColumn: "1 / -1" }}>
        <button type="submit" className="admin-action" disabled={busy}>
          {busy ? "Guardando…" : "Guardar venta"}
        </button>
        <button type="button" className="admin-action ghost" onClick={() => setOpen(false)}>
          Cerrar
        </button>
      </div>
      {msg && <p className="admin-section-note" style={{ gridColumn: "1 / -1", margin: 0 }}>{msg}</p>}
    </form>
  );
}

/** Botón por persona para anotar una comisión que ya se le pagó. */
export function PayoutButton({ seller, name, suggested }: { seller: string; name: string; suggested: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function pay() {
    const raw = window.prompt(`¿Cuánto le pagaste a ${name}? (USD)`, suggested > 0 ? String(Math.round(suggested)) : "");
    if (!raw) return;
    const amount = Number(raw.replace(",", "."));
    if (!Number.isFinite(amount) || amount <= 0) return;
    const note = window.prompt("Nota (opcional): cómo o cuándo se lo pagaste", "") ?? undefined;
    setBusy(true);
    const res = await fetch("/api/admin/payouts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seller, amount, currency: "USD", note }),
    }).catch(() => null);
    setBusy(false);
    if (!res || !res.ok) {
      const data = res ? await res.json().catch(() => ({})) : {};
      window.alert(data.error ?? "No se pudo guardar el pago.");
      return;
    }
    router.refresh();
  }

  return (
    <button type="button" className="admin-action ghost" disabled={busy} onClick={pay}>
      Anotar pago
    </button>
  );
}

/** Borra un pago anotado por error. */
export function DeletePayout({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className="admin-del"
      disabled={busy}
      onClick={async () => {
        if (!window.confirm("¿Borrar este pago anotado?")) return;
        setBusy(true);
        await fetch("/api/admin/payouts", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id }),
        }).catch(() => null);
        setBusy(false);
        router.refresh();
      }}
    >
      Borrar
    </button>
  );
}

/** Copia un link al portapapeles. */
export function CopyLink({ url, label = "Copiar" }: { url: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="admin-action ghost"
      onClick={async () => {
        await navigator.clipboard.writeText(url).catch(() => null);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? "Copiado" : label}
    </button>
  );
}
