"use client";

import { useLocale, useTranslations } from "next-intl";
import { formatMoney } from "@/lib/format";
import { useBooking } from "@/components/booking/store";
import Container from "@/components/ui/Container";

/**
 * Barra fija inferior: estimado en vivo + navegación. El estimado aparece
 * desde el paso 2, cuando ya hay un servicio elegido y el número significa
 * algo.
 */
export default function PriceBar({
  onNext,
  onBack,
  nextDisabled,
}: {
  onNext: () => void;
  onBack: () => void;
  nextDisabled: boolean;
}) {
  const t = useTranslations("booking");
  const locale = useLocale();
  const { price, showPrice, isFirst, isLast } = useBooking();

  return (
    <div className="sticky bottom-0 z-40 border-t border-border bg-bg/95 backdrop-blur-md">
      <Container className="py-4">
        {showPrice && price && (
          <div className="mb-3 flex items-baseline justify-between gap-4">
            <span className="text-small text-text-muted">
              {price.recurringTotal !== null
                ? t("estimateFirstVisit")
                : t("estimate")}
            </span>

            {/*
              El precio de lista tachado al lado del que se paga. Solo se
              tacha si de verdad se paga menos: el mínimo global puede
              absorber el descuento en un trabajo pequeño, y un tachado igual
              o menor al precio real se lee al revés.

              Todo el bloque va dentro del mismo `aria-live`: si solo lo
              llevara el total, un lector de pantalla cantaría el número
              nuevo sin decir que hay un precio de lista al lado.
            */}
            <span
              aria-live="polite"
              className="flex items-baseline gap-2 tabular-nums"
            >
              {price.listTotal > price.total && (
                <span className="text-body text-text-faint line-through">
                  {formatMoney(price.listTotal, locale)}
                </span>
              )}
              <span className="text-h2 font-black text-accent">
                {formatMoney(price.total, locale)}
              </span>
            </span>
          </div>
        )}

        <div className="flex gap-3">
          {!isFirst && (
            <button
              type="button"
              onClick={onBack}
              className="h-[var(--brand-button-height)] shrink-0 rounded-pill border border-border-strong bg-surface px-6 text-body font-semibold text-text transition-colors hover:bg-surface-hover"
            >
              {t("back")}
            </button>
          )}

          {!isLast && (
            <button
              type="button"
              onClick={onNext}
              disabled={nextDisabled}
              className="h-[var(--brand-button-height)] flex-1 rounded-pill bg-accent text-body font-semibold text-on-accent transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-45"
            >
              {t("next")}
            </button>
          )}
        </div>
      </Container>
    </div>
  );
}
