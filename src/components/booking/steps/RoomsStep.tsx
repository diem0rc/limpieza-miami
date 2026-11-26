"use client";

import { useTranslations } from "next-intl";
import { BATH_SURCHARGE_FOR } from "@/config/pricing.config";
import {
  ROOM_LIMITS,
  useBooking,
  type RoomField,
} from "@/components/booking/store";
import Counter from "@/components/booking/Counter";
import StepShell from "@/components/booking/StepShell";

/**
 * Los baños.
 *
 * Antes este paso tenía TRES contadores (habitaciones, baños completos,
 * medios baños) y su propio subtítulo admitía que ninguno cambiaba el
 * precio. Era el bug que reportó el negocio: el cliente movía los números y
 * el total no se inmutaba.
 *
 * El contador de habitaciones se quitó porque duplicaba —y contradecía— la
 * tarjeta de tamaño del paso anterior, que es la que de verdad fija el
 * precio. Las habitaciones se siguen guardando en la reserva, derivadas de
 * ese tramo (ver `BEDROOMS_BY_TIER` en store.tsx).
 *
 * Los baños sí entran ahora en el cálculo: el primero va incluido en la
 * tabla y cada uno de más suma (BATH_SURCHARGE). En los servicios donde
 * todavía no suman, el subtítulo lo dice en vez de prometer lo contrario.
 */
const FIELDS: RoomField[] = ["fullBaths", "halfBaths"];

export default function RoomsStep() {
  const t = useTranslations("booking.rooms");
  const { state, dispatch } = useBooking();

  const afectaPrecio =
    !!state.serviceType && BATH_SURCHARGE_FOR.includes(state.serviceType);

  return (
    <StepShell
      title={t("title")}
      subtitle={afectaPrecio ? t("subtitle") : t("subtitleNoPrice")}
      role="group"
    >
      {FIELDS.map((field) => (
        <Counter
          key={field}
          label={t(field)}
          value={state[field]}
          min={ROOM_LIMITS[field].min}
          max={ROOM_LIMITS[field].max}
          onChange={(delta) => dispatch({ type: "setRoom", field, delta })}
          decreaseLabel={t("decrease")}
          increaseLabel={t("increase")}
        />
      ))}
    </StepShell>
  );
}
