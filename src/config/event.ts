/**
 * Fuente única de verdad del evento.
 *
 * El precio NUNCA viaja desde el frontend: toda ruta de servidor que necesite
 * calcular importes debe usar `getTicketUnitPrice()`. La landing muestra el
 * precio consultando GET /api/event, que también sale de acá.
 */

export const eventConfig = {
  id: "estas-para-mas-bsas-2027",
  name: "Estoy Para Más — 2.ª edición Buenos Aires 2027",
  ticketName: "Entrada general · Preventa fin de semana",
  /** Precio de preventa por entrada (sábado y domingo, con alojamiento y comidas). */
  ticketPrice: 290,
  currency: "USD",
  maxTicketsPerPurchase: 5,
  /** Primer día del evento (se usa para la cuenta regresiva). */
  eventDate: "2027-03-06",
  /** Texto de fecha que se muestra en correos y pantallas. */
  eventDateLabel: "Sábado 6 y domingo 7 de marzo de 2027",
  eventTime: "sábado desde las 8:00 (jornada desde las 12:00) al domingo 18:00",
  /** Horario corto para textos de la General. */
  eventHours: "del sábado desde las 8 hs al domingo a las 18 hs",
  /** La VIP se queda a dormir el domingo y el lunes 8/3 tiene la Mastermind. */
  vipHours: "del sábado al lunes 8 de marzo (Mastermind)",
  location:
    "Los Cuatro Amaneceres, hotel de campo en Tomás Jofré, Mercedes (a 90 km de CABA). Hay traslado desde Capital.",
  /** Último día de la preventa (inclusive). */
  presaleEndsAt: "2027-01-15",
  /** WhatsApp al que se deriva cada reserva para coordinar la transferencia. */
  whatsappNumber: "5491168457007",
  /**
   * Tipos de entrada, las dos en dólares. Se reserva con una seña (no
   * reembolsable) y el saldo se coordina por WhatsApp. Se paga en dólares por
   * transferencia o en pesos (Ualá) al dólar del día.
   */
  tiers: {
    general: {
      label: "General · Preventa",
      price: 290,
      currency: "USD",
      /** Seña por entrada; el resto se coordina. */
      deposit: 100,
      limited: 120,
    },
    /** VIP: solo 10 lugares, con Mastermind el lunes 8/3. */
    vip: { label: "VIP", price: 700, currency: "USD", limited: 10, deposit: 100 },
  },
  /**
   * Precio de la General después de la preventa (desde el 16/1). Todavía no
   * está definido si sube: por ahora queda igual.
   */
  generalAfterPresale: { label: "General", price: 290 },
  /**
   * Fecha interna del saldo (el saldo se coordina por WhatsApp: no se muestra
   * esta fecha ni se mandan recordatorios automáticos del saldo).
   */
  installmentsDeadline: "2027-03-01",
  /** El saldo se coordina a mano: sin recordatorios automáticos de cuotas. */
  balanceByAgreement: true,
  /** Datos de transferencia que ve la persona apenas reserva. */
  paymentAccounts: {
    ars: {
      title: "Pesos · transferencia",
      rows: [
        ["Alias", "logratusmetas.arq"],
        ["CVU", "0000069703936376541146"],
        ["Titular", "Valentina Parodi"],
      ],
    },
    usdAr: {
      title: "Dólares · desde una cuenta argentina",
      rows: [
        ["Banco", "Coinag"],
        ["Alias", "ARQ.FINANCE.USD"],
        ["CBU", "4310009942700000131448"],
      ],
    },
    usdExt: {
      title: "Dólares · desde el exterior (ACH)",
      rows: [
        ["Banco", "Lead Bank"],
        ["Titular", "Valentina Parodi"],
        ["Cuenta", "213859836972"],
        ["Routing", "101019644"],
      ],
    },
  },
  /** Formulario de Google "Conocerte": se completa después de reservar. */
  profileForm: {
    url: "https://docs.google.com/forms/d/e/1FAIpQLSeiLVF62OUYAsrLAYjS_RfyfkPRrnadDhBPcinWup6Ip4-7UQ/viewform",
    entries: { reference: 1486000150, name: 240262012, email: 929126682, phone: 624773563 },
    sheetUrl: "https://docs.google.com/spreadsheets/d/1_38z5wBOvP8H9MBjijK8nqq4dSgyJDw5_TsZBsNWXMk/edit",
  },
  /** Máximo de cuotas con tarjeta que ofrece Mercado Pago. */
  mpMaxInstallments: 12,
  /** Aparece en el resumen de la tarjeta del comprador (máx. 22 caracteres). */
  statementDescriptor: "ESTASPARAMAS",
  contactEmail: "hola@estasparamas.com",
} as const;

/** Precio por entrada, calculado siempre en el servidor. */
export function getTicketUnitPrice(): number {
  return eventConfig.ticketPrice;
}

/** Total para una cantidad dada, calculado siempre en el servidor. */
export function getOrderTotal(quantity: number): number {
  return eventConfig.ticketPrice * quantity;
}

/** Precio "por unidad" para guardar en la fila y para el ítem de Mercado Pago. */
export function getUnitPriceForOrder(quantity: number): number {
  return eventConfig.ticketPrice;
}

type TierKey = keyof typeof eventConfig.tiers;

/** ¿Ya terminó la preventa? (después del 6/1 a las 23:59, hora argentina) */
export function isPresaleOver(at: Date = new Date()): boolean {
  return at.getTime() > new Date(`${eventConfig.presaleEndsAt}T23:59:59-03:00`).getTime();
}

/** El tipo de entrada con el precio vigente hoy. */
export function getCurrentTier(ticketType: TierKey, at: Date = new Date()) {
  const tier = eventConfig.tiers[ticketType];
  if (ticketType === "general" && isPresaleOver(at)) {
    return { ...tier, ...eventConfig.generalAfterPresale };
  }
  return tier;
}

/** Todos los tipos de entrada con el precio vigente hoy. */
export function getCurrentTiers(at: Date = new Date()) {
  return {
    general: getCurrentTier("general", at),
    vip: getCurrentTier("vip", at),
  };
}

/** Total de una reserva según tipo y cantidad. */
export function getTierTotal(ticketType: TierKey, quantity: number): number {
  const tier = getCurrentTier(ticketType);
  return tier.price * quantity;
}

export type PaymentPlan = "unico" | "cuotas";

/**
 * Cronograma de pagos. Pago único: todo hoy. En cuotas (solo VIP):
 * la seña hoy y el resto el día 15 de los meses siguientes, hasta la fecha
 * límite. Cuantas menos fechas quedan, menos cuotas. La landing replica este
 * mismo cálculo para mostrarlo antes de confirmar.
 */
export function getPaymentSchedule(
  ticketType: TierKey,
  quantity: number,
  plan: PaymentPlan,
  from: Date = new Date(),
): { date: string; amount: number }[] {
  const tier = eventConfig.tiers[ticketType];
  const total = getTierTotal(ticketType, quantity);
  const today = from.toISOString().slice(0, 10);
  // Seña por entrada hoy + saldo a coordinar (siempre, sin importar el plan).
  if ("deposit" in tier && Number(tier.deposit) > 0) {
    const deposit = Math.min(total, Number(tier.deposit) * quantity);
    if (deposit >= total) return [{ date: today, amount: total }];
    return [
      { date: today, amount: deposit },
      { date: eventConfig.installmentsDeadline, amount: total - deposit },
    ];
  }
  const max = "maxInstallments" in tier ? Number(tier.maxInstallments) : 1;
  if (plan !== "cuotas" || max < 2) return [{ date: today, amount: total }];

  const deadline = eventConfig.installmentsDeadline;
  const later: string[] = [];
  const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 15));
  if (from.getUTCDate() >= 15) d.setUTCMonth(d.getUTCMonth() + 1);
  for (let i = 0; i < 12; i++) {
    const iso = d.toISOString().slice(0, 10);
    if (iso > deadline) break;
    if (iso > today) later.push(iso);
    d.setUTCMonth(d.getUTCMonth() + 1);
  }
  // Seña hoy + las últimas fechas disponibles, hasta el máximo de cuotas.
  const dates = [today, ...later.slice(-(max - 1))];
  const n = dates.length;
  if (n < 2) return [{ date: today, amount: total }];
  const base = Math.floor(total / n);
  return dates.map((date, i) => ({ date, amount: i === 0 ? total - base * (n - 1) : base }));
}

/** Link al formulario "Conocerte" con sus datos ya completos. */
export function profileFormUrl(r: { reference: string; name: string; email: string; phone: string }): string {
  const f = eventConfig.profileForm;
  const q = new URLSearchParams({
    usp: "pp_url",
    [`entry.${f.entries.reference}`]: r.reference,
    [`entry.${f.entries.name}`]: r.name,
    [`entry.${f.entries.email}`]: r.email,
    [`entry.${f.entries.phone}`]: r.phone,
  });
  return `${f.url}?${q.toString()}`;
}
