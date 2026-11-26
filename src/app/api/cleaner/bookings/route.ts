import { isAuthorizedCleaner, isCleanerPinConfigured } from "@/lib/cleaner-auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { businessToday } from "@/lib/timezone";

export const runtime = "nodejs";

/**
 * Los trabajos pendientes, para la limpiadora.
 *
 * Esta ruta es deliberadamente POBRE en datos. El `select` de abajo es la
 * lista completa de lo que la limpiadora puede ver, y no incluye el correo
 * del cliente, ni el link de pago, ni las notas internas, ni nada de las
 * reservas ya cobradas. Si mañana hace falta un dato más, se añade acá a
 * conciencia; lo que no se puede es mandar la fila entera y filtrar en el
 * navegador, porque entonces el dato viaja igual.
 *
 * Solo salen las reservas en estado `reservado` (lo que todavía no se ha
 * hecho) y solo desde hoy: el histórico del negocio no es asunto de esta
 * pantalla.
 */
export async function GET(request: Request) {
  if (!isCleanerPinConfigured()) {
    return Response.json({ error: "notConfigured" }, { status: 503 });
  }
  if (!isAuthorizedCleaner(request)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return Response.json({ error: "notConfigured" }, { status: 503 });
  }

  // "Hoy" en la zona del negocio, no en la del servidor: en Vercel corre en
  // UTC, y pasadas las 7 de la tarde en Miami ya sería mañana allí — el
  // trabajo de esta tarde desaparecería de la lista.
  const desde = businessToday();

  const { data, error } = await supabase
    .from("bookings")
    .select(
      "id, service_type, when_label, date, time, contact_name, contact_phone, contact_address, contact_notes, bedrooms, full_baths, half_baths, dirt_level, base_cents, total_cents",
    )
    .eq("status", "reservado")
    .gte("date", desde)
    .order("date", { ascending: true })
    .order("time", { ascending: true });

  if (error) {
    console.error("[cleaner/bookings] no se pudieron listar:", error);
    return Response.json({ error: "dbError" }, { status: 502 });
  }

  return Response.json({ bookings: data ?? [] });
}
