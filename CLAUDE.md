# Contexto del proyecto

Sitio de una empresa de limpieza en Miami. **Mobile-first**: la mayoría del
tráfico llega escaneando códigos QR desde el teléfono, así que el móvil es el
caso principal, no una adaptación.

Hechas las fases 1, 2, 4, 5 y 6 (setup, rutas bilingües, configurador de
reserva, cobro con Stripe, reservas en Supabase + Auth real). La fase 3 era
el motor de precios, que vino ya construido.

La marca ya no es placeholder: `brand.config.ts` tiene el nombre, logo y
paleta reales (DiBasilio Maid, celeste/terracota, tema claro) que llegaron a
mitad de proyecto — ver la entrada 10 más abajo. El pago tampoco es el
original: empezó como depósito al reservar + saldo cobrado a una tarjeta
guardada, se rediseñó a "no se cobra nada al reservar, se manda un link de
pago después" (entrada 8), y el registro de esas reservas pasó de un truco
sobre Stripe a una base de datos de verdad en Supabase (entrada 17).

El `README.md` explica la arquitectura y cómo poner en marcha Stripe. Este
archivo es lo otro: las decisiones deliberadas y las trampas, para no volver a
deducirlas ni "arreglar" cosas que están así a propósito.

**El repo se recuperó desde el deployment de Vercel el 2026-09-21**: la
carpeta local original se perdió y no había Git conectado, así que el
historial empieza de cero en un solo commit (`Recuperado desde Vercel`) que
empaqueta el estado completo. Un solo commit no significa proyecto nuevo ni a
medias — el código y este mismo archivo ya traían las 20 entradas de
decisiones de abajo; lo que se perdió fue el historial de commits previo, no
el trabajo. No asumas por el `git log` corto que algo de lo documentado acá
está sin probar.

# Regla dura: la lógica de `src/config/` no se toca; los valores sí

`brand.config.ts`, `pricing.config.ts` y `pricing.ts` los entregó el usuario ya
escritos y probados. La regla nunca fue "no tocar estos archivos jamás" —
es "no reescribir su lógica, ni duplicar sus valores en un componente; cuando
el negocio decide cambiar un precio, un color o una regla, se edita el valor
ahí y el resto del sitio lo refleja solo."

Esto ya pasó de verdad, dos veces, y ambas veces fue lo correcto:
- `pricing.config.ts`: `GLOBAL_MINIMUM` bajó de 165 a 90, `FREQUENCY_DISCOUNT.once`
  subió de 0 a 0.20, y `DEPOSIT_AMOUNT` bajó de 50 a 0 — los tres a pedido
  explícito del usuario, cambiando solo el número.
- `brand.config.ts`: se reemplazó entero cuando llegó la marca real (nombre,
  logo, paleta) — ver la entrada 10 de decisiones. Ya no es idéntico al
  placeholder original ni tiene sentido que lo sea.

`pricing.ts` (el motor: `calculatePrice()`, `getStepsFor()`) estuvo intacto
hasta la fase 8, cuando el negocio pidió tres cosas que ningún valor de
`pricing.config.ts` podía dar: que los baños cambien el precio, un recargo
por nivel de suciedad y que un plan tenga dos precios (primera visita y
visitas siguientes). Eso son dimensiones nuevas, no números nuevos, así que
**se preguntó antes de tocarlo** —que es exactamente lo que esta regla
manda— y el usuario lo aprobó. Ver la entrada 24.
La regla sigue en pie: un cambio de precio, de color o de porcentaje se hace
en el config. Tocar `pricing.ts` solo se justifica cuando hace falta un
CONCEPTO que no existe, y se pregunta antes.

**Lo que nunca se hace** es reescribir la ESTRUCTURA de `pricing.config.ts` o
`brand.config.ts`, ni hardcodear en un componente lo que debería venir de
ahí. Si un cambio pareciera exigir tocar la lógica de `pricing.ts` — no un
valor de `pricing.config.ts` — pregunta antes: eso sí sería nuevo.

# Versiones que no se comportan como esperarías

- **Next.js 16**: el Middleware pasó a llamarse Proxy. El archivo es
  `src/proxy.ts` y exporta `proxy`. No crear `middleware.ts`.
- **Tailwind v4**: no existe `tailwind.config.js`. El tema vive en
  `src/app/globals.css` dentro de `@theme inline`.
- **ESLint / react-hooks**: llamar a `setState` dentro de un `useEffect` es
  **error**, no aviso (`react-hooks/set-state-in-effect`, parte del ruleset
  del React Compiler que trae `eslint-config-next`). Por eso
  `src/lib/useClientNow.ts` usa `useSyncExternalStore` en lugar de un efecto.
  No lo simplifiques a un efecto: el lint lo rechaza y además
  `getServerSnapshot` es lo que evita el desajuste de hidratación con la hora
  del cliente. Mismo patrón en `src/lib/useAdminToken.ts` para leer
  `sessionStorage` sin efecto.
  Dos matices de esta regla que cuesta encontrar leyendo solo el mensaje de
  error (están en `node_modules/eslint-plugin-react-hooks/cjs/*.development.js`,
  función `validateNoSetStateInEffects`, si hace falta volver a mirar):
  - Se dispara aunque el `setState` esté detrás de una función llamada desde
    el efecto (`useEffect(() => { if (x) load(x) }, [x])` cuenta si `load`
    llama a `setState`), no solo cuando está escrito literal en el cuerpo.
  - Hay una vía de escape *documentada en el propio código* y activa por
    defecto (`enableAllowSetStateFromRefsInEffects`): si el `setState` está
    condicionado por un `ref` (`if (!algunRef.current) { algunRef.current =
    true; setState(...) }`), no se marca. Es el patrón que usa
    `AdminBookingsView.tsx` para la carga automática de la primera visita —
    no es un hack, es la forma soportada de decir "esto corre una sola vez".
    Un login nuevo por formulario, en cambio, dispara la carga directo desde
    el `onSubmit` (evento, no efecto), sin necesitar esta vía.
    Matiz encontrado con `IntroAnimation.tsx`: la vía de escape solo
    reconoce una **llamada incondicional** justo después de la guardia —
    `if (ref.current) return; ref.current = true; setState(...)` pasa, pero
    `if (ref.current) return; ref.current = true; if (condición) setState(...)`
    (un `if` extra metido en el cuerpo del efecto) NO pasa, aunque
    funcionalmente sea "lo mismo corriendo una sola vez". La condición tiene
    que vivir DENTRO de una función aparte (`useCallback`) que el efecto
    llama sin condicionales propios — mueve el `if` de dentro del efecto a
    dentro de la función.
  - Las llamadas a `Date.now()` / `Math.random()` cuentan como "impuras" y se
    rechazan si el analizador las ve alcanzables desde el cuerpo de un
    componente (regla `react-hooks/purity`), incluso dentro de una función que
    solo se invoca desde un `onClick`. Si hace falta un valor aleatorio para
    un evento, generarlo dentro del propio `onClick={() => fn(crypto.randomUUID())}`
    en el JSX evita el problema — `crypto.randomUUID()` no está en la lista de
    funciones marcadas como impuras, a diferencia de las otras dos.

# Decisiones deliberadas (no revertir sin preguntar)

1. **`--brand-*` en vez de `--color-*`.** `cssVariables()` de `brand.config.ts`
   emite los colores como `--color-*`, que es justo el namespace que Tailwind v4
   reserva para su paleta. `src/lib/brand-css.ts` los re-prefija para evitar la
   colisión. No es un descuido.

2. **`localeDetection: false`** en `src/i18n/routing.ts`. El español es el
   idioma por defecto por especificación. Con la detección por `Accept-Language`
   activada casi nadie vería español, porque los teléfonos en Miami reportan
   `en-US`. Los angloparlantes tienen el selector en el header.

3. **Segmentos de ruta en español en ambos idiomas** (`/en/reservar`, no
   `/en/book`), para que un mismo QR impreso funcione se abra como se abra.

4. **Stripe Checkout alojado**, no el Payment Element embebido — así se pagan
   los links de `/admin/reservas`. Con tráfico móvil, Checkout da Apple Pay y
   Google Pay sin código extra y ningún dato de tarjeta pasa por nuestro
   servidor.

5. **El servidor recalcula el precio siempre.** `src/lib/booking-payload.ts` es
   una frontera de seguridad, no una validación cosmética: descarta los campos
   que el servicio elegido no admite, de modo que un cliente manipulado no puede
   colar un descuento por frecuencia en post-construcción ni cobrarse
   adicionales de otro servicio. El importe que manda el navegador se ignora.

6. **Los horarios se interpretan en `America/New_York`**
   (`src/lib/timezone.ts`), no en la zona del servidor. En Vercel corre en UTC y
   el margen mínimo de 12 h se desviaría entre 4 y 5 horas.

7. **El número de pasos del configurador lo decide `getStepsFor()`**, nunca la
   UI. Varía según el servicio. No codificar la lista de pasos a mano.

8. **No se cobra nada al reservar; el cobro llega después por un link, y lo
   dispara el equipo a mano — solo cuando el servicio ya se marcó como
   completado.** Esto reemplazó un diseño anterior (depósito al reservar +
   saldo cobrado a una tarjeta guardada vía `off_session`) que el usuario
   descartó explícitamente: si no se cobra nada al reservar, pedirle la
   tarjeta al cliente en ese momento no tiene justificación — "el cliente no
   tiene razones para dar sus datos de la tarjeta". Por eso `/reservar` ya no
   toca Stripe para nada de dinero (`/api/bookings` solo inserta una fila en
   `bookings` de Supabase, ver entrada 17) y `/admin/reservas` genera un
   **Payment Link** — no un cargo directo — que ahora se envía solo por
   correo al cliente (antes era copiar y mandar a mano por WhatsApp/SMS; ver
   entrada 14 sobre por qué eso cambió).
   El paso "marcar servicio completado" antes de poder generar el link
   (`status: 'reservado' → 'completado'`) es nuevo en la fase 6: sin él,
   cualquier reserva pendiente podía generar su link en cualquier momento,
   incluso antes de hacer el trabajo. El guardián vive en el propio `update`
   de Supabase (`.eq('status', 'reservado')` / `.eq('status', 'completado')`
   según la transición), no solo en la UI — un clic duplicado o una carrera
   entre pestañas no puede saltarse el orden.
   El disparador sigue siendo manual **por la misma razón que antes**: el
   sistema no tiene forma de saber por sí solo si el trabajo se hizo (no hay
   app de campo), así que automatizarlo cobraría igual aunque el servicio se
   cancelara o cambiara de alcance. Eso no cambió con el rediseño — sigue
   siendo una decisión de producto, no un descuido técnico. No lo automatices
   ni le agregues guardado de tarjeta sin volver a preguntar.

9. **`/admin/reservas` usa Supabase Auth de verdad, no un secreto único.**
   Reemplazó al secreto compartido (`ADMIN_SECRET`, ya retirado de
   `.env.local`/Vercel) en la fase 6, exactamente como esta misma entrada ya
   anticipaba antes: "cuando exista autenticación de verdad, esto se
   reemplaza". Es un solo usuario — el dueño del negocio, creado por él mismo
   desde **Authentication → Users** del dashboard de Supabase, nunca por
   este código ni con una contraseña que pase por Claude. El login
   (`AdminBookingsView.tsx`) llama a `supabase.auth.signInWithPassword()` en
   el navegador con la clave "publishable" (pública a propósito) y guarda el
   `access_token` de la sesión con el mismo `useAdminToken()` de siempre — el
   servidor (`src/lib/admin-auth.ts`) valida ese token contra Supabase con la
   clave "secret" en cada request a `/api/admin/*`, sin manejo de cookies ni
   `@supabase/ssr`. El token expira en ~1h (lo decide Supabase); cuando eso
   pase, un 401 limpia la sesión guardada y vuelve a pedir login — no hay
   refresh token, a propósito: es una herramienta de un solo operador, no
   vale la pena la complejidad para eso.

10. **La marca real llegó como un `brand.config.ts` completo, no como
    instrucciones sueltas — así se debe seguir tratando.** El usuario mandó un
    archivo con la misma forma exacta que el original (mismos exports,
    mismas claves) y pidió explícitamente revisarlo y usarlo. Eso se
    reemplazó entero, EXCEPTO `COLORS.discount` (el rojo de la insignia de
    promoción, entrada 11): ese token no viene en los archivos que manda el
    cliente porque es una necesidad interna del sitio (distinguir una oferta
    del resto de la paleta), así que hay que volver a añadirlo a mano cada
    vez que llegue una paleta nueva — no es parte de lo que el cliente define.
    El logo (`public/logo.png`) llegó como una captura con fondo no
    transparente (gradiente celeste/beige), no un archivo de logo aislado —
    se usó tal cual al principio porque así se pidió, avisando que se veía
    como una caja de color en el header. Después el usuario SÍ pidió
    quitarlo, y se hizo localmente: un script propio (distancia de color de
    cada píxel contra una estimación del fondo por desenfoque gaussiano
    grande — no un modelo de IA genérico tipo `rembg`/u2net, que **desvaneció
    el texto del logo** al tratarlo como "no es el sujeto principal", bien
    documentado como fallo conocido de los modelos de recorte por saliencia
    en logos con texto plano + ícono). El PNG resultante ya está en el repo.
    Si algún día llega un archivo mejor (vector o PNG ya transparente del
    diseñador), es solo reemplazar `public/logo.png` — nada de código cambia.
    Lo que sigue sin hacerse sin que lo pidan explícitamente es *rediseñar*
    el logo (recortar composición, cambiar proporciones del arte, etc.) —
    eso sigue siendo decisión del usuario o su diseñador, no del código.
    Consecuencia práctica: el tema pasó de oscuro (teal) a **claro**
    (blanco/celeste/terracota). Esto no rompió nada porque nunca hubo un
    color hardcodeado fuera de `brand.config.ts` (verificado con
    `grep -rE "#[0-9a-fA-F]{3,6}"` sobre `src/` antes de cambiar la paleta) —
    exactamente el resultado que la regla de "todo color sale de un solo
    archivo" está diseñada para dar. Si algo se ve mal tras un cambio de
    paleta, el bug está en un componente con un color fuera de sitio, no en
    la paleta.

11. **`COLORS.discount` es un color que este proyecto añadió, no parte de la
    marca del cliente.** Sostiene la insignia "20% de descuento" del hero
    (`DiscountBadge.tsx`). Se eligió un rojo puro y distinto del acento de
    marca a propósito, para que la promo se lea como algo aparte del sistema
    de color habitual. Si se reemplaza `brand.config.ts` con una paleta nueva
    del cliente, este token no vendrá incluido — hay que volver a añadirlo
    (y quitarlo del todo cuando la promoción del 20% termine).

12. **`IntroAnimation.tsx` solo se monta en la home** (`(site)/page.tsx`),
    no en el layout raíz ni en `/reservar`. A propósito: es un momento de
    marca para la primera impresión, no algo que deba interponerse en el
    flujo de reserva, donde la velocidad es el punto ("reserva en menos de
    dos minutos"). Si algún día se pide en más páginas, hay que decidir cuál
    localStorage key gobierna eso — hoy `intro-seen` es una sola bandera
    global, no por página.
    El contenido detrás de la animación es la página real (la propia home
    ya renderizando, no una maqueta): `IntroAnimation` es una capa
    `position: fixed` que se agrega como hijo, no como wrapper — cubre lo
    que ya está montado debajo y se retira sola.
    **El logo del final va sobre un óvalo blanco que se desvanece**, no
    sobre un recuadro: encima del video del hero, un rectángulo de borde
    nítido se lee como una tarjeta pegada. El degradado llega a blanco
    sólido hasta el 78% del radio y el logo cabe entero dentro de esa zona
    — por eso el relleno del óvalo es tan generoso. Si se reduce, las letras
    caen en la parte que ya se transparenta y vuelven a competir con el
    video. El transparente se escribe como blanco con alfa 0 (`color-mix`
    con el propio token) y no como `transparent`, que es negro transparente
    y ensucia el borde con un halo gris.
    **Trampa de `next/image` que costó encontrar, y que vale para cualquier
    logo grande del sitio:** `BrandMark` declara `width={161}` porque es lo
    que mide en el header. Sin un `sizes`, Next arma el srcset solo con esas
    medidas (256 y 384 px), así que al pintarlo a media pantalla el
    navegador estiraba 384 px hasta más de 2000 en una pantalla Retina —
    cinco veces — y el logo se veía borroso. Se ve en el propio `<img>`:
    `currentSrc` traía `w=384`. Por eso `BrandMark` acepta `sizes` y la
    intro se lo pasa. **El techo es el archivo**: `public/logo.png` mide
    1288 px de ancho, así que el logo lleva `max-w` para no pasar de ~680 px
    de CSS (1360 reales en Retina). Para mostrarlo más grande hace falta un
    SVG o un PNG de más resolución, no más código.
    Al verificar esto en el navegador: `naturalWidth` NO es el ancho del
    archivo cuando el srcset usa descriptores `w` — el navegador lo corrige
    por la densidad que calculó, así que puede decir 456 teniendo 1288 px
    reales. Mirar `currentSrc`, o cargar esa misma URL en un `<img>` aparte.
    Y para capturar el instante del logo, poner a cero `flashRing` además de
    las otras capas: es un disco blanco enorme que lo tapa entero.
    Los colores de la animación (`IntroAnimation.module.css`) salen de
    `var(--brand-*)` como todo lo demás, con una excepción documentada:
    `COLORS.grime` (el beige "sucio") es un color que este proyecto añadió,
    igual que `discount` — no viene de la marca del cliente. Las texturas
    menores (mota, huella, rayón) no tienen cada una su propio token: se
    derivan con `color-mix()` de los tokens que ya existen. No es descuido,
    es la misma decisión que con `discount`: colores de un efecto puntual,
    no identidad de marca, no necesitan un catálogo propio.

13. **`ALLOW_INDEXING` pasó a `true`.** El criterio ya estaba escrito de
    antemano en `src/lib/seo.ts`: nombre, logo, teléfono y correo reales,
    los cuatro. Con `phone`/`email` puestos en `brand.config.ts` se cumplían
    los cuatro, así que se activó sin volver a preguntar — es la condición
    que el propio comentario del código dejó planteada, no una decisión
    nueva. Si el sitio vuelve a quedar a medias por cualquier motivo (otro
    rediseño, otra marca placeholder), es ese archivo el que hay que tocar,
    no `robots.ts` (ese solo lee la bandera).

14. **Los avisos por correo van al negocio Y al cliente — esto cambió en la
    fase 6.** Originalmente el usuario pidió explícitamente "que me lleguen
    los correos a mí" y solo se avisaba al negocio; al construir la fase 6
    confirmó que quería automatizar también los correos al cliente (reserva
    confirmada, link de pago, recibo de pago), así que esta entrada quedó
    revertida a propósito — no es una regresión, es una decisión de negocio
    posterior y explícita. `BRAND.email` sigue siendo a la vez el correo de
    contacto público Y el destino de los avisos al negocio (un solo campo,
    dos usos, sigue siendo la misma dirección real del negocio); los correos
    al cliente van a `contact_email` de cada reserva, en su propio idioma
    (`booking.locale`, guardado en la fila).
    Se eligió Resend por ser lo más simple de integrar con Next.js, sin que
    el usuario haya pedido un proveedor específico — si alguna vez se
    quiere otro (SendGrid, Postmark, SMTP de Gmail), es reemplazar
    `src/lib/email.ts` entero, nada más lo importa por su forma interna.
    Nota de otra sesión del usuario: existe un proyecto separado ("AI
    Automation", con n8n y cal.com) que maneja correos de otra forma — no
    tiene relación con este sitio y no aplica aquí; confirmado explícitamente
    por el usuario, no asumir integración entre ambos sin que lo pida.
    **`dibasiliomaid.com` ya está verificado en Resend** (el usuario ya tenía
    el dominio comprado; lo agregó en Resend y quedó `status: "verified"` con
    envío habilitado casi de inmediato). `FROM` en `src/lib/email.ts` pasó de
    `onboarding@resend.dev` (el remitente de pruebas, que solo entrega a la
    dirección de la cuenta) a `reservas@dibasiliomaid.com`. Verificado con un
    correo real a una dirección que NO es la de la cuenta de Resend
    (`najibndrs@gmail.com`, `delivered` según la propia API) y con una
    reserva real en producción cuyo correo "Reserva confirmada" llegó a esa
    misma dirección — los 3 correos al cliente ya salen de verdad, no solo al
    negocio. Si algún día el dominio deja de estar verificado (vencido, DNS
    movido a otro proveedor), Resend vuelve a rechazar el envío a cualquier
    dirección que no sea `BRAND.email` — eso se ve como un error de Resend en
    los logs (`[email] Resend rechazó el envío...`), no como un bug de código.

15. **La insignia de descuento del hero ya no es un elemento suelto — vive
    DENTRO del mismo `<Link>` que "Cotizar y reservar".**
    `PrimaryCtaWithDiscount.tsx` reemplazó a `DiscountBadge.tsx` (borrado, sin
    referencias) a pedido explícito: el usuario quería que clickear la
    insignia llevara a reservar, igual que el botón. Al anidar la insignia
    (`position: absolute`, esquina superior derecha, `-top-3 -right-3`)
    DENTRO del `<a>` en vez de al lado, cualquier punto del conjunto dispara
    la misma navegación — no hizo falta ningún `onClick` extra ni
    duplicar el `href`. Verificado clickeando la insignia específicamente
    (no el botón): navega a `/reservar`.
    Texto corto a propósito (`discountBadgeShort`, "-20%") en vez del
    `discountBadge` completo ("20% de descuento") — no cabe legible en una
    insignia de esquina pequeña. El texto completo se conserva de todos
    modos, oculto visualmente pero leído por lectores de pantalla
    (`sr-only`, después del texto del botón) — la insignia visual lleva
    `aria-hidden` para no duplicar el anuncio.
    Se agregó `COLORS.onDiscount` (blanco) al mismo patrón que `discount` y
    `grime`: color de un efecto puntual, no de la marca del cliente.

16. **Los precios de cada tarjeta de Frecuencia se recalculan con
    `calculatePrice()`, nunca a mano en el componente.** `selectionOf()` se
    exportó desde `store.tsx` específicamente para esto: `FrequencyStep`
    arma una `BookingSelection` hipotética por cada opción (todo igual salvo
    la frecuencia) y llama al motor real — mismo camino que usaría el
    servidor para cobrar, así que nunca puede divergir. Verificado
    cambiando mascotas a "dos o más" (+$40) y confirmando que las cuatro
    tarjetas de Frecuencia recalcularon solas ($335→$375 de subtotal, los
    cuatro precios con descuento se movieron igual).
    El precio tachado (gris) solo se muestra si `total < subtotal` de
    verdad — no basta con que la tasa de descuento sea mayor a 0. El mínimo
    global (`GLOBAL_MINIMUM`) puede absorber el descuento entero en un
    trabajo pequeño, y tachar un precio igual o menor al que se cobra
    finalmente se leería al revés (como si costara más de lo que cuesta).

17. **Fase 6: las reservas viven en una tabla `bookings` de Supabase, no en
    metadatos de Stripe.** El truco anterior (un Customer de Stripe sin
    tarjeta ni cargo, con todo en `metadata`) siempre fue explícitamente
    temporal — este mismo archivo lo llamaba "mientras tanto" — y sus límites
    ya se habían encontrado en producción antes de reemplazarlo: la Search
    API de Stripe tardaba ~8s en indexar una reserva nueva, cada valor de
    metadata tiene tope de 500 caracteres, y no hay relaciones ni historial.
    Stripe ahora solo se usa para lo que es (Payment Links + su webhook);
    Supabase es la única fuente de verdad de una reserva.
    RLS está activo en `bookings` **sin ninguna política** — a propósito: el
    navegador nunca lee ni escribe esa tabla directo (ni con la clave
    pública), todo pasa por `/api/*` con la clave "secret" del servidor
    (`src/lib/supabase.ts`, `getSupabaseAdmin()`), que ignora RLS por
    diseño. La clave pública (`NEXT_PUBLIC_SUPABASE_ANON_KEY`) solo se usa
    para `auth.signInWithPassword()` — no puede tocar `bookings` aunque
    alguien la extraiga del bundle del cliente, que es justamente el punto
    de que sea pública.
    Estados de una reserva: `reservado → completado → link_enviado →
    pagado` (más `cancelado`, en el esquema pero sin acción de UI todavía —
    no construir un botón de cancelar sin que lo pidan). Cada transición usa
    un `update` con `.eq('status', <estado esperado>)` como guardián
    (`/api/bookings`, `/api/admin/bookings/[id]/complete`,
    `/api/admin/payment-link`, el webhook) — un clic duplicado, una carrera
    entre pestañas, o un webhook reintentado por Stripe no puede reenviar
    correos ni saltarse un paso, porque el `update` simplemente no afecta
    ninguna fila si el estado ya cambió.
    `total_cents` (no `total_price`, que es el número en dólares solo para
    mostrar) es lo único que arma el line item del Payment Link — igual que
    antes con `total_centavos` en los metadatos de Stripe, la razón no
    cambió: nunca derivar centavos parseando un string en dólares.
    Verificado de punta a punta con las claves reales del usuario, en local
    y en producción: reserva → fila en Supabase con los mismos números que
    mostró el configurador → login real en `/admin/reservas` (con un usuario
    de prueba creado y borrado por la API de Admin de Supabase, nunca con la
    contraseña real del dueño) → marcar completado → generar link → pagarlo
    de verdad en modo test de Stripe → el webhook de **producción** marcó
    `pagado` y hora en `paid_at` → los 5 correos del flujo completo
    (negocio ×2, cliente ×3) llegaron `delivered` según la propia API de
    Resend. La fila y el usuario de prueba se borraron después de verificar.

18. **`/api/cron/keep-alive` existe solo para que el proyecto gratis de
    Supabase nunca se pause solo.** El plan gratis de Supabase pausa un
    proyecto tras ~7 días sin ninguna petición a su API — un riesgo real
    para un negocio que recién empieza y puede pasar una semana sin una
    reserva ni una visita a `/admin/reservas`. Vercel Cron (`vercel.json`)
    llama esa ruta una vez al día; ella hace un `select ... head: true`
    sobre `bookings` (cuenta filas sin traerlas) solo para que cuente como
    actividad, nada de negocio real. Protegida por `CRON_SECRET` (401 sin el
    header correcto) siguiendo la recomendación de Vercel para sus cron
    jobs — no porque la ruta exponga nada sensible, sino para que no la
    dispare cualquiera. Si `CRON_SECRET` no está configurada, la ruta igual
    funciona sin verificar el header: mejor eso a que el proyecto se pause
    por un detalle de configuración que nadie notó.
    Si el negocio crece y esto deja de ser necesario (o se pasa a un plan de
    pago de Supabase, que no se pausa), esta ruta y su entrada en
    `vercel.json` se pueden borrar sin que nada más dependa de ellas.

19. **`public/videos/sala-limpieza.mp4` está reencodificado con un keyframe
    por cuadro (`-g 1 -keyint_min 1 -sc_threshold 0 -bf 0`) — el archivo que
    entregó Higgsfield originalmente traía UN SOLO keyframe en sus 120
    cuadros.** Esto no es un detalle cosmético: el scroll-scrubbing de
    `CleaningScrollVideo.tsx` pide `currentTime` en cada frame de scroll, y
    con un solo keyframe cada salto hacia el final del clip obligaba al
    navegador a decodificar la cadena completa de cuadros P/B intermedios —
    medido: ~35-50ms por salto hacia adelante contra ~4-8ms hacia atrás (la
    asimetría es la huella de este problema). Con un keyframe por cuadro,
    cualquier salto cuesta ~3-7ms parejo en cualquier dirección — más de 5x
    más rápido, y sin la asimetría. `tick()` además chequea `video.seeking`
    antes de pedir un salto nuevo, como segunda red de seguridad (sin esto,
    medido con un scroll simulado a 60fps: `currentTime` se quedaba pegado
    en 0 durante 3 segundos enteros porque los pedidos se acumulaban más
    rápido de lo que el decodificador resolvía).
    De paso se le quitó el audio (`-an`): el `<video>` va `muted`, así que
    la pista de audio que Higgsfield generó igual no se usaba para nada —
    solo pesaba.
    **El reencodeo está automatizado en `scripts/encode-scroll-video.sh`** —
    ahí viven los flags y el porqué de cada uno, además de una verificación
    que falla si el resultado no queda todo-keyframes o sin faststart.
    **Cuando llegue el video final en 1080p/6s (pendiente de créditos de
    Higgsfield), hay que pasarlo por ese script antes de subirlo** — el
    problema es inherente a cómo generan estas herramientas el archivo, no
    algo puntual de este clip:
    ```bash
    scripts/encode-scroll-video.sh ORIGINAL.mp4 public/videos/sala-limpieza.mp4
    ```
    Dos cosas se sumaron después de la primera versión, las dos medidas
    porque el usuario reportó que el clip de escritorio se sentía trabado:
    - **`-movflags +faststart`.** Los dos archivos tenían el índice (`moov`)
      al final — `mdat` arrancaba en el byte 44 y `moov` no aparecía ni en
      los primeros 2MB. Con el índice al final el navegador tiene que
      descargar casi todo el archivo antes de poder buscar, así que el
      scrubbing se traba hasta que termina de bajar por más que los
      keyframes estén bien. No cuesta calidad: es solo reordenar átomos.
    - **20fps en vez de 30.** El scrubbing mapea scroll → tiempo, así que lo
      que importa no es que sean 30 cuadros por segundo sino cuántos cuadros
      distintos hay a lo largo del recorrido. Bajar a 20fps saca un tercio
      de los bytes sin tocar la nitidez de cada cuadro. Medido con VMAF
      contra el archivo anterior: crf23 da 93.6, crf26 da 89.3, crf28 da
      86.0. Se eligió crf23 + 20fps. Resultado: escritorio 4.9MB → 2.8MB,
      vertical 6.2MB → 3.7MB, ambos con 80/80 cuadros como `I` y duración
      exacta de 4.000s (que el `currentTime` siga mapeando igual depende de
      eso, no de los fps).
    Referencia de densidad, por si algún día se quiere bajar más: en un
    viewport de 900px el recorrido es ~1460px, así que 80 cuadros son uno
    cada ~18px de scroll. Menos que eso empieza a notarse escalonado cuando
    se scrollea despacio.
    Verificado con `ffprobe -show_entries frame=pict_type` (confirma que
    todos los cuadros son `I`) y con una prueba de seeks reales contra el
    servidor de Next: 2.5-5ms por salto, simétrico en ambas direcciones. El
    `python -m http.server` usado en un primer intento de medir esto NO
    sirve: no soporta `Range requests`, y sin eso cualquier medición de seek
    da resultados falsos — hay que probar contra un servidor que responda
    `206 Partial Content`.

20. **`CleaningScrollVideo` tiene una fuente de video (y de imagen fija)
    distinta para móvil, y el `<video>` se "ceba" con play()+pause() al
    montar — dos problemas reales de un usuario probando en su teléfono,
    no cosas que se vieran en el navegador de escritorio.**
    - **Recorte lateral:** el clip de escritorio es 16:9 (1280×720). Con
      `object-fit: cover` en un contenedor angosto y alto (un teléfono),
      eso significa escalar por la ALTURA y recortar casi todo el ANCHO —
      en un iPhone típico, se perdía más de dos tercios de la escena por
      los costados.
      **Primer intento (superado):** recortar el mismo archivo horizontal a
      9:16 con ffmpeg — funcionaba, pero el encuadre quedaba limitado a lo
      que ya existía en la toma de escritorio.
      **Versión actual:** un clip vertical generado aparte con Higgsfield
      (`wan2_7`, 1080×1920, 4s — mismo modelo y duración que el de
      escritorio por presupuesto de créditos), compuesto específicamente
      para pantalla angosta (cámara acercada al sofá y la mesa de café, no
      al ancho completo). A pedido explícito del usuario en esta iteración:
      más desorden inicial (ropa/manta, objetos y papeles en el piso y la
      mesa) y los cojines del sofá quedan simétricos y acomodados al final,
      no solo "sin desorden alrededor". Tiene un defecto conocido y
      **aceptado a propósito**: entre el segundo 1.5 y 2.5 se nota un
      fundido/doble-exposición (la mesa de café incluso cambia de diseño
      entre el inicio y el final) — el modelo económico generó esto como
      dos escenas mezcladas en vez de una toma continua. Un reintento con
      prompt ajustado ("sin fundido, mismos objetos exactos") habría
      costado 10 créditos más; el usuario prefirió aceptarlo así. Si esto
      molesta más adelante, reintentar la generación en vez de intentar
      arreglarlo en post-producción — no es algo que un recorte o un
      reencodificado puedan corregir.
      Mismo tratamiento anti-lag que el de escritorio (keyframe por cuadro,
      sin audio — Higgsfield generó audio de nuevo aunque el `<video>` va
      `muted`) y sus propias `sala-poster-vertical.jpg` (primer cuadro,
      desordenado) / `sala-limpia-vertical.jpg` (último cuadro, ordenado).
      La elección de qué archivo cargar es del propio navegador, sin JS:
      el `<video>` lleva dos `<source media="...">` (breakpoint `768px`,
      el mismo `md` de Tailwind) y el respaldo de `prefers-reduced-motion`
      usa `<picture>` con `<source media="...">` igual. Lo único que sí
      necesita JS es el atributo `poster` (no admite variantes por CSS) —
      de ahí `useIsNarrowViewport`, mismo patrón que
      `usePrefersReducedMotion`.
      Nota de implementación no obvia: `<picture>` no es un elemento
      reemplazado como `<video>`/`<img>` — sin `display: block` explícito
      es `inline` por defecto y no hereda el `width/height: 100%` que
      `.sticky` necesita pasarle a su hijo. `CleaningScrollVideo.module.css`
      pone `display: block` tanto en `.media` (el `<picture>`) como en
      `.media img` (la `<img>` de adentro) — un porcentaje de alto solo
      resuelve si CADA antecesor en la cadena ya tiene una altura definida,
      no alcanza con que la tenga el antecesor directo.
    - **El video no se veía en absoluto en un teléfono real** (aunque el
      alto del `runway` seguía ocupando su lugar en el scroll — la prueba
      de que era un problema de pintado, no de layout). Causa conocida de
      iOS Safari y algunos Android: un `<video>` al que nunca se le pidió
      reproducir no llega a decodificar ni pintar ningún cuadro, aunque
      `currentTime` se esté moviendo por JS por debajo. El arreglo es
      "cebarlo" una vez al montar — `video.play().then(() =>
      video.pause())`, con `.catch(() => {})` por si el navegador de
      cualquier forma bloquea el autoplay (con `muted` + `playsInline`
      normalmente no lo bloquea, pero si lo hiciera, el `poster` sigue
      cubriendo el hueco sin romper nada más).
    Ambos problemas solo se notan en un dispositivo real o con la emulación
    de viewport del navegador — un `next dev` en desktop sin emular no los
    muestra. Si se agrega contenido de video en otra parte del sitio,
    revisar si aplica el mismo tratamiento.

21. **Fase 7: las reseñas cuelgan de una INVITACIÓN (`review_invites`), no de
    una reserva.** La primera clienta del negocio llamó por teléfono y no
    existe en `bookings`. Si el link de reseña colgara de una reserva, esos
    clientes no podrían reseñar nunca. Con una invitación en medio,
    `booking_id` puede ser nulo (`source: 'manual'`) y el mismo sistema sirve
    para los dos casos sin ramas duplicadas.
    **No hay formulario público abierto.** Solo reseña quien tiene un token
    (`randomBytes(24).toString('base64url')`), y eso es cumplimiento, no
    diseño: la regla de la FTC sobre reseñas (16 CFR Part 465, vigente desde
    octubre de 2024) y la política de reseñas de Google exigen que las
    reseñas sean de clientes reales. Por eso la insignia "Cliente verificado"
    de la home es literalmente cierta.
    **Dos `unique` hacen de guardián, en el mismo espíritu que los
    `.eq('status', …)` del resto del proyecto:**
    - `unique(booking_id)` en `review_invites`: dos llamadas simultáneas a
      `createInviteForBooking` no crean dos invitaciones. Ante el error
      `23505` se vuelve a leer y se devuelve la que ya existe. Ojo con el
      matiz de Postgres que hace que esto funcione: `unique` NO bloquea
      varios `null`, así que las invitaciones manuales (todas con
      `booking_id` nulo) conviven sin chocar.
    - `unique(invite_id)` en `reviews`: una reseña por invitación. Un doble
      toque en "Enviar" con mala señal responde `409 alreadyReviewed` y no
      manda un aviso duplicado al negocio.
    **Moderación neutral.** Rechazar u ocultar exige uno de cuatro motivos de
    una lista cerrada (`MODERATION_REASONS` en `src/lib/review-types.ts`):
    lenguaje ofensivo, datos personales, no habla del servicio, spam o
    duplicada. No hay texto libre, y el servidor rechaza cualquier otro valor
    — verificado mandando `esNegativa` y `pocasEstrellas` directo a la API,
    las dos `400`. No existe ningún camino en el sistema para quitar una
    reseña por ser negativa, y esa es justamente la obligación legal.
    `rechazar` y `ocultar` acaban en el mismo estado y son dos acciones
    distintas porque el estado del que PARTEN es el guardián: rechazar desde
    `pendiente`, ocultar desde `publicado`.
    **Nada de datos estructurados `AggregateRating` / `Review`.** Google no
    muestra estrellas en los resultados para reseñas que un negocio publica
    sobre sí mismo en su propio sitio, así que el marcado no ganaría nada y
    entraría en su definición de marcado engañoso. No lo agregues.
    **La redirección de Stripe no confirma el pago.** Al pagar el Payment
    Link, Stripe lleva al cliente a `/{locale}/resena/{token}?desde=pago` —
    el momento en que más probable es que deje la reseña. Pero la
    confirmación autoritativa del cobro sigue siendo el webhook: el cliente
    puede cerrar la pestaña antes de que lo redirijan, y algunos métodos de
    pago terminan de procesarse después. Por eso la página no toca el estado
    de la reserva y el texto de `?desde=pago` dice "en unos minutos te llega
    el recibo", sin afirmar que el pago se confirmó.
    **El cobro NUNCA depende de la reseña.** Si crear la invitación falla,
    `/api/admin/payment-link` lo registra y crea el link igual, sin
    redirección. Esto se verificó sin querer en una prueba con un
    `service_type` inválido: el link se generó, el negocio pudo cobrar, y
    solo se perdió la redirección. Nada de reseñas puede impedir cobrar un
    trabajo ya hecho.
    **Nota de privacidad:** Stripe guarda la URL de redirección —token
    incluido— dentro del objeto del Payment Link. Es aceptable porque ese
    token solo sirve para dejar una reseña una vez.

22. **La sección de reseñas de la home se cachea con `unstable_cache` y se
    invalida a mano al moderar.** La home TIENE que seguir siendo estática
    (`●` en el build): es la página que recibe el tráfico de los códigos QR.
    Una consulta a Supabase al renderizar la volvería dinámica (`ƒ`) y cada
    visita pagaría una ida y vuelta a la base de datos.
    `getPublishedReviews()` (en `src/lib/reviews.ts`) envuelve la lectura en
    `unstable_cache` con la etiqueta `REVIEWS_CACHE_TAG`, y
    `/api/admin/reviews/[id]` llama a `revalidateTag(REVIEWS_CACHE_TAG,
    "max")` al publicar u ocultar — no al rechazar, porque una pendiente
    nunca estuvo en la web.
    Tres cosas que cuesta deducir y que conviene no volver a investigar:
    - **La forma de un solo argumento (`revalidateTag(tag)`) está obsoleta en
      Next 16.** La vigente lleva un segundo argumento con el perfil.
    - **`"max"` no vacía la caché al instante.** La marca como vencida: la
      siguiente petición recibe TODAVÍA la versión anterior y dispara la
      regeneración por detrás; la siguiente ya trae lo nuevo. Medido en
      local. Consecuencia práctica para el dueño: tras publicar una reseña,
      puede que tenga que recargar la home una vez para verla. Se eligió así
      a propósito — la alternativa (`{ expire: 0 }`) haría esperar al primer
      visitante que entre después de moderar, y hacer esperar a un cliente
      potencial es peor que una recarga del dueño.
    - **No se usa la directiva `use cache`** porque necesita
      `cacheComponents: true` en `next.config.ts`, que cambia el modelo de
      caché de todo el proyecto. No se activa por una sección.
    `unstable_cache` no lleva `revalidate`: la caché no vence sola. Las
    reseñas no cambian con el tiempo, cambian cuando alguien las modera, y
    ese momento se conoce exactamente.
    Si no hay ninguna reseña publicada, la sección **no renderiza nada** — ni
    encabezado ni estado vacío. Y si Supabase no está configurado en el
    build, `getSupabaseAdmin()` devuelve `null`, la sección desaparece y el
    build no falla.

23. **Las fotos del trabajo cuelgan de la INVITACIÓN, no de la reseña, y son
    del NEGOCIO, no del cliente.** Las sube el equipo desde el panel
    (`review_photos`, tabla con `invite_id` y `on delete cascade`; esquema en
    `supabase/sql/2026-11-fotos-de-resenas.sql`). Colgarlas de la invitación
    y no de la reseña es lo que hace que el orden no importe: el equipo tiene
    las fotos el día del trabajo, la reseña llega días después, y cualquiera
    de los dos puede pasar primero.
    **La atribución no es cosmética.** La regla de la FTC sobre reseñas (16
    CFR Part 465) trata como engañoso presentar material de la empresa como
    si viniera de quien escribió la reseña, así que la home las muestra
    debajo del bloque del cliente, en un `<figure>` con su pie visible
    ("Fotos del trabajo — DiBasilio Maid"). No existe ningún camino para que
    una foto aparezca sin esa etiqueta, y no se debe añadir.
    **El bucket es público** (`review-photos`, con guion: un espacio en el
    nombre produciría `%20` en cada URL). Tiene que serlo porque la home es
    estática: una URL firmada vence, y vencería ya horneada dentro del HTML
    prerenderizado. Las fotos las publica el propio negocio, así que no hay
    nada privado que proteger.
    **El mismo `ReviewPhotosBlock` se monta en TRES sitios** — el bloque de
    Reseña de una reserva web, cada fila de "Clientes sin reserva web" y la
    tarjeta de moderación — sobre la MISMA invitación. No son tres juegos de
    fotos: es el mismo, y verlo en los tres evita justo la confusión de creer
    que una reseña recién llegada "no tiene fotos" porque se subieron desde
    otra pantalla. (Esto último se añadió precisamente después de que pasara
    con la primera reseña real.)
    **El redimensionado pasa en el navegador** (`src/lib/image-resize.ts`,
    lado largo 1600, WebP 0.82 con JPEG de respaldo): las funciones de Vercel
    rechazan cuerpos de más de 4,5 MB y una foto de un teléfono actual los
    pasa sola. Dos trampas documentadas ahí y ya pagadas:
    - **`input.files` es una FileList VIVA.** Guardar la referencia y después
      poner `input.value = ""` (que hace falta para poder volver a elegir la
      misma foto) la deja en cero archivos. Hay que `Array.from(...)` ANTES
      de limpiar. Medido en el navegador: longitud 1 antes, 0 después, mismo
      objeto. Sin eso no se sube nada, en silencio.
    - **HEIC del iPhone.** Ningún navegador salvo Safari lo decodifica, y
      Chrome en Mac devuelve `type` vacío para un `.HEIC` copiado del
      teléfono — por eso se mira también la extensión. Se convierte con
      `heic-to`, importado dinámicamente para no cargarle 3 MB a nadie más.
    Al subir o borrar una foto se invalida `REVIEWS_CACHE_TAG` siempre, sin
    averiguar antes si esa reseña está publicada: la consulta extra costaría
    más que regenerar una página de más.
    Contrapartida medida y aceptada: al borrar una foto, su URL sigue
    respondiendo 200 un rato (CDN de Supabase, `cacheControl` de un año). No
    afecta al sitio — la fila ya no existe, así que ninguna página la
    enlaza.

24. **Fase 8: las tablas de precios son PRECIOS DE LISTA y el cliente paga
    lista × (1 − `PROMO_DISCOUNT`).** Antes el 20% de lanzamiento era el
    descuento de `FREQUENCY_DISCOUNT.once`; ahora es un concepto propio
    (`PROMO_DISCOUNT`) y `once` vale 0. No es cosmético: el sitio enseña el
    precio de lista **tachado** al lado del que se paga, y para que la
    insignia "−20%" del hero siga siendo literalmente cierta el tachado
    tiene que ser lista = pagado ÷ 0,8 (×1,25), no pagado ×1,20 — con ×1,20
    el descuento real sería 16,7%. Se descartó ×1,20 por eso.
    **El tachado tiene que ser un precio real**, el que se cobrará el día
    que `PROMO_DISCOUNT` pase a 0. Un "precio anterior" que nunca se cobró
    es publicidad engañosa (FTC, 16 CFR Part 233) — el mismo criterio con el
    que está montado el sistema de reseñas. Terminar la promoción es poner
    ese número en 0 y quitar la insignia; los precios de lista pasan a ser
    los reales y nada más cambia.
    **`PROMO_FOR` existe para no regalar un 20%.** Alcanza a residencial,
    Airbnb y comercial: exactamente los mismos que ya tenían el viejo
    descuento de `once`. Mudanza y post-construcción nunca tuvieron ninguno,
    y meterlos ahí les bajaría el precio un 20% sin que nadie lo decidiera.
    **El ancla del negocio es el apartamento 2 habitaciones / 2 baños**:
    $220 estándar, $252 profunda, lista $275 / $315. Todos los demás tamaños
    salen de subir el 2x2 en la misma proporción ($156 → $220, ×1,410 sobre
    lo que veía el cliente) y la profunda de ×1,145 sobre la estándar.
    **Los baños cambian el precio, y ese era el bug reportado.** La tabla
    incluye UN baño completo; cada uno de más suma (`BATH_SURCHARGE`, lista
    $40 completo / $20 medio, y $46 / $23 en profunda para que el cociente
    profunda-estándar no se tuerza). El contador de habitaciones del paso de
    espacios **se quitó**: duplicaba y contradecía la tarjeta de tamaño, que
    es la que fija el precio. Las habitaciones se siguen guardando en la
    reserva, derivadas del tramo. `BATH_SURCHARGE_FOR` hoy es solo
    residencial: Airbnb y mudanza están pendientes de revisar tarifas con el
    negocio, y añadirles un recargo las cambiaría sin aprobación.
    **El nivel de suciedad (1–10) vive en `DIRT_BANDS`**, donde cada tramo
    lleva JUNTOS su descripción y su recargo (0 / 0 / +20% / +40%). Están en
    la misma estructura a propósito: separados en dos tablas es como se
    desincronizan lo que se le dice al cliente y lo que se le cobra. El
    recargo se aplica a la limpieza única o a la PRIMERA visita de un plan,
    nunca a las de mantenimiento — una visita recurrente llega a un lugar
    que ya se limpió.
    **Un plan son dos precios.** La primera visita es profunda a precio
    completo; las siguientes son estándar con el descuento del plan (−20 /
    −15 / −10%). Las dos cifras se enseñan antes de elegir, en las tarjetas
    de frecuencia y en el resumen: enseñar solo la barata sería vender algo
    que no es.
    **Todo lo que se cobra se redondea al DÓLAR ENTERO** (`dollars()` en
    pricing.ts), una sola vez y al final. Los totales con centavos ($214,40)
    se leían como un error de cálculo. El desglose de la pantalla de pago
    deriva sus líneas RESTANDO totales ya redondeados, no recalculando
    porcentajes por separado: así las líneas siempre suman el total exacto.
    **Las reservas viejas no se recalculan jamás.** `base_cents` guarda lo
    que costaba el trabajo sin recargo por suciedad, congelado el día de la
    reserva; corregir el nivel después multiplica ESE número, nunca vuelve a
    pasar por la tabla de precios. Las reservas anteriores a la fase 8 no
    tienen `base_cents` y por eso su precio no se puede tocar desde la
    pantalla de la limpiadora (responde 409) — era el requisito explícito:
    "las dos clientas a $156 no deben cambiar".

25. **`/trabajo` es la pantalla de la limpiadora, con PIN, y es una
    credencial distinta de la del dueño a propósito.** `/admin/reservas` usa
    la cuenta de Supabase del dueño y lo ve todo: precios de todas las
    reservas, correos, reseñas, links de pago. Darle esa contraseña a quien
    va a limpiar sería darle el negocio. Esta pantalla solo muestra los
    trabajos en estado `reservado` de hoy en adelante y solo deja hacer dos
    cosas: corregir el nivel de suciedad y marcar el trabajo como hecho.
    El `select` de `/api/cleaner/bookings` es la lista completa de lo que
    puede ver — no incluye correo del cliente, ni link de pago, ni nada de
    las reservas ya cobradas. Si hace falta un dato más se añade ahí a
    conciencia; lo que no vale es mandar la fila entera y filtrar en el
    navegador, porque el dato viaja igual.
    **`CLEANER_PIN` exige 10 caracteres como mínimo y, si falta o es corto,
    NADIE entra** (la ruta responde 503). En funciones sin estado compartido
    no hay forma honesta de limitar los intentos —dos peticiones caen en dos
    instancias que no se conocen—, así que la defensa es que adivinar no
    valga la pena: un PIN de 4 dígitos son 10.000 combinaciones. La
    comparación es `timingSafeEqual`.
    Son dos rutas de "marcar completado" (la del panel y la del PIN) y no
    una compartida porque la autorización es justo lo que las distingue:
    separadas, un cambio en la del dueño no puede abrirle la puerta a la del
    PIN por descuido.
    El cobro **no** cambió de manos: sigue siendo el dueño quien genera y
    manda el link desde su panel, y el link usa `total_cents`, que ya trae
    el ajuste de suciedad. Ver la entrada 8 — automatizar el cobro sigue sin
    tener sentido porque el sistema no sabe por sí solo si el trabajo quedó
    bien.

# Estado real de la infraestructura

- **Hay base de datos: Supabase.** Cuatro tablas: `bookings` (fase 6, entrada
  17 de decisiones; en la fase 8 ganó `dirt_level`, `base_cents` y
  `recurring_cents`, las tres NULLABLE para que las reservas viejas
  conserven su precio), `review_invites` + `reviews` (fase 7, entrada 21) y
  `review_photos` (fotos del trabajo, entrada 23). Las cuatro con RLS activo
  y **sin políticas** — todo el acceso pasa por el servidor con la clave
  "secret", el navegador nunca las toca. Hay además un bucket de Storage
  público, `review-photos`.
  El esquema está a medias en cuanto a versionado, y conviene saber cuál es
  cuál: el `create table bookings` original **no** está en el repo (se corrió
  a mano en el SQL Editor del dashboard), pero el de la fase 7 **sí**, en
  `supabase/sql/2026-11-fase7-resenas.sql`, igual que el de las fotos en
  `supabase/sql/2026-11-fotos-de-resenas.sql` y el de la fase 8 en
  `supabase/sql/2026-11-fase8-suciedad.sql`. Los dos llevan en comentarios
  el porqué de cada columna. Para una columna nueva: un `alter table` en el
  SQL Editor, y si toca las tablas de reseñas, añadirlo también a esos
  archivos.
- **Auth también es de Supabase**, un solo usuario (el dueño,
  `dibasiliomaid@gmail.com`), creado desde el dashboard — ver entrada 9.
- **Las reseñas están completas y verificadas de punta a punta** (fase 7):
  invitación desde una reserva web o a mano para un cliente telefónico →
  página pública `/{locale}/resena/{token}` → moderación en
  `/admin/reservas` → sección en la home. Probado con reseñas reales en
  local, incluida la redirección de Stripe tras un pago en modo test, el
  webhook, los guardianes de cada transición y el doble clic (200 + 409).
  Todos los datos de prueba se borraron: `review_invites` y `reviews`
  quedaron en cero.
- **Los avisos por correo** (`src/lib/email.ts`, Resend) van al negocio
  (siempre) y al cliente (desde la fase 6, ver entrada 14) — **los 5 correos
  del flujo completo ya están verificados con envío real** en producción:
  reserva confirmada + nueva reserva al reservar, link de pago al generarlo,
  recibo + pago recibido al pagar — los cinco `delivered` según la propia
  API de Resend. `sendSafely()` sigue siendo el único punto de envío y nunca
  lanza; recibe `to` explícito ahora (antes siempre mandaba a `BRAND.email`).
  **`dibasiliomaid.com` está verificado en Resend** (`FROM` en
  `src/lib/email.ts` ya usa `reservas@dibasiliomaid.com`, no el dominio de
  pruebas) — confirmado enviando a una dirección que no es la de la cuenta
  de Resend y con una reserva real en producción cuyo correo llegó a esa
  dirección. Ya no hay ninguna restricción pendiente sobre a quién le puede
  llegar un correo.
- **`CLEANER_PIN` es la credencial de `/trabajo`** (entrada 25). Mínimo 10
  caracteres; si falta en un entorno, esa pantalla sencillamente no funciona
  ahí y nadie entra. El valor de `.env.local` es solo para probar en local:
  el de Vercel lo puso el dueño (tipo "Secret", solo Production) y es el que
  se le da a la limpiadora — Claude no lo conoce ni debe pedirlo.
  **Ya está configurado y probado en producción**: la API pasó de 503
  `notConfigured` a 401 `unauthorized`, un PIN inventado del mismo largo se
  rechaza, y el dueño entró con el suyo. Si algún día vuelve a dar 503, es
  configuración: variable ausente, mal escrita, o de menos de 10 caracteres
  — nunca un fallo de código.
- **Stripe, Supabase y el panel interno tienen claves reales configuradas**,
  tanto en `.env.local` como en Vercel (producción): `STRIPE_SECRET_KEY`
  (**en Vercel está en modo VIVO, `sk_live_...`: mueve dinero real** — esto
  cambió el 2026-11-15 y antes este archivo decía, mal, que era de prueba;
  en `.env.local` hay una `sk_test_...` para probar en local sin cobrar
  nada), `STRIPE_WEBHOOK_SECRET`
  (endpoint real en el dashboard de Stripe, apuntando a
  `https://limpieza-miami.vercel.app/api/stripe/webhook`), `SUPABASE_URL` +
  `SUPABASE_SERVICE_ROLE_KEY` + `NEXT_PUBLIC_SUPABASE_URL` +
  `NEXT_PUBLIC_SUPABASE_ANON_KEY`, y `RESEND_API_KEY`. `ADMIN_SECRET` se
  retiró de ambos entornos — ya no lo usa nada.
- **El flujo de reserva, el panel de admin y el webhook ya no son maquetas —
  y ya se probó el ciclo completo con claves reales**, en local y en
  producción: reservar → fila en Supabase → marcar completado → generar y
  enviar link → pagarlo de verdad en modo test → el webhook de producción
  marca `pagado` → los correos de pago salen. Toda la basura de prueba
  (fila de `bookings`, usuario de Auth temporal) se borró después de
  verificar.
- **`total_cents` en la fila de `bookings` es lo que de verdad se usa** para
  armar el Payment Link en `/api/admin/payment-link`, no `total_price` (ese
  es el número en dólares, solo para mostrar). No lo derives de nuevo
  redondeando el número en dólares — ya está en centavos exactos para eso.
- **No hay test runner instalado.** La verificación se hace levantando
  `npm run dev` (puerto 3000, ver `.claude/launch.json`) y conduciendo el
  navegador. Con el panel del navegador oculto los clicks reales fallan: usar
  `javascript_tool` para disparar eventos y capturas para comprobar.
  Un truco que costó descubrir: al automatizar el configurador con una
  secuencia larga de clics por JS, un solo `byText(...)` que no encuentra su
  botón (por ejemplo por un cambio de layout) deja el resto de la secuencia
  en un estado inconsistente sin lanzar un error visible de inmediato — el
  síntoma es terminar en una pantalla que no tiene sentido (la home, en vez
  del último paso) sin ninguna pista de qué falló. Si el resultado de una
  automatización no cuadra, no asumas que es un bug de la app: repetir el
  flujo paso a paso con un `read_page` de por medio en cada clic aísla si el
  problema está en el script o en el código.
  Para animaciones con un temporizador propio (como `IntroAnimation`, 9.6s):
  no confíes en cronometrar una captura de pantalla — la latencia de cada
  llamada a la herramienta del navegador es demasiado variable para acertar
  un instante concreto del timeline. Mejor verificar por JS con
  `getBoundingClientRect()`/`getComputedStyle()`/`textContent` justo después
  de navegar (sin `wait` de por medio): confirma cobertura, z-index y
  contenido sin depender de una captura bien cronometrada.

# Cómo verificar un cambio

```bash
npx tsc --noEmit && npx eslint . && npx next build
```

En la salida del build, **todas las páginas del sitio deben quedar como SSG
(`●`) en ambos idiomas**. Si alguna aparece como dinámica (`ƒ`) sin motivo,
suele faltar `setRequestLocale(locale)` en un layout o página — incluidos los
layouts de grupo `(site)` y `(booking)`. Las únicas rutas dinámicas legítimas
son `/api/*` y `/resena/[token]` (una página por token: no se puede
prerenderizar). `/reservar/confirmacion` aparecía en esta lista y ya no hace
falta — el build la da como SSG en los dos idiomas.

# Decisión tomada: nada de bloques autogenerados aquí

`next dev` genera un `AGENTS.md` con un bloque delimitado por marcadores
`nextjs-agent-rules` que ordena leer siempre `node_modules/next/dist/docs/`.
**El usuario pidió borrarlo y quitar esa instrucción**, así que `AGENTS.md` ya
no existe y este archivo tampoco lo importa.

El generador vive en `node_modules/next/dist/server/lib/generate-agent-files.js`
y no tiene interruptor: se dispara al arrancar `next dev` cuando detecta un
agente de IA por variables de entorno. Como ya no hay `AGENTS.md` donde alojar
el bloque, lo añadiría al final de **este** archivo. Por eso el script `dev` de
`package.json` arranca con `env -u` de esas variables: sin ellas la detección
devuelve null y no se escribe nada.

Si aun así ves reaparecer ese bloque aquí abajo (por ejemplo si alguien arranca
el servidor con `npx next dev` saltándose el script): **bórralo**, es la
decisión vigente. No recrees `AGENTS.md` para "recolocarlo", y no escribas los
marcadores literales en prosa dentro de este archivo — el generador busca el
primer marcador de apertura y el primer cierre posterior, así que un marcador
suelto en un párrafo haría que se tragara el texto que hay en medio.

Lo que se rechaza es la orden de leer esos docs *siempre*, no la fuente: siguen
en `node_modules/next/dist/docs/` para una consulta puntual, y las diferencias
de Next 16 que de verdad afectan a este proyecto ya están recogidas arriba.
