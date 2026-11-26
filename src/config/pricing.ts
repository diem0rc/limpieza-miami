/**
 * pricing.ts
 *
 * Motor de cálculo de precios. Funciones puras, sin UI.
 *
 * NO EDITAR PRECIOS AQUÍ. Todos los números viven en pricing.config.ts
 * Este archivo solo contiene la lógica que los combina.
 */

import {
  ADDONS,
  BASE_PRICES,
  BATH_SURCHARGE,
  BATH_SURCHARGE_FOR,
  DEPOSIT_AMOUNT,
  DIRT_BANDS,
  DIRT_LEVEL,
  DIRT_LEVEL_FOR,
  FLOW_RULES,
  FREQUENCY_AVAILABLE_FOR,
  FREQUENCY_DISCOUNT,
  GLOBAL_MINIMUM,
  PET_SURCHARGE,
  PROMO_DISCOUNT,
  PROMO_FOR,
  SQFT_PRICING,
  SQFT_TIER_MIDPOINT,
  type AddonId,
  type CleaningLevel,
  type DirtBandId,
  type Frequency,
  type PetsOption,
  type ServiceType,
  type SizeTier,
  type SqftTier,
} from './pricing.config';

// ─────────────────────────────────────────────────────────────
// ENTRADA / SALIDA
// ─────────────────────────────────────────────────────────────

export interface BookingSelection {
  serviceType: ServiceType;
  sizeTier?: SizeTier;
  sqftTier?: SqftTier;
  cleaningLevel?: CleaningLevel;
  /** Baños completos. El primero ya va en la tabla; los demás suman. */
  fullBaths?: number;
  halfBaths?: number;
  /** 1–10. Ver DIRT_BANDS en pricing.config.ts. */
  dirtLevel?: number;
  pets?: PetsOption;
  addons?: AddonId[];
  frequency?: Frequency;
}

/**
 * Todo lo que necesita la UI para explicar un precio.
 *
 * Dos ideas gobiernan esta forma:
 *
 * 1. **Las tablas son precios de LISTA.** Lo que paga el cliente es la lista
 *    menos la promoción. Por eso hay dos cifras en cada visita: `listTotal`
 *    (el número tachado) y `total` (lo que paga).
 * 2. **Un plan son dos precios distintos**, no uno. La primera visita es una
 *    limpieza profunda a precio completo; las siguientes son de
 *    mantenimiento y llevan el descuento del plan. `recurringTotal` es null
 *    cuando no hay plan.
 */
export interface PriceBreakdown {
  // ── Componentes, todos a precio de lista ──────────────────────
  basePrice: number;
  bathSurcharge: number;
  petSurcharge: number;
  addonTotal: number;
  addonDetail: { id: AddonId; price: number }[];
  /** Suma de los anteriores, antes de suciedad y de cualquier descuento. */
  listSubtotal: number;

  // ── Modificadores ─────────────────────────────────────────────
  promoRate: number;
  dirtLevel: number;
  dirtBand: DirtBandId | null;
  dirtRate: number;
  /** El tramo elegido exige confirmar con fotos antes de ir. */
  warnPhotos: boolean;
  /** Descuento del plan. Solo afecta a las visitas SIGUIENTES. */
  discountRate: number;

  // ── Resultados, redondeados al dólar ──────────────────────────
  /** Precio tachado de la visita que se cobra ahora. */
  listTotal: number;
  /** Lo que paga el cliente ahora (primera visita, si hay plan). */
  total: number;
  /** En un plan, la primera visita es profunda aunque pidiera estándar. */
  firstVisitIsDeep: boolean;
  /** Cada visita siguiente de un plan. Null si es "una sola vez". */
  recurringTotal: number | null;
  recurringListTotal: number | null;

  minimumApplied: boolean;
  deposit: number;
  balanceDue: number;
}

// ─────────────────────────────────────────────────────────────
// PRECIO BASE
// ─────────────────────────────────────────────────────────────

function getBasePrice(sel: BookingSelection, level: CleaningLevel): number {
  const { serviceType, sizeTier, sqftTier } = sel;

  // Servicios por habitaciones
  if (FLOW_RULES.usesBedroomTiers.includes(serviceType)) {
    if (!sizeTier) return 0;

    if (serviceType === 'residencial') {
      return BASE_PRICES[`residencial_${level}`][sizeTier];
    }

    return BASE_PRICES[serviceType][sizeTier];
  }

  // Servicios por pie cuadrado
  if (!sqftTier) return 0;
  const sqft = SQFT_TIER_MIDPOINT[sqftTier];

  if (serviceType === 'comercial') {
    const rate = SQFT_PRICING.comercial[level];
    return Math.max(sqft * rate, SQFT_PRICING.comercial.minimum);
  }

  if (serviceType === 'postconstruccion') {
    const rate = SQFT_PRICING.postconstruccion.rate;
    return Math.max(sqft * rate, SQFT_PRICING.postconstruccion.minimum);
  }

  return 0;
}

// ─────────────────────────────────────────────────────────────
// ADD-ONS
// ─────────────────────────────────────────────────────────────

/** Add-ons disponibles para un tipo de servicio (para renderizar el paso 6) */
export function getAvailableAddons(serviceType: ServiceType) {
  return ADDONS.filter((a) => a.availableFor.includes(serviceType));
}

function getAddonDetail(serviceType: ServiceType, selected: AddonId[] = []) {
  const available = getAvailableAddons(serviceType);
  const seenGroups = new Set<string>();

  return selected.reduce<{ id: AddonId; price: number }[]>((acc, id) => {
    const addon = available.find((a) => a.id === id);
    if (!addon) return acc;

    // Respetar grupos excluyentes (ej. solo una opción de organización)
    if (addon.exclusiveGroup) {
      if (seenGroups.has(addon.exclusiveGroup)) return acc;
      seenGroups.add(addon.exclusiveGroup);
    }

    acc.push({ id: addon.id, price: addon.price });
    return acc;
  }, []);
}

// ─────────────────────────────────────────────────────────────
// CÁLCULO PRINCIPAL
// ─────────────────────────────────────────────────────────────

/**
 * Lo que suman los baños por encima del primero.
 *
 * El primer baño completo ya está dentro de la tabla, así que solo cuenta a
 * partir del segundo. `Math.max(0, …)` cubre el caso raro de un lugar
 * declarado con cero baños: nunca resta.
 */
function getBathSurcharge(sel: BookingSelection, level: CleaningLevel): number {
  if (!BATH_SURCHARGE_FOR.includes(sel.serviceType)) return 0;

  const tarifa = BATH_SURCHARGE[level];
  const extraFull = Math.max(0, (sel.fullBaths ?? 1) - 1);
  const halfs = Math.max(0, sel.halfBaths ?? 0);

  return extraFull * tarifa.full + halfs * tarifa.half;
}

/** El tramo de suciedad al que pertenece un nivel, o null si no aplica. */
export function getDirtBand(sel: BookingSelection) {
  if (!DIRT_LEVEL_FOR.includes(sel.serviceType)) return null;

  const nivel = clampDirt(sel.dirtLevel);
  return DIRT_BANDS.find((b) => nivel <= b.upTo) ?? null;
}

export function clampDirt(value: number | undefined): number {
  const n = Math.round(value ?? DIRT_LEVEL.default);
  if (!Number.isFinite(n)) return DIRT_LEVEL.default;
  return Math.min(DIRT_LEVEL.max, Math.max(DIRT_LEVEL.min, n));
}

export function calculatePrice(sel: BookingSelection): PriceBreakdown {
  const frequencyAllowed = FREQUENCY_AVAILABLE_FOR.includes(sel.serviceType);
  const frequency: Frequency = frequencyAllowed ? (sel.frequency ?? 'once') : 'once';
  const isPlan = frequency !== 'once';

  // En un plan, la PRIMERA visita siempre es profunda: un lugar que nunca se
  // ha limpiado a fondo no se puede mantener con una estándar. Las visitas
  // siguientes son de mantenimiento, y esas sí van a estándar.
  const firstLevel: CleaningLevel = isPlan
    ? 'profunda'
    : (sel.cleaningLevel ?? 'estandar');

  const petSurcharge = FLOW_RULES.asksAboutPets.includes(sel.serviceType)
    ? PET_SURCHARGE[sel.pets ?? 'none']
    : 0;

  const addonDetail = getAddonDetail(sel.serviceType, sel.addons);
  const addonTotal = addonDetail.reduce((sum, a) => sum + a.price, 0);

  /** Precio de lista de una visita completa al nivel que se le pase. */
  const subtotalAt = (level: CleaningLevel) =>
    getBasePrice(sel, level) + getBathSurcharge(sel, level) + petSurcharge + addonTotal;

  const basePrice = getBasePrice(sel, firstLevel);
  const bathSurcharge = getBathSurcharge(sel, firstLevel);
  const listSubtotal = subtotalAt(firstLevel);

  // El recargo por suciedad se aplica a la visita que de verdad se enfrenta
  // a la suciedad: la única, o la primera del plan. Nunca a las de
  // mantenimiento, que por definición llegan a un lugar ya limpiado.
  const band = getDirtBand(sel);
  const dirtRate = band?.surcharge ?? 0;

  const promoRate = PROMO_FOR.includes(sel.serviceType) ? PROMO_DISCOUNT : 0;

  const listTotal = listSubtotal * (1 + dirtRate);
  const afterPromo = listTotal * (1 - promoRate);
  const total = Math.max(afterPromo, GLOBAL_MINIMUM);

  // Visitas siguientes: estándar, sin suciedad, con el descuento del plan.
  const discountRate = FREQUENCY_DISCOUNT[frequency];
  let recurringTotal: number | null = null;
  let recurringListTotal: number | null = null;

  if (isPlan) {
    const recSubtotal = subtotalAt('estandar');
    const recAfter = recSubtotal * (1 - promoRate) * (1 - discountRate);
    recurringListTotal = dollars(recSubtotal);
    recurringTotal = dollars(Math.max(recAfter, GLOBAL_MINIMUM));
  }

  return {
    basePrice: round(basePrice),
    bathSurcharge: round(bathSurcharge),
    petSurcharge: round(petSurcharge),
    addonTotal: round(addonTotal),
    addonDetail,
    listSubtotal: round(listSubtotal),

    promoRate,
    dirtLevel: clampDirt(sel.dirtLevel),
    dirtBand: band?.id ?? null,
    dirtRate,
    warnPhotos: band?.warnPhotos === true,
    discountRate,

    listTotal: dollars(listTotal),
    total: dollars(total),
    firstVisitIsDeep: isPlan,
    recurringTotal,
    recurringListTotal,

    minimumApplied: afterPromo < GLOBAL_MINIMUM,
    deposit: DEPOSIT_AMOUNT,
    balanceDue: dollars(total) - DEPOSIT_AMOUNT,
  };
}

/**
 * El precio con promoción de una cifra de lista, para las tablas públicas.
 *
 * Existe para que ninguna página tenga que escribir `× 0.8` a mano: el
 * porcentaje vive en un solo sitio y las tablas lo leen de acá.
 */
export function promoPrice(list: number, serviceType: ServiceType = 'residencial'): number {
  const rate = PROMO_FOR.includes(serviceType) ? PROMO_DISCOUNT : 0;
  return dollars(list * (1 - rate));
}

/** Para los componentes del desglose: dos decimales, como siempre. */
function round(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Para cualquier cifra que se cobre: AL DÓLAR ENTERO.
 *
 * Decisión del negocio: los totales con centavos ($214,40) se leían como un
 * error de cálculo. El redondeo pasa una sola vez, al final, sobre el número
 * ya compuesto — redondear cada pieza por separado haría que la suma de las
 * líneas del desglose no cuadrara con el total.
 */
function dollars(n: number): number {
  return Math.round(n);
}

// ─────────────────────────────────────────────────────────────
// PASOS DEL FLUJO
// ─────────────────────────────────────────────────────────────

export type StepId =
  | 'service'
  | 'size'
  | 'rooms'
  | 'level'
  | 'dirt'
  | 'pets'
  | 'addons'
  | 'frequency'
  | 'schedule'
  | 'contact'
  | 'payment';

/**
 * Devuelve los pasos que aplican a un tipo de servicio.
 * La UI usa esto para saber cuántos pasos mostrar ("Paso 3 de 8")
 * y cuál sigue después de cada uno.
 */
export function getStepsFor(serviceType: ServiceType): StepId[] {
  const steps: StepId[] = ['service', 'size'];

  if (FLOW_RULES.asksRoomCounts.includes(serviceType)) steps.push('rooms');
  if (FLOW_RULES.hasCleaningLevel.includes(serviceType)) steps.push('level');
  if (DIRT_LEVEL_FOR.includes(serviceType)) steps.push('dirt');
  if (FLOW_RULES.asksAboutPets.includes(serviceType)) steps.push('pets');

  steps.push('addons');

  if (FREQUENCY_AVAILABLE_FOR.includes(serviceType)) steps.push('frequency');

  steps.push('schedule', 'contact', 'payment');
  return steps;
}
