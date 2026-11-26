import { DIRT_BANDS, DIRT_LEVEL } from "@/config/pricing.config";
import { clampDirt } from "@/config/pricing";
import { isAuthorizedCleaner, isCleanerPinConfigured } from "@/lib/cleaner-auth";
import { getSupabaseAdmin } from "@/lib/supabase";

export const runtime = "nodejs";

/**
 * Corrige el nivel de suciedad de un trabajo y recalcula el total.
 *
 * EL TOTAL NO SE RECALCULA DESDE LA TABLA DE PRECIOS, a propósito. Se
 * recalcula sobre `base_cents`, que es lo que costaba ese trabajo SIN
 * recargo por suciedad, congelado el día que se reservó:
 *
 *     total_cents = base_cents × (1 + recargo del tramo)
 *
 * Volver a pasar por `calculatePrice()` sería más "limpio" y estaría mal: la
 * reserva se hizo con la tabla de ese día, y una subida de tarifas posterior
 * le cambiaría el precio a un cliente al que ya se le dio uno. Con
 * `base_cents` eso no puede pasar ni por accidente.
 *
 * Las reservas anteriores a esta función no tienen `base_cents` y por eso no
 * se pueden ajustar: se responde 409 en vez de inventarles una base. Es
 * exactamente la regla del negocio — las reservas viejas conservan su precio.
 *
 * El guardián es `.eq("status", "reservado")`, igual que en el resto del
 * proyecto: una vez marcado el trabajo como completado, el precio ya no se
 * toca, así que un toque de más o dos pestañas abiertas no pueden moverlo.
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isCleanerPinConfigured()) {
    return Response.json({ error: "notConfigured" }, { status: 503 });
  }
  if (!isAuthorizedCleaner(request)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const pedido = (body as { dirtLevel?: unknown } | null)?.dirtLevel;
  if (typeof pedido !== "number" || !Number.isFinite(pedido)) {
    return Response.json({ error: "invalidRequest" }, { status: 400 });
  }
  const dirtLevel = clampDirt(pedido);
  if (dirtLevel < DIRT_LEVEL.min || dirtLevel > DIRT_LEVEL.max) {
    return Response.json({ error: "invalidRequest" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return Response.json({ error: "notConfigured" }, { status: 503 });
  }

  const { id } = await params;

  const { data: booking, error: readError } = await supabase
    .from("bookings")
    .select("base_cents, total_cents, status")
    .eq("id", id)
    .maybeSingle();

  if (readError) {
    console.error("[cleaner/dirt] no se pudo leer la reserva:", readError);
    return Response.json({ error: "dbError" }, { status: 502 });
  }
  if (!booking) return Response.json({ error: "notFound" }, { status: 404 });
  if (!booking.base_cents) {
    return Response.json({ error: "noBase" }, { status: 409 });
  }

  const recargo = DIRT_BANDS.find((b) => dirtLevel <= b.upTo)?.surcharge ?? 0;
  // Al dólar entero, como todo lo que se cobra.
  const totalCents = Math.round((booking.base_cents * (1 + recargo)) / 100) * 100;

  const { data, error } = await supabase
    .from("bookings")
    .update({
      dirt_level: dirtLevel,
      total_cents: totalCents,
      total_price: totalCents / 100,
    })
    .eq("id", id)
    .eq("status", "reservado")
    .select("id, dirt_level, total_cents");

  if (error) {
    console.error("[cleaner/dirt] no se pudo actualizar:", error);
    return Response.json({ error: "dbError" }, { status: 502 });
  }
  if (data.length === 0) {
    return Response.json({ error: "notPending" }, { status: 409 });
  }

  return Response.json({
    ok: true,
    dirtLevel,
    totalCents,
    previousTotalCents: booking.total_cents,
  });
}
