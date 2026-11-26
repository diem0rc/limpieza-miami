-- Fase 8: nivel de suciedad y precios de plan recurrente.
--
-- Este archivo es el que se corrió a mano en el SQL Editor del dashboard de
-- Supabase, igual que el de la fase 7. Está acá para que el esquema de las
-- columnas nuevas quede versionado con su porqué, no para que lo ejecute
-- ningún proceso automático.
--
-- Las tres columnas van NULLABLE a propósito. Las reservas que ya existían
-- cuando esto se corrió se quedan sin ellas, y eso es exactamente lo que se
-- quería: su `total_cents` no se toca y su precio no puede moverse nunca.
-- Es la regla del negocio — "las dos clientas a $156 no deben cambiar" — y
-- está sostenida por el esquema, no por la buena memoria de nadie.

alter table public.bookings
  add column if not exists dirt_level smallint
    check (dirt_level is null or dirt_level between 1 and 10),
  add column if not exists base_cents integer
    check (base_cents is null or base_cents > 0),
  add column if not exists recurring_cents integer
    check (recurring_cents is null or recurring_cents > 0);

comment on column public.bookings.dirt_level is
  'Qué tan sucio estaba el lugar, 1-10, como lo declaró el cliente. La '
  'limpiadora puede corregirlo desde /trabajo antes de marcar completado.';

comment on column public.bookings.base_cents is
  'Total en centavos ANTES del recargo por suciedad, ya con la promoción '
  'aplicada. Es lo que permite recalcular el total al corregir dirt_level '
  'sin volver a pasar por el motor de precios: '
  'total_cents = base_cents * (1 + recargo del tramo). Sin esto, una subida '
  'de tarifas posterior movería el precio de una reserva ya hecha.';

comment on column public.bookings.recurring_cents is
  'Lo que costará cada visita siguiente de un plan (la primera es profunda '
  'y va en total_cents). Null en las reservas de una sola vez. Hoy nadie lo '
  'cobra solo: el sistema no agenda visitas repetidas, se guarda para que '
  'el negocio sepa a cuánto va la próxima sin recalcular nada a mano.';
