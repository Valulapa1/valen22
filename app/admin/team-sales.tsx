import { GROUP_BONUS, LEADER_RATE, COMMISSION_RATE, PRIZES, SALES_DEADLINE, team } from "@/config/team";
import { getCurrentTier } from "@/config/event";
import { memberUrl, siteUrl } from "@/lib/site";
import { formatMoney, loadTeamStats } from "@/lib/team-stats";
import { CopyLink, DeletePayout, ManualSaleForm, PayoutButton } from "./team-forms";

const pct = (n: number) => `${Math.round(n * 100)}%`;

/**
 * Ventas del equipo: lo que vendió cada persona (por su link o cargado a mano),
 * sus puntos y premio, la comisión ganada (10% propio + 5% de su grupo si es
 * líder), lo que ya se le pagó y lo que se le debe.
 */
export async function TeamSales() {
  const stats = await loadTeamStats();
  const base = siteUrl();
  const deadline = new Date(`${SALES_DEADLINE}T12:00:00Z`).toLocaleDateString("es-AR", { day: "numeric", month: "numeric" });
  const allPayouts = stats.members
    .flatMap((m) => m.payouts.map((p) => ({ ...p, name: m.name })))
    .sort((a, b) => b.paid_at.localeCompare(a.paid_at));

  return (
    <section className="admin-section">
      <h2 className="admin-section-title">Ventas del equipo</h2>
      <p className="admin-section-note">
        {pct(COMMISSION_RATE)} de comisión por cada venta pagada completa, que se cobra desde las 5 entradas pagas; las líderes suman {pct(LEADER_RATE)} de lo que vende
        su grupo. Para el lugar en el evento, una General cuenta 1 y una VIP cuenta 3 (las pagadas hasta el {deadline}). “Le debés” es lo ganado menos lo que ya
        anotaste como pagado; “en camino”, lo que van a ganar cuando terminen de pagar.
      </p>
      {stats.sellerMissing && (
        <p className="admin-section-note" style={{ fontWeight: 600 }}>
          Falta activar el registro de ventas en la base de datos (supabase/migrations/20261111000000_vendedoras.sql).
        </p>
      )}
      {stats.payoutsMissing && (
        <p className="admin-section-note" style={{ fontWeight: 600 }}>
          Para anotar comisiones pagadas falta crear la tabla de pagos en la base de datos
          (supabase/migrations/20261214000000_comisiones_pagadas.sql). Lo demás ya funciona.
        </p>
      )}

      <div className="admin-stats" style={{ marginBottom: 18 }}>
        <div className="admin-stat">
          <b>{stats.teamPaidTickets}</b>
          <span>Entradas pagas que vendió el equipo</span>
        </div>
        {stats.groups.map((g) => (
          <div className="admin-stat" key={g.leader}>
            <b>
              {g.paidTickets}/{GROUP_BONUS.tickets}
            </b>
            <span>
              Grupo de {g.leaderName}
              {g.bonusReached
                ? ` · ganó el bono de USD ${GROUP_BONUS.amount}`
                : ` · faltan ${g.bonusLeft} para el bono de USD ${GROUP_BONUS.amount}`}
              {g.members.length ? ` (${g.members.join(", ")})` : " (todavía sin integrantes)"}
            </span>
          </div>
        ))}
      </div>
      {stats.unassigned.length > 0 && (
        <p className="admin-section-note">Sin grupo todavía: {stats.unassigned.join(", ")}.</p>
      )}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Persona</th>
              <th>Links</th>
              <th>Contactos</th>
              <th>Reservas</th>
              <th>Pagas</th>
              <th>Para su lugar</th>
              <th>Comisión ganada</th>
              <th>Ya pagado</th>
              <th>Le debés</th>
              <th>En camino</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {stats.members.map((m) => (
              <tr key={m.code}>
                <td>
                  {m.name}
                  {m.isLeader && <div className="admin-sub">Líder</div>}
                </td>
                <td>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <CopyLink url={`${base}/estoy-para-mas?v=${m.code}`} label="Link de venta" />
                    <CopyLink url={memberUrl(m.code)} label="Su página" />
                  </div>
                </td>
                <td>{m.contacts}</td>
                <td>{m.reservas}</td>
                <td>{m.paidTickets}</td>
                <td>
                  {m.points}
                  <div className="admin-sub">
                    {m.prize ? m.prize.label : m.nextPrize ? `Le faltan ${m.nextPrize.points - m.points}: ${m.nextPrize.label.toLowerCase()}` : ""}
                  </div>
                </td>
                <td>
                  {formatMoney(m.earned)}
                  {m.isLeader && <div className="admin-sub">{formatMoney(m.leaderCommission)} de su grupo</div>}
                  {!m.commissionUnlocked && (m.lockedCommission.USD > 0 || m.lockedCommission.ARS > 0) && (
                    <div className="admin-sub">{formatMoney(m.lockedCommission)} retenidos hasta 5 entradas</div>
                  )}
                </td>
                <td>{formatMoney(m.paidOut)}</td>
                <td>
                  <b>{formatMoney(m.owed)}</b>
                </td>
                <td>{formatMoney(m.onTheWay)}</td>
                <td>{!stats.payoutsMissing && <PayoutButton seller={m.code} name={m.name} suggested={m.owed.USD} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ManualSaleForm
        team={team.map((t) => ({ code: t.code, name: t.name }))}
        prices={{ general: getCurrentTier("general").price, vip: getCurrentTier("vip").price }}
      />

      {allPayouts.length > 0 && (
        <>
          <h3 className="admin-block-title" style={{ marginTop: 26 }}>Comisiones pagadas</h3>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Persona</th>
                  <th>Monto</th>
                  <th>Nota</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {allPayouts.map((p) => (
                  <tr key={p.id}>
                    <td>{new Date(p.paid_at).toLocaleDateString("es-AR")}</td>
                    <td>{p.name}</td>
                    <td>
                      {p.currency} {Number(p.amount).toLocaleString("es-AR")}
                    </td>
                    <td>{p.note ?? ""}</td>
                    <td>
                      <DeletePayout id={p.id} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <p className="admin-section-note" style={{ marginTop: 14 }}>
        Lo que se llevan (una VIP cuenta como 3 entradas): {PRIZES.map((p) => `${p.points} entradas, ${p.label.toLowerCase()}`).join(" · ")}. Además, todas tienen un encuentro con vos cada 15 días y el reconocimiento en el escenario.
      </p>
    </section>
  );
}
