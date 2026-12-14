import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { ADMIN_SESSION_COOKIE, isValidSessionToken } from "@/lib/admin-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { sendEmail, ticketEmail } from "@/lib/email";
import { eventConfig, getCurrentTier } from "@/config/event";
import { normalizeSeller } from "@/config/team";
import { vipLeft } from "@/lib/vip";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  seller: z.string().max(40).optional(),
  firstName: z.string().trim().min(1, "Falta el nombre.").max(80),
  lastName: z.string().trim().max(80).default(""),
  phone: z.string().trim().min(6, "Falta el WhatsApp.").max(40),
  email: z.string().trim().toLowerCase().email("El email no es válido.").max(160).optional().or(z.literal("").transform(() => undefined)),
  ticketType: z.enum(["general", "vip"]),
  quantity: z.number().int().min(1).max(10),
  unitPrice: z.number().positive().max(100000),
  // nada = reservó sin pagar · sena = pagó la seña · todo = pagó el total
  payment: z.enum(["nada", "sena", "todo"]),
  notes: z.string().trim().max(500).optional(),
  sendTicket: z.boolean().optional(),
});

/**
 * POST /api/admin/sales — carga a mano una venta hecha fuera de la web (por
 * WhatsApp, en persona) y la deja a nombre de quien la vendió. Cuenta igual
 * que las de la web para comisiones, puntos y cupos.
 */
export async function POST(request: Request) {
  const token = (await cookies()).get(ADMIN_SESSION_COOKIE)?.value;
  if (!(await isValidSessionToken(token))) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Datos inválidos." }, { status: 400 });
  }
  const d = parsed.data;

  if (d.ticketType === "vip" && d.payment !== "nada") {
    const left = await vipLeft();
    if (left !== null && d.quantity > left) {
      return NextResponse.json(
        { error: left > 0 ? `Quedan ${left} ${left === 1 ? "lugar" : "lugares"} VIP.` : "La VIP está agotada." },
        { status: 409 },
      );
    }
  }

  const tier = getCurrentTier(d.ticketType);
  const total = d.unitPrice * d.quantity;
  const deposit = Math.min(total, Number(eventConfig.tiers[d.ticketType].deposit ?? 0) * d.quantity);
  const amountPaid = d.payment === "todo" ? total : d.payment === "sena" ? deposit : 0;
  const confirmed = amountPaid >= total;
  const seller = normalizeSeller(d.seller);
  const reference = `EPM27-M${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  const base = {
    event_id: eventConfig.id,
    first_name: d.firstName,
    last_name: d.lastName,
    email: d.email ?? "",
    phone: d.phone,
    quantity: d.quantity,
    unit_price: d.unitPrice,
    total_amount: total,
    currency: tier.currency,
    status: confirmed ? "confirmed" : "pending",
    payment_status: confirmed ? "approved" : amountPaid > 0 ? "in_process" : "pending",
    external_reference: reference,
    paid_at: confirmed ? new Date().toISOString() : null,
  };
  const extra: Record<string, unknown> = {
    ticket_type: d.ticketType,
    payment_method: "manual",
    payment_plan: amountPaid > 0 && !confirmed ? "cuotas" : "unico",
    installments: amountPaid > 0 && !confirmed ? 2 : 1,
    amount_paid: amountPaid,
    // Se coordina por WhatsApp: sin recordatorios automáticos por mail.
    reminders_sent: 2,
    ...(seller ? { seller } : {}),
  };

  const supabase = getSupabaseAdmin();
  let { error } = await supabase.from("event_registrations").insert({ ...base, ...extra });
  if (error && /reminders_sent/.test(error.message)) {
    delete extra.reminders_sent;
    ({ error } = await supabase.from("event_registrations").insert({ ...base, ...extra }));
  }
  if (error) {
    console.error("[admin/sales] Error guardando:", error.message);
    return NextResponse.json({ error: "No se pudo guardar la venta." }, { status: 500 });
  }

  // También queda como contacto, con la nota si la hay.
  const leadRow: Record<string, unknown> = {
    first_name: `${d.firstName} ${d.lastName}`.trim(),
    phone: d.phone,
    email: d.email ?? null,
    interest: d.ticketType,
    source: "reserva",
    ...(d.notes ? { notes: d.notes } : {}),
    ...(seller ? { seller } : {}),
    followup_sent_at: new Date().toISOString(),
  };
  const { error: leadError } = await supabase.from("leads").insert(leadRow);
  if (leadError) console.error("[admin/sales] Contacto no guardado:", leadError.message);

  let ticketSent = false;
  if (confirmed && d.email && d.sendTicket) {
    const mail = ticketEmail({
      first_name: d.firstName,
      last_name: d.lastName,
      email: d.email,
      phone: d.phone,
      quantity: d.quantity,
      total_amount: total,
      currency: tier.currency,
      external_reference: reference,
      ticket_type: d.ticketType,
      schedule: [],
    });
    ticketSent = await sendEmail({ to: d.email, ...mail });
    if (ticketSent) {
      await supabase
        .from("event_registrations")
        .update({ confirmation_email_sent_at: new Date().toISOString() })
        .eq("external_reference", reference);
    }
  }
  return NextResponse.json({ ok: true, reference, status: base.status, amountPaid, ticketSent });
}
