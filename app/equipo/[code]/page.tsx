import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { timingSafeEqual } from "node:crypto";
import { AMBASSADOR_BENEFITS, COMMISSION_RATE, MIN_TICKETS_FOR_COMMISSION, GROUP_BONUS, LEADER_RATE, PRIZES, SALES_DEADLINE, normalizeSeller } from "@/config/team";
import { memberToken, siteUrl } from "@/lib/site";
import { formatMoney, loadTeamStats } from "@/lib/team-stats";
import { CopyLink } from "../../admin/team-forms";

export const metadata: Metadata = {
  title: "Mis ventas — Estoy Para Más",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const TIER: Record<string, string> = { general: "General", vip: "VIP" };

function sameToken(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Página privada de cada persona del equipo: sus ventas, puntos, premio y
 * comisiones. Se entra solo con el link firmado que le pasa Valentina.
 */
export default async function MemberPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ k?: string }>;
}) {
  const { code: raw } = await params;
  const { k } = await searchParams;
  const code = normalizeSeller(raw);
  if (!code || !k || !sameToken(k, memberToken(code))) notFound();

  const stats = await loadTeamStats();
  const me = stats.members.find((m) => m.code === code);
  if (!me) notFound();
  const group = stats.groups.find((g) => g.leader === me.group);
  const groupMembers = me.isLeader ? stats.members.filter((m) => m.group === me.code && m.code !== me.code) : [];
  const link = `${siteUrl()}/estoy-para-mas?v=${me.code}`;
  const deadline = new Date(`${SALES_DEADLINE}T12:00:00Z`).toLocaleDateString("es-AR", { day: "numeric", month: "numeric" });

  return (
    <main className="admin-page">
      <div className="admin-header">
        <div>
          <h1 className="admin-section-title" style={{ fontSize: "1.6rem" }}>Hola, {me.name.split(" ")[0]} 🤍</h1>
          <p className="admin-section-note">Tus ventas de Estoy Para Más 2027. Se actualiza solo cada vez que entrás.</p>
        </div>
      </div>

      <section className="admin-section">
        <h2 className="admin-section-title">Tu link para vender</h2>
        <p className="admin-section-note" style={{ wordBreak: "break-all" }}>{link}</p>
        <CopyLink url={link} label="Copiar mi link" />
        <p className="admin-section-note" style={{ marginTop: 10 }}>
          Todo el que reserve o deje sus datos desde este link queda a tu nombre. Si alguien te paga por WhatsApp, avisale a
          Valen y ella lo carga.
        </p>
      </section>

      <div className="admin-stats">
        <div className="admin-stat">
          <b>{me.paidTickets}</b>
          <span>Entradas pagas</span>
        </div>
        <div className="admin-stat">
          <b>{me.points}</b>
          <span>
            Para tu lugar (VIP cuenta 3)
            {me.pointsOnTheWay > 0 ? ` (+${me.pointsOnTheWay} cuando terminen de pagar)` : ""}
          </span>
        </div>
        <div className="admin-stat">
          <b>{formatMoney(me.earned)}</b>
          <span>
            Comisión ganada
            {!me.commissionUnlocked && (me.lockedCommission.USD || me.lockedCommission.ARS)
              ? ` (+${formatMoney(me.lockedCommission)} que se libera al llegar a ${MIN_TICKETS_FOR_COMMISSION} entradas)`
              : ""}
          </span>
        </div>
        <div className="admin-stat">
          <b>{formatMoney(me.owed)}</b>
          <span>Te falta cobrar{me.paidOut.USD || me.paidOut.ARS ? ` (ya cobraste ${formatMoney(me.paidOut)})` : ""}</span>
        </div>
        <div className="admin-stat">
          <b>{formatMoney(me.onTheWay)}</b>
          <span>En camino, de reservas que todavía están pagando</span>
        </div>
      </div>

      <section className="admin-section">
        <h2 className="admin-section-title">Lo que te llevás</h2>
        <ul className="admin-section-note">
          {AMBASSADOR_BENEFITS.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
        <p className="admin-section-note">
          {me.prize ? `Ya tenés: ${me.prize.label}. ` : ""}
          {me.nextPrize
            ? `Te ${me.nextPrize.points - me.points === 1 ? "falta 1 entrada" : `faltan ${me.nextPrize.points - me.points} entradas`} para: ${me.nextPrize.label}.`
            : "Ya tenés tu lugar VIP."}
        </p>
        <ul className="admin-section-note">
          {PRIZES.map((p) => (
            <li key={p.points} style={{ fontWeight: me.points >= p.points ? 600 : 400 }}>
              {me.points >= p.points ? "✓ " : ""}
              {p.points} entradas: {p.label}
            </li>
          ))}
        </ul>
        <p className="admin-section-note">
          Una VIP pagada cuenta como 3 entradas. Cuenta lo pagado hasta el {deadline}.
        </p>
      </section>

      {group && (
        <section className="admin-section">
          <h2 className="admin-section-title">{me.isLeader ? "Tu grupo" : `Grupo de ${group.leaderName}`}</h2>
          <p className="admin-section-note">
            {group.paidTickets} de {GROUP_BONUS.tickets} entradas pagas.{" "}
            {group.bonusReached
              ? `¡Ganaron el bono de USD ${GROUP_BONUS.amount}!`
              : `Faltan ${group.bonusLeft} para el bono de USD ${GROUP_BONUS.amount}.`}
          </p>
          {me.isLeader && (
            <>
              <p className="admin-section-note">
                Como líder sumás el {Math.round(LEADER_RATE * 100)}% de lo que vende tu grupo: {formatMoney(me.leaderCommission)}{" "}
                hasta ahora.
              </p>
              {groupMembers.length > 0 && (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Persona</th>
                        <th>Entradas pagas</th>
                        <th>Puntos</th>
                        <th>Reservas</th>
                      </tr>
                    </thead>
                    <tbody>
                      {groupMembers.map((m) => (
                        <tr key={m.code}>
                          <td>{m.name}</td>
                          <td>{m.paidTickets}</td>
                          <td>{m.points}</td>
                          <td>{m.reservas}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </section>
      )}

      <section className="admin-section">
        <h2 className="admin-section-title">Tus ventas</h2>
        {me.sales.length === 0 ? (
          <p className="admin-section-note">Todavía no hay ventas a tu nombre. ¡La primera está cerca!</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Quién</th>
                  <th>Entrada</th>
                  <th>Estado</th>
                  <th>Tu comisión</th>
                  <th>Fecha</th>
                </tr>
              </thead>
              <tbody>
                {me.sales.map((s) => {
                  const paid = s.status === "confirmed";
                  const label =
                    s.status === "confirmed"
                      ? "Pagada"
                      : s.status === "payment_failed"
                        ? "Cancelada"
                        : Number(s.amount_paid ?? 0) > 0
                          ? "Señada"
                          : "Reservada, sin pagar";
                  return (
                    <tr key={s.id ?? `${s.created_at}-${s.first_name}`}>
                      <td>
                        {s.first_name} {s.last_name ? `${s.last_name.charAt(0)}.` : ""}
                      </td>
                      <td>
                        {s.quantity} × {TIER[s.ticket_type ?? "general"] ?? s.ticket_type}
                      </td>
                      <td>{label}</td>
                      <td>
                        {s.status === "payment_failed"
                          ? "—"
                          : `${s.currency} ${Math.round(Number(s.total_amount) * COMMISSION_RATE).toLocaleString("es-AR")}${paid ? "" : " (al pagar)"}`}
                      </td>
                      <td>{s.created_at ? new Date(s.created_at).toLocaleDateString("es-AR") : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
