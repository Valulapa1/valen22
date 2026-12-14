import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { notifyAdmin } from "@/lib/email";
import { isValidPhone, suspiciousReason } from "@/lib/spam";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/sumate — postulaciones de la página /sumate: ponentes, mesa
 * redonda y marcas (sponsors) que quieren ser parte de Estoy Para Más.
 * Se guardan en la misma tabla de contactos (origen "sumate_evento") para
 * que aparezcan en el panel, y a Valentina le llega un mail con los datos.
 */

const ROLES = {
  ponencia: "Ponencia",
  mesa_redonda: "Mesa redonda",
  sponsor: "Sponsor / marca",
  stand: "Stand",
  otra: "Otra forma",
} as const;

const schema = z.object({
  firstName: z.string().trim().min(2, "Decinos tu nombre.").max(80),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[\d\s\-().]{8,20}$/, "Ingresá un número de WhatsApp válido.")
    .refine(isValidPhone, "Si no sos de Argentina, ponelo con el código de país (ej. +52...)."),
  email: z.string().trim().toLowerCase().email("Ingresá un email válido.").max(160),
  role: z.enum(["ponencia", "mesa_redonda", "sponsor", "stand", "otra"], {
    errorMap: () => ({ message: "Elegí cómo te gustaría sumarte." }),
  }),
  brand: z.string().trim().max(120).optional().or(z.literal("").transform(() => undefined)),
  instagram: z
    .string({ required_error: "Dejanos tu usuario de Instagram." })
    .trim()
    .max(80)
    .refine((v) => v.replace(/^@/, "").length >= 2, "Dejanos tu usuario de Instagram."),
  message: z.string().trim().min(10, "Contanos un poco más (al menos una oración).").max(2000),
  visitorId: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  // Campo trampa (oculto) y tiempo desde que abrió la página: filtran bots.
  website: z.string().optional(),
  elapsedMs: z.number().optional(),
});

const ignored = () => NextResponse.json({ ok: true, saved: false });

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return NextResponse.json({ error: "Revisá tus datos.", fieldErrors }, { status: 400 });
  }

  const d = parsed.data;
  if (d.website) return ignored();
  if (d.elapsedMs !== undefined && d.elapsedMs < 4000) return ignored();

  const roleLabel = ROLES[d.role];
  const notes = [
    `Quiere sumarse como: ${roleLabel}`,
    d.brand ? `Marca o proyecto: ${d.brand}` : null,
    d.instagram ? `Instagram: ${d.instagram}` : null,
    "",
    d.message,
  ]
    .filter((l) => l !== null)
    .join("\n");

  const suspicious = suspiciousReason({ firstName: d.firstName, email: d.email, phone: d.phone });

  let saved = false;
  try {
    const supabase = getSupabaseAdmin();

    // La misma persona no se postula dos veces en 24 hs (doble clic, recarga).
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const q = (v: string) => `"${v.replace(/"/g, "")}"`;
    const { data: recent } = await supabase
      .from("leads")
      .select("id")
      .eq("source", "sumate_evento")
      .gte("created_at", since)
      .or(`email.eq.${q(d.email)},phone.eq.${q(d.phone)}`)
      .limit(1);
    if (recent && recent.length > 0) return NextResponse.json({ ok: true, saved: true, repeated: true });

    const { error } = await supabase.from("leads").insert({
      first_name: d.firstName,
      phone: d.phone,
      email: d.email,
      interest: d.role,
      source: "sumate_evento",
      visitor_id: d.visitorId ?? null,
      notes,
      // Nunca entra en el seguimiento automático por mail de compradoras.
      followup_sent_at: new Date().toISOString(),
    });
    if (error) {
      console.error("[sumate] Error guardando postulación:", error.message);
    } else {
      saved = true;
    }
  } catch (err) {
    console.error("[sumate] Supabase no disponible:", (err as Error).message);
  }

  if (suspicious) {
    console.warn(`[sumate] Postulación sospechosa (${suspicious}): ${d.firstName}`);
  } else {
    // El aviso sale aunque la base falle: así ninguna postulación se pierde.
    await notifyAdmin(`Quiere ser parte de Estoy Para Más: ${d.firstName} (${roleLabel})`, [
      `${d.firstName} completó el formulario de la página para sponsors y ponentes.`,
      `Cómo quiere sumarse: ${roleLabel}`,
      ...(d.brand ? [`Marca o proyecto: ${d.brand}`] : []),
      ...(d.instagram ? [`Instagram: ${d.instagram}`] : []),
      `WhatsApp: ${d.phone} · Email: ${d.email}`,
      "",
      ...d.message.split("\n"),
    ]);
  }

  return NextResponse.json({ ok: true, saved });
}
