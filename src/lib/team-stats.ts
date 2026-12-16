import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import {
  COMMISSION_RATE,
  GROUP_BONUS,
  LEADER_RATE,
  MIN_TICKETS_FOR_COMMISSION,
  POINTS,
  PRIZES,
  groupOf,
  team,
} from "@/config/team";

export type SaleRow = {
  id?: string;
  seller: string;
  first_name?: string;
  last_name?: string;
  status: string;
  amount_paid: number | null;
  total_amount: number;
  currency: string;
  quantity: number;
  ticket_type?: string | null;
  created_at?: string;
};

export type Payout = { id: string; seller: string; amount: number; currency: string; note: string | null; paid_at: string };

/** Montos separados por moneda (la edición 2027 es en USD, pero quedan reservas viejas en pesos). */
export type Money = { USD: number; ARS: number };
const zero = (): Money => ({ USD: 0, ARS: 0 });
const cur = (c: string): keyof Money => (c === "USD" ? "USD" : "ARS");

export type MemberStats = {
  code: string;
  name: string;
  isLeader: boolean;
  group: string | null;
  contacts: number;
  reservas: number;
  paidTickets: number;
  points: number;
  pointsOnTheWay: number;
  prize: (typeof PRIZES)[number] | null;
  nextPrize: (typeof PRIZES)[number] | null;
  ownCommission: Money;
  /** false mientras no llega a 5 entradas pagas: su 10% queda retenido. */
  commissionUnlocked: boolean;
  lockedCommission: Money;
  leaderCommission: Money;
  earned: Money;
  paidOut: Money;
  owed: Money;
  onTheWay: Money;
  sales: SaleRow[];
  payouts: Payout[];
};

export type GroupStats = {
  leader: string;
  leaderName: string;
  members: string[];
  paidTickets: number;
  bonusReached: boolean;
  bonusLeft: number;
};

export type TeamStats = {
  members: MemberStats[];
  groups: GroupStats[];
  unassigned: string[];
  teamPaidTickets: number;
  sellerMissing: boolean;
  payoutsMissing: boolean;
};

const isPaid = (r: SaleRow) => r.status === "confirmed";
const isOpen = (r: SaleRow) => r.status !== "confirmed" && r.status !== "payment_failed" && r.status !== "error";

function addTo(m: Money, r: SaleRow, rate: number) {
  m[cur(r.currency)] += Number(r.total_amount) * rate;
}

function minus(a: Money, b: Money): Money {
  return { USD: a.USD - b.USD, ARS: a.ARS - b.ARS };
}

/** Lee ventas, contactos y pagos de comisiones y arma los números de todo el equipo. */
export async function loadTeamStats(): Promise<TeamStats> {
  const supabase = getSupabaseAdmin();

  let sellerMissing = false;
  let regs: SaleRow[] = [];
  {
    const full = await supabase
      .from("event_registrations")
      .select("id, seller, first_name, last_name, status, amount_paid, total_amount, currency, quantity, ticket_type, created_at")
      .not("seller", "is", null)
      .order("created_at", { ascending: false })
      .returns<SaleRow[]>();
    if (full.error) {
      sellerMissing = /seller/.test(full.error.message);
      console.error("[team-stats] ventas:", full.error.message);
    } else regs = full.data ?? [];
  }

  const { data: leads } = await supabase
    .from("leads")
    .select("seller")
    .not("seller", "is", null)
    .returns<{ seller: string }[]>();

  let payoutsMissing = false;
  let payouts: Payout[] = [];
  {
    const res = await supabase
      .from("commission_payouts")
      .select("id, seller, amount, currency, note, paid_at")
      .order("paid_at", { ascending: false })
      .returns<Payout[]>();
    if (res.error) payoutsMissing = true;
    else payouts = res.data ?? [];
  }

  const members: MemberStats[] = team.map((t) => {
    const mine = regs.filter((r) => r.seller === t.code);
    const paid = mine.filter(isPaid);
    const points = paid.reduce((s, r) => s + Number(r.quantity) * (POINTS[r.ticket_type ?? "general"] ?? 1), 0);
    const pointsOnTheWay = mine
      .filter((r) => isOpen(r) && Number(r.amount_paid ?? 0) > 0)
      .reduce((s, r) => s + Number(r.quantity) * (POINTS[r.ticket_type ?? "general"] ?? 1), 0);

    const commissionUnlocked = points >= MIN_TICKETS_FOR_COMMISSION;
    const ownCommission = zero();
    const lockedCommission = zero();
    paid.forEach((r) => addTo(commissionUnlocked ? ownCommission : lockedCommission, r, COMMISSION_RATE));
    const onTheWay = zero();
    mine.filter(isOpen).forEach((r) => addTo(onTheWay, r, COMMISSION_RATE));

    // Líder: 5% de lo que vende su grupo (sin contar sus propias ventas).
    const leaderCommission = zero();
    if (t.isLeader) {
      const groupSales = regs.filter((r) => r.seller !== t.code && groupOf(r.seller) === t.code);
      groupSales.filter(isPaid).forEach((r) => addTo(leaderCommission, r, LEADER_RATE));
      groupSales.filter(isOpen).forEach((r) => addTo(onTheWay, r, LEADER_RATE));
    }

    const earned = { USD: ownCommission.USD + leaderCommission.USD, ARS: ownCommission.ARS + leaderCommission.ARS };
    const myPayouts = payouts.filter((p) => p.seller === t.code);
    const paidOut = zero();
    myPayouts.forEach((p) => (paidOut[cur(p.currency)] += Number(p.amount)));

    const reached = PRIZES.filter((p) => points >= p.points);
    return {
      code: t.code,
      name: t.name,
      isLeader: Boolean(t.isLeader),
      group: groupOf(t.code),
      contacts: (leads ?? []).filter((l) => l.seller === t.code).length,
      reservas: mine.filter((r) => r.status !== "payment_failed").length,
      paidTickets: paid.reduce((s, r) => s + Number(r.quantity), 0),
      points,
      pointsOnTheWay,
      prize: reached.at(-1) ?? null,
      nextPrize: PRIZES.find((p) => points < p.points) ?? null,
      ownCommission,
      commissionUnlocked,
      lockedCommission,
      leaderCommission,
      earned,
      paidOut,
      owed: minus(earned, paidOut),
      onTheWay,
      sales: mine,
      payouts: myPayouts,
    };
  });

  const groups: GroupStats[] = team
    .filter((t) => t.isLeader)
    .map((l) => {
      const inGroup = members.filter((m) => m.group === l.code);
      const paidTickets = inGroup.reduce((s, m) => s + m.paidTickets, 0);
      return {
        leader: l.code,
        leaderName: l.name,
        members: inGroup.filter((m) => m.code !== l.code).map((m) => m.name),
        paidTickets,
        bonusReached: paidTickets >= GROUP_BONUS.tickets,
        bonusLeft: Math.max(0, GROUP_BONUS.tickets - paidTickets),
      };
    });

  return {
    members,
    groups,
    unassigned: members.filter((m) => !m.group).map((m) => m.name),
    teamPaidTickets: members.reduce((s, m) => s + m.paidTickets, 0),
    sellerMissing,
    payoutsMissing,
  };
}

export function formatMoney(m: Money): string {
  const parts: string[] = [];
  if (Math.round(m.USD) !== 0) parts.push(`USD ${Math.round(m.USD).toLocaleString("es-AR")}`);
  if (Math.round(m.ARS) !== 0)
    parts.push(m.ARS.toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }));
  return parts.join(" + ") || "—";
}
