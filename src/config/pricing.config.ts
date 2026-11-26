/**
 * pricing.config.ts
 *
 * ÚNICA FUENTE DE VERDAD PARA TODOS LOS PRECIOS.
 *
 * Para cambiar cualquier precio, edita SOLO este archivo.
 * Ningún componente de UI debe contener números de precio.
 *
 * Todos los valores están en dólares (USD).
 */

// ─────────────────────────────────────────────────────────────
// TIPOS
// ─────────────────────────────────────────────────────────────

export type ServiceType =
  | 'residencial'
  | 'airbnb'
  | 'mudanza'
  | 'comercial'
  | 'postconstruccion';

export type SizeTier = 'studio_1' | 'hab_2' | 'hab_3' | 'hab_4' | 'hab_5';

export type SqftTier = 'sqft_0_1500' | 'sqft_1501_3000' | 'sqft_3001_5000' | 'sqft_5000_plus';

export type CleaningLevel = 'estandar' | 'profunda';

export type PetsOption = 'none' | 'one' | 'multiple';

export type Frequency = 'once' | 'weekly' | 'biweekly' | 'monthly';

/** Identificador de cada tramo de suciedad. Ver DIRT_BANDS. */
export type DirtBandId = 'ordenado' | 'uso_diario' | 'acumulado' | 'fuerte';

export type AddonId =
  | 'refrigerador'
  | 'horno'
  | 'ventanas'
  | 'lavanderia'
  | 'gabinetes'
  | 'zocalos'
  | 'organizacion_1h'
  | 'organizacion_2h'
  | 'organizacion_3h'
  | 'sabanas'
  | 'amenities';

// ─────────────────────────────────────────────────────────────
// REGLAS GLOBALES
// ─────────────────────────────────────────────────────────────

export const GLOBAL_MINIMUM = 90;    // ningún trabajo baja de aquí
export const DEPOSIT_AMOUNT = 0;     // no se cobra nada al reservar

/**
 * PROMOCIÓN DE LANZAMIENTO.
 *
 * Todas las tablas de este archivo son PRECIOS DE LISTA. El cliente paga
 * lista × (1 − PROMO_DISCOUNT), y la lista es el número tachado que se
 * muestra al lado en el sitio.
 *
 * Que sea un 20% exacto no es decorativo: la insignia del hero anuncia
 * "−20%" (ver PrimaryCtaWithDiscount.tsx y la clave `discountBadge`). Si este
 * número cambia, esos textos cambian con él.
 *
 * Y el precio tachado tiene que ser un precio de lista DE VERDAD — lo que se
 * cobraría el día que esto se ponga en 0 —, no un número inflado para que el
 * descuento parezca mayor. Un "precio anterior" que nunca se cobró es
 * publicidad engañosa (FTC, 16 CFR Part 233), el mismo criterio con el que
 * está montado el sistema de reseñas.
 *
 * Para terminar la promoción: poner 0 acá y quitar la insignia del hero. Los
 * precios de lista pasan a ser los precios reales y nada más cambia.
 */
export const PROMO_DISCOUNT = 0.20;

/**
 * A qué servicios alcanza la promoción.
 *
 * Son exactamente los mismos que antes llevaban el descuento de "una sola
 * vez", y eso no es casualidad: así mudanza y post-construcción siguen
 * cobrando lo de siempre. Esos dos nunca han tenido descuento, y meterles
 * uno ahora sería bajarles el precio un 20% sin que nadie lo decidiera.
 */
export const PROMO_FOR: ServiceType[] = ['residencial', 'airbnb', 'comercial'];

// ─────────────────────────────────────────────────────────────
// PRECIOS BASE — RESIDENCIAL / AIRBNB / MUDANZA
// ─────────────────────────────────────────────────────────────

export const BASE_PRICES: Record<string, Record<SizeTier, number>> = {
  // Residencial, limpieza estándar.
  //
  // PRECIO DE LISTA e INCLUYE UN BAÑO COMPLETO. Cada baño de más suma aparte
  // (ver BATH_SURCHARGE): es lo que hace que cambiar los baños cambie el
  // precio, que antes no pasaba.
  //
  // El ancla del negocio es el apartamento de 2 habitaciones y 2 baños:
  // (235 + 40) × 0.8 = $220 que paga el cliente.
  residencial_estandar: {
    studio_1: 193,
    hab_2: 235,
    hab_3: 320,
    hab_4: 419,
    hab_5: 518,
  },

  // Residencial, limpieza profunda. Misma relación con la estándar en todos
  // los tamaños: ×1.145 ($220 → $252 en el 2x2).
  residencial_profunda: {
    studio_1: 220,
    hab_2: 269,
    hab_3: 367,
    hab_4: 479,
    hab_5: 593,
  },

  // Mudanza (entrada/salida) — siempre profunda, sin nivel a elegir
  mudanza: {
    studio_1: 225,
    hab_2: 290,
    hab_3: 375,
    hab_4: 480,
    hab_5: 585,
  },

  // Airbnb — rotación entre huéspedes
  airbnb: {
    studio_1: 120,
    hab_2: 145,
    hab_3: 185,
    hab_4: 230,
    hab_5: 275,
  },
};

// ─────────────────────────────────────────────────────────────
// PRECIOS POR PIE CUADRADO — COMERCIAL / POST-CONSTRUCCIÓN
// ─────────────────────────────────────────────────────────────

export const SQFT_PRICING = {
  comercial: {
    estandar: 0.15,   // por sqft
    profunda: 0.22,   // por sqft
    minimum: 200,
  },
  postconstruccion: {
    rate: 0.35,       // por sqft (siempre profunda)
    minimum: 350,
  },
};

/** Punto medio usado para calcular el precio de cada tramo de sqft */
export const SQFT_TIER_MIDPOINT: Record<SqftTier, number> = {
  sqft_0_1500: 1000,
  sqft_1501_3000: 2250,
  sqft_3001_5000: 4000,
  sqft_5000_plus: 6000,
};

// ─────────────────────────────────────────────────────────────
// RECARGO POR BAÑOS
// ─────────────────────────────────────────────────────────────

/**
 * Lo que suma cada baño POR ENCIMA del primero, que ya va en la tabla.
 *
 * Precios de lista, como todo acá. Un baño completo son unos 30-40 minutos
 * de trabajo real; un medio baño, la mitad. La profunda cuesta más por la
 * misma relación ×1.145 que el resto de la tabla, para que el cociente
 * profunda/estándar no se tuerza en los lugares con muchos baños.
 */
export const BATH_SURCHARGE: Record<CleaningLevel, { full: number; half: number }> = {
  estandar: { full: 40, half: 20 },
  profunda: { full: 46, half: 23 },
};

/**
 * Servicios donde los baños suman.
 *
 * Hoy solo residencial: las tarifas de Airbnb y mudanza están pendientes de
 * revisar con el negocio, y meterles un recargo nuevo las cambiaría sin que
 * nadie lo haya aprobado. Cuando se aprueben, basta con añadirlos acá.
 */
export const BATH_SURCHARGE_FOR: ServiceType[] = ['residencial'];

// ─────────────────────────────────────────────────────────────
// NIVEL DE SUCIEDAD
// ─────────────────────────────────────────────────────────────

/**
 * "Del 1 al 10, ¿qué tan sucio está el lugar?"
 *
 * Los cuatro tramos llevan JUNTOS su descripción y su recargo, en un solo
 * sitio: si mañana el negocio decide que el 7 ya no lleva recargo, se mueve
 * un número acá y la descripción que ve el cliente sigue cuadrando con lo
 * que se le cobra. Separarlos en dos tablas es como se desincronizan.
 *
 * `upTo` es el tope del tramo, y los tramos se leen en orden.
 */
export const DIRT_BANDS: {
  id: DirtBandId;
  upTo: number;
  surcharge: number;
  /** Avisar de que se pedirán fotos antes de ir. */
  warnPhotos?: true;
}[] = [
  { id: 'ordenado', upTo: 3, surcharge: 0 },
  { id: 'uso_diario', upTo: 6, surcharge: 0 },
  { id: 'acumulado', upTo: 8, surcharge: 0.20 },
  { id: 'fuerte', upTo: 10, surcharge: 0.40, warnPhotos: true },
];

export const DIRT_LEVEL = {
  min: 1,
  max: 10,
  /** Arranca en el medio: no sugiere nada y no cobra recargo. */
  default: 5,
};

/**
 * Servicios que preguntan por el nivel de suciedad.
 *
 * Solo residencial, por lo mismo que el recargo por baños: en los demás
 * cambiaría una tarifa que el negocio todavía no revisó. Una mudanza o una
 * post-construcción además ya se cotizan asumiendo lo peor.
 */
export const DIRT_LEVEL_FOR: ServiceType[] = ['residencial'];

// ─────────────────────────────────────────────────────────────
// RECARGO POR MASCOTAS
// ─────────────────────────────────────────────────────────────

export const PET_SURCHARGE: Record<PetsOption, number> = {
  none: 0,
  one: 25,
  multiple: 40,
};

// ─────────────────────────────────────────────────────────────
// SERVICIOS ADICIONALES
// ─────────────────────────────────────────────────────────────

export interface Addon {
  id: AddonId;
  price: number;
  /** En qué tipos de servicio se ofrece este add-on */
  availableFor: ServiceType[];
  /** Grupo excluyente: solo se puede elegir uno del mismo grupo */
  exclusiveGroup?: string;
}

export const ADDONS: Addon[] = [
  {
    id: 'refrigerador',
    price: 35,
    availableFor: ['residencial', 'mudanza', 'airbnb'],
  },
  {
    id: 'horno',
    price: 35,
    availableFor: ['residencial', 'mudanza', 'airbnb'],
  },
  {
    id: 'ventanas',
    price: 28,
    availableFor: ['residencial', 'mudanza', 'airbnb', 'comercial', 'postconstruccion'],
  },
  {
    id: 'lavanderia',
    price: 30,
    availableFor: ['residencial', 'airbnb'],
  },
  {
    id: 'gabinetes',
    price: 35,
    availableFor: ['residencial', 'mudanza'],
  },
  {
    id: 'zocalos',
    price: 40,
    availableFor: ['residencial', 'comercial'],
  },
  {
    id: 'organizacion_1h',
    price: 30,
    availableFor: ['residencial'],
    exclusiveGroup: 'organizacion',
  },
  {
    id: 'organizacion_2h',
    price: 60,
    availableFor: ['residencial'],
    exclusiveGroup: 'organizacion',
  },
  {
    id: 'organizacion_3h',
    price: 90,
    availableFor: ['residencial'],
    exclusiveGroup: 'organizacion',
  },
  {
    id: 'sabanas',
    price: 15,
    availableFor: ['airbnb'],
  },
  {
    id: 'amenities',
    price: 20,
    availableFor: ['airbnb'],
  },
];

// ─────────────────────────────────────────────────────────────
// DESCUENTOS POR FRECUENCIA
// ─────────────────────────────────────────────────────────────

/**
 * Descuento por comprometerse a un plan. Se aplica DESPUÉS de la promoción
 * de lanzamiento, y solo a las VISITAS SIGUIENTES — la primera visita de un
 * plan es una limpieza profunda y va a precio completo.
 *
 * `once` es 0 porque "una sola vez" no es ningún compromiso: el 20% que ve
 * ese cliente es la promoción (PROMO_DISCOUNT), no un descuento por
 * frecuencia. Tenerlos separados es lo que permite terminar la promoción
 * tocando un solo número sin recalcular esta escalera.
 *
 * La escalera premia al cliente recurrente: cuanto más seguido, más descuento.
 */
export const FREQUENCY_DISCOUNT: Record<Frequency, number> = {
  once: 0,
  weekly: 0.20,     // −20% → $176 en el 2x2
  biweekly: 0.15,   // −15% → $187
  monthly: 0.10,    // −10% → $198
};

/** Frecuencia recurrente solo disponible en estos servicios */
export const FREQUENCY_AVAILABLE_FOR: ServiceType[] = [
  'residencial',
  'airbnb',
  'comercial',
];

// ─────────────────────────────────────────────────────────────
// REGLAS DE FLUJO (qué pasos aplican a qué servicio)
// ─────────────────────────────────────────────────────────────

export const FLOW_RULES = {
  /** Servicios que usan habitaciones; el resto usa sqft */
  usesBedroomTiers: ['residencial', 'airbnb', 'mudanza'] as ServiceType[],

  /** Servicios donde el cliente elige estándar vs. profunda */
  hasCleaningLevel: ['residencial', 'comercial'] as ServiceType[],

  /** Servicios que preguntan por mascotas */
  asksAboutPets: ['residencial', 'airbnb', 'mudanza'] as ServiceType[],

  /** Servicios que preguntan habitaciones y baños con contadores */
  asksRoomCounts: ['residencial', 'airbnb', 'mudanza'] as ServiceType[],
};

// ─────────────────────────────────────────────────────────────
// POLÍTICA DE RESERVA Y CANCELACIÓN
// ─────────────────────────────────────────────────────────────

export const BOOKING_POLICY = {
  /** Horas mínimas de anticipación para reservar */
  minimumNoticeHours: 12,

  /** Reembolso completo si cancela con esta anticipación o más */
  fullRefundHoursBefore: 24,

  /** Reembolso completo si cancela dentro de esta ventana tras reservar */
  graceWindowMinutes: 60,

  /** Horario de servicio */
  operatingHours: { start: 8, end: 19 },  // 8 AM – 7 PM

  /** Se trabaja fines de semana */
  weekendsAvailable: true,
};
