"use client";

import { useTranslations } from "next-intl";
import { DIRT_LEVEL } from "@/config/pricing.config";
import { useBooking } from "@/components/booking/store";
import StepShell from "@/components/booking/StepShell";

/**
 * "Del 1 al 10, ¿qué tan sucio está el lugar?"
 *
 * No es una curiosidad: de este número sale un recargo real (ver DIRT_BANDS
 * en pricing.config.ts), así que el cliente tiene que ver en el mismo
 * momento qué significa el número que eligió y qué le cuesta. Por eso la
 * descripción del tramo y el recargo se pintan juntos, debajo del control,
 * y cambian a la vez que el número.
 *
 * El control es un `<input type="range">` nativo a propósito: en un teléfono
 * se arrastra con el pulgar sin apuntar, funciona con teclado y con lector
 * de pantalla sin que haya que reimplementar nada, y es lo que ya entiende
 * cualquiera que haya usado un móvil. Los once botones que serían la
 * alternativa no caben legibles en una pantalla angosta.
 *
 * El `aria-valuetext` es lo que hace que un lector de pantalla diga
 * "7, grasa acumulada…" en vez de un "7" suelto, que no significa nada.
 */
export default function DirtStep() {
  const t = useTranslations("booking.dirt");
  const { state, dispatch, price } = useBooking();

  const nivel = state.dirtLevel;
  const banda = price?.dirtBand ?? "uso_diario";
  const recargo = price?.dirtRate ?? 0;
  const descripcion = t(`bands.${banda}`);

  return (
    <StepShell title={t("title")} subtitle={t("subtitle")} role="group">
      <div className="rounded-lg border-2 border-border bg-surface p-6">
        <div className="flex items-baseline justify-between gap-4">
          <span
            aria-hidden
            className="text-h1 font-black tabular-nums leading-none text-accent"
          >
            {nivel}
          </span>
          <span className="text-small font-semibold text-text-muted">
            {recargo > 0
              ? t("surcharge", { percent: Math.round(recargo * 100) })
              : t("noSurcharge")}
          </span>
        </div>

        <input
          type="range"
          min={DIRT_LEVEL.min}
          max={DIRT_LEVEL.max}
          step={1}
          value={nivel}
          onChange={(e) =>
            dispatch({ type: "setDirt", value: Number(e.currentTarget.value) })
          }
          aria-label={t("title")}
          aria-valuetext={`${nivel} — ${descripcion}`}
          className="mt-5 h-11 w-full cursor-pointer accent-[var(--brand-accent)]"
        />

        <div
          aria-hidden
          className="flex justify-between text-tiny font-semibold text-text-faint"
        >
          <span>{DIRT_LEVEL.min}</span>
          <span>{DIRT_LEVEL.max}</span>
        </div>

        {/* `aria-live` para que al mover el control se anuncie la descripción
            nueva: sin esto, quien no ve la pantalla solo oye el número. */}
        <p aria-live="polite" className="mt-4 text-body leading-relaxed text-text">
          {descripcion}
        </p>
      </div>

      {price?.warnPhotos && (
        <p className="rounded-lg border-2 border-accent bg-bg-alt p-4 text-small leading-relaxed text-text">
          {t("photoNotice")}
        </p>
      )}
    </StepShell>
  );
}
