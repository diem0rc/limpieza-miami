import { isAuthorizedCleaner, isCleanerPinConfigured } from "@/lib/cleaner-auth";
import { getSupabaseAdmin } from "@/lib/supabase";

export const runtime = "nodejs";

/**
 * La limpiadora marca el trabajo como hecho.
 *
 * Hace exactamente lo mismo que el botón del panel del negocio
 * (`/api/admin/bookings/[id]/complete`): el mismo `update` con el mismo
 * guardián `.eq("status", "reservado")`. Lo único distinto es quién puede
 * llamarlo.
 *
 * Son dos rutas y no una compartida porque la autorización es lo que
 * distingue a una de otra, y tenerlas separadas hace imposible que un cambio
 * futuro en la del panel le abra la puerta a la del PIN por descuido.
 *
 * Esto NO cobra nada. Sigue siendo el dueño quien genera y manda el link de
 * pago desde su panel, después de ver que el trabajo está marcado. Esa
 * decisión no cambia: el sistema no tiene forma de saber por sí solo si el
 * trabajo quedó bien.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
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

  const { id } = await params;

  const { data, error } = await supabase
    .from("bookings")
    .update({ status: "completado" })
    .eq("id", id)
    .eq("status", "reservado")
    .select("id");

  if (error) {
    console.error("[cleaner/complete] no se pudo actualizar:", error);
    return Response.json({ error: "dbError" }, { status: 502 });
  }
  if (data.length === 0) {
    return Response.json({ error: "notPending" }, { status: 409 });
  }

  return Response.json({ ok: true });
}
