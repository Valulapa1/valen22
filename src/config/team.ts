/**
 * Equipo de Estoy Para Más 2027 y sus links personales de venta.
 *
 * Cada persona comparte su link: valentinaparodi.com/estoy-para-mas?v=<código>
 * Lo que se reserva o deja datos desde ese link queda a su nombre.
 *
 * Reglas (las mismas del documento "Sistema de ventas"):
 * - 10% de comisión sobre cada venta pagada completa, que se cobra recién
 *   cuando la persona llega a 5 entradas pagas (una VIP cuenta como 3).
 * - Una ponente o mesa redonda que traiga cobra comisión pero no cuenta
 *   como entrada (no entra en event_registrations).
 * - Las líderes (Zoe y Trini) cobran además un 5% de lo que vende su grupo.
 * - Cada grupo que llega a 40 entradas pagas gana un bono de USD 300.
 * - Entradas pagas (una VIP cuenta como 3): con 5, lugar General en el
 *   evento; con 10, lugar VIP con Mastermind. Cuenta lo pagado hasta el 27/2.
 * - Además, para todas: encuentro con Valen cada 15 días y reconocimiento en
 *   el escenario el domingo (no dependen de cuánto vendan).
 *
 * Para sumar a alguien: agregar una línea con un código corto, sin espacios
 * ni acentos, y publicar. En "leader" va el código de su líder.
 */
export const COMMISSION_RATE = 0.1;
export const LEADER_RATE = 0.05;
export const GROUP_BONUS = { tickets: 40, amount: 300, currency: "USD" } as const;
export const SALES_GOAL = 82;
/** Entradas pagas (VIP cuenta 3) que hacen falta para cobrar la comisión. */
export const MIN_TICKETS_FOR_COMMISSION = 5;
export const SALES_DEADLINE = "2027-02-27";

export const POINTS: Record<string, number> = { general: 1, vip: 3 };

export const PRIZES = [
  { points: 5, label: "Lugar General en el evento" },
  { points: 10, label: "Lugar VIP con la Mastermind del lunes 8 de marzo" },
] as const;

/** Lo que reciben todas las embajadoras, vendan lo que vendan. */
export const AMBASSADOR_BENEFITS = [
  "Un encuentro con Valen cada 15 días hasta el evento: contar tu historia, confianza y liderazgo.",
  "El domingo, en el escenario, Valen reconoce a todas las embajadoras.",
] as const;

type Member = { code: string; name: string; isLeader?: boolean; leader?: string };

export const team: readonly Member[] = [
  { code: "trini", name: "Trini", isLeader: true },
  { code: "zoe", name: "Zoe", isLeader: true },
  { code: "juli", name: "Julieta Flores" },
  { code: "natali", name: "Natali Faría" },
  { code: "flor", name: "Flor Méndez" },
  { code: "mica", name: "Micaela Méndez" },
  { code: "melany", name: "Melany" },
  { code: "naiara", name: "Naiara" },
  { code: "nyx", name: "Nyx" },
];

export type SellerCode = string;

/** Devuelve el código si pertenece al equipo; si no, null. */
export function normalizeSeller(raw: unknown): SellerCode | null {
  const code = String(raw ?? "").trim().toLowerCase();
  return team.find((t) => t.code === code)?.code ?? null;
}

export function sellerName(code: string | null | undefined): string | null {
  return team.find((t) => t.code === code)?.name ?? null;
}

/** Código de la líder del grupo de una persona (una líder es su propio grupo). */
export function groupOf(code: string): string | null {
  const m = team.find((t) => t.code === code);
  if (!m) return null;
  return m.isLeader ? m.code : m.leader ?? null;
}
