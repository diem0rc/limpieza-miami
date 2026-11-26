"use client";

import { useLocale, useTranslations } from "next-intl";
import { FREQUENCY_DISCOUNT } from "@/config/pricing.config";
import { calculatePrice } from "@/config/pricing";
import { FREQUENCIES } from "@/lib/booking-options";
import { formatMoney } from "@/lib/format";
import { selectionOf, useBooking } from "@/components/booking/store";
import OptionCard from "@/components/booking/OptionCard";
import StepShell from "@/components/booking/StepShell";

/**
 * Cada tarjeta muestra el precio REAL de esa frecuencia, recalculado con
 * `calculatePrice()` sobre una selección hipotética idéntica salvo la
 * frecuencia. Nunca a mano: es el mismo camino que usa el servidor para
 * cobrar, así que no puede divergir ni un centavo.
 *
 * Un plan son DOS cifras, no una, y las dos tienen que verse antes de
 * elegir: la primera visita es una limpieza profunda a precio completo y las
 * siguientes son de mantenimiento con el descuento del plan. Enseñar solo la
 * barata sería vender algo que no es.
 */
export default function FrequencyStep() {
  const t = useTranslations("booking.frequency");
  const locale = useLocale();
  const { state, dispatch } = useBooking();

  const baseSelection = selectionOf(state);
  const money = (n: number) => formatMoney(n, locale);

  return (
    <StepShell title={t("title")} subtitle={t("subtitle")} role="radiogroup">
      {FREQUENCIES.map((option) => {
        const rate = FREQUENCY_DISCOUNT[option];
        const p = baseSelection
          ? calculatePrice({ ...baseSelection, frequency: option })
          : null;

        return (
          <OptionCard
            key={option}
            selected={state.frequency === option}
            onSelect={() => dispatch({ type: "setFrequency", value: option })}
            title={t(option)}
            description={rate > 0 ? t("firstVisitNote") : undefined}
            meta={rate > 0 ? t("discount", { percent: Math.round(rate * 100) }) : undefined}
          >
            {p && (
              <span className="mt-2 block">
                <span className="flex items-baseline gap-2 tabular-nums">
                  {/* Tachar solo si de verdad se paga menos: el mínimo global
                      puede absorber el descuento entero en un trabajo
                      pequeño, y un precio tachado igual o menor al real se
                      lee al revés. */}
                  {p.total < p.listTotal && (
                    <span className="text-small text-text-faint line-through">
                      {money(p.listTotal)}
                    </span>
                  )}
                  <span className="text-body font-bold text-accent">
                    {money(p.total)}
                  </span>
                  {p.recurringTotal !== null && (
                    <span className="text-small text-text-muted">
                      {t("firstVisitLabel")}
                    </span>
                  )}
                </span>

                {p.recurringTotal !== null && (
                  <span className="mt-1 block text-small text-text-muted tabular-nums">
                    {t("thenEachVisit", { amount: money(p.recurringTotal) })}
                  </span>
                )}
              </span>
            )}
          </OptionCard>
        );
      })}
    </StepShell>
  );
}
