import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { ADMIN_SESSION_COOKIE, isValidSessionToken } from "@/lib/admin-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { normalizeSeller } from "@/config/team";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function authorized() {
  const token = (await cookies()).get(ADMIN_SESSION_COOKIE)?.value;
  return isValidSessionToken(token);
}

const postSchema = z.object({
  seller: z.string().max(40),
  amount: z.number().positive().max(10_000_000),
  currency: z.enum(["USD", "ARS"]).default("USD"),
  note: z.string().trim().max(200).optional(),
});

/** POST /api/admin/payouts — anota una comisión que ya le pagaste a alguien del equipo. */
export async function POST(request: Request) {
  if (!(await authorized())) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const parsed = postSchema.safeParse(await request.json().catch(() => null));
  const seller = parsed.success ? normalizeSeller(parsed.data.seller) : null;
  if (!parsed.success || !seller) return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });

  const { data, error } = await getSupabaseAdmin()
    .from("commission_payouts")
    .insert({ seller, amount: parsed.data.amount, currency: parsed.data.currency, note: parsed.data.note || null })
    .select("id")
    .single();
  if (error) {
    console.error("[admin/payouts] Error guardando:", error.message);
    const missing = /commission_payouts/.test(error.message);
    return NextResponse.json(
      { error: missing ? "Falta activar el registro de pagos en la base de datos." : "No se pudo guardar el pago." },
      { status: 500 },
    );
  }
  return NextResponse.json({ ok: true, id: data.id });
}

/** DELETE /api/admin/payouts — borra un pago anotado por error. */
export async function DELETE(request: Request) {
  if (!(await authorized())) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const parsed = z.object({ id: z.string().uuid() }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  const { error } = await getSupabaseAdmin().from("commission_payouts").delete().eq("id", parsed.data.id);
  if (error) return NextResponse.json({ error: "No se pudo borrar." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
