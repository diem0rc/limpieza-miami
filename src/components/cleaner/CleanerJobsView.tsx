"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { DIRT_BANDS, DIRT_LEVEL } from "@/config/pricing.config";
import { useCleanerPin } from "@/lib/useCleanerPin";

/**
 * La pantalla de la limpiadora: los trabajos pendientes, el nivel de
 * suciedad y el botón de "ya está hecho".
 *
 * Los textos van en español directo en el código, igual que el panel del
 * negocio: es una herramienta interna de una persona, no una página pública,
 * y pasarla por el sistema de traducciones solo añadiría trabajo a cada
 * cambio sin que nadie lo lea en otro idioma.
 *
 * Lo que esta pantalla NO tiene, y es tan importante como lo que tiene: no
 * enseña correos de clientes, ni links de pago, ni reseñas, ni reservas ya
 * cobradas. Eso vive en `/admin/reservas`, detrás de la cuenta del dueño.
 */

interface Job {
  id: string;
  service_type: string;
  when_label: string;
  contact_name: string;
  contact_phone: string;
  contact_address: string;
  contact_notes: string | null;
  bedrooms: number;
  full_baths: number;
  half_baths: number;
  dirt_level: number | null;
  base_cents: number | null;
  total_cents: number;
}

const money = (cents: number) =>
  (cents / 100).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });

const BAND_LABEL: Record<string, string> = {
  ordenado: "Ordenado, solo polvo y uso normal.",
  uso_diario: "Uso diario: algo de grasa y manchas leves.",
  acumulado: "Grasa acumulada, sarro o pelos de mascota.",
  fuerte: "Acumulación fuerte y manchas difíciles.",
};

function bandFor(level: number) {
  return DIRT_BANDS.find((b) => level <= b.upTo) ?? DIRT_BANDS[0];
}

/** Lo que costaría el trabajo con un nivel dado, para la vista previa. */
function totalWith(job: Job, level: number): number {
  if (!job.base_cents) return job.total_cents;
  const recargo = bandFor(level).surcharge;
  return Math.round((job.base_cents * (1 + recargo)) / 100) * 100;
}

export default function CleanerJobsView() {
  const [pin, setPin] = useCleanerPin();
  const [pinInput, setPinInput] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);

  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  /** Nivel que la limpiadora está moviendo, todavía sin guardar. */
  const [draft, setDraft] = useState<Record<string, number>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const load = useCallback(
    async (activePin: string) => {
      setLoading(true);
      setLoadError(null);
      try {
        const res = await fetch("/api/cleaner/bookings", {
          headers: { "x-cleaner-pin": activePin },
        });
        if (res.status === 401) {
          setPin(null);
          setAuthError("PIN incorrecto.");
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setLoadError(
            data.error === "notConfigured"
              ? "Falta configurar el acceso. Avisa al dueño."
              : "No se pudo cargar. Intenta de nuevo.",
          );
          return;
        }
        setJobs(data.bookings ?? []);
        setDraft({});
      } catch {
        setLoadError("Sin conexión. Revisa el internet e intenta otra vez.");
      } finally {
        setLoading(false);
      }
    },
    [setPin],
  );

  // Carga automática solo la primera vez, cuando ya había un PIN guardado de
  // antes en esta pestaña. El `ref` es lo que hace válido este efecto según
  // la regla de lint del proyecto (ver CLAUDE.md); al escribir el PIN en el
  // formulario, la carga se dispara desde el propio `submit`.
  const didAutoLoad = useRef(false);
  useEffect(() => {
    if (!pin || didAutoLoad.current) return;
    didAutoLoad.current = true;
    load(pin);
  }, [pin, load]);

  function submitPin(e: FormEvent) {
    e.preventDefault();
    const limpio = pinInput.trim();
    if (!limpio) return;
    setAuthError(null);
    setPin(limpio);
    setPinInput("");
    load(limpio);
  }

  /** Guarda el nivel si cambió. Devuelve false si falló. */
  async function saveDirt(job: Job, level: number): Promise<boolean> {
    if (!pin) return false;
    const res = await fetch(`/api/cleaner/bookings/${job.id}/dirt`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-cleaner-pin": pin },
      body: JSON.stringify({ dirtLevel: level }),
    });
    if (res.status === 401) {
      setPin(null);
      return false;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErrors((e) => ({
        ...e,
        [job.id]:
          data.error === "noBase"
            ? "Esta reserva es anterior al nivel de suciedad: su precio no se puede cambiar desde aquí."
            : data.error === "notPending"
              ? "Este trabajo ya está marcado como hecho."
              : "No se pudo guardar. Intenta de nuevo.",
      }));
      return false;
    }
    return true;
  }

  async function guardarNivel(job: Job) {
    const level = draft[job.id];
    if (level === undefined) return;
    setBusyId(job.id);
    setErrors((e) => ({ ...e, [job.id]: "" }));
    const ok = await saveDirt(job, level);
    setBusyId(null);
    if (ok && pin) load(pin);
  }

  async function marcarHecho(job: Job) {
    if (!pin) return;
    setBusyId(job.id);
    setErrors((e) => ({ ...e, [job.id]: "" }));

    // Si quedó un nivel sin guardar, se guarda PRIMERO: marcar el trabajo
    // como hecho congela el precio (la ruta de suciedad exige
    // `status = 'reservado'`), así que al revés se perdería el ajuste.
    const pendiente = draft[job.id];
    if (pendiente !== undefined && pendiente !== (job.dirt_level ?? pendiente)) {
      const ok = await saveDirt(job, pendiente);
      if (!ok) {
        setBusyId(null);
        return;
      }
    }

    const res = await fetch(`/api/cleaner/bookings/${job.id}/complete`, {
      method: "POST",
      headers: { "x-cleaner-pin": pin },
    });
    setBusyId(null);

    if (res.status === 401) {
      setPin(null);
      return;
    }
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setErrors((e) => ({
        ...e,
        [job.id]:
          data.error === "notPending"
            ? "Este trabajo ya estaba marcado como hecho."
            : "No se pudo marcar. Intenta de nuevo.",
      }));
      return;
    }
    load(pin);
  }

  // ── Sin PIN: el formulario y nada más ────────────────────────────
  if (!pin) {
    return (
      <main className="mx-auto w-full max-w-md px-5 py-16">
        <h1 className="text-h2 font-bold text-text">Trabajos del día</h1>
        <p className="mt-2 text-small text-text-muted">
          Escribe el PIN que te dio el negocio.
        </p>

        <form onSubmit={submitPin} className="mt-6 flex flex-col gap-3">
          <input
            type="password"
            value={pinInput}
            onChange={(e) => setPinInput(e.currentTarget.value)}
            autoComplete="off"
            aria-label="PIN"
            placeholder="PIN"
            className="h-12 w-full rounded-md border-2 border-border bg-surface px-4 text-body text-text"
          />
          <button
            type="submit"
            className="h-12 w-full rounded-pill bg-accent text-body font-semibold text-on-accent transition-colors hover:bg-accent-hover"
          >
            Entrar
          </button>
        </form>

        {authError && <p className="mt-3 text-small text-error">{authError}</p>}
      </main>
    );
  }

  // ── Con PIN: la lista ────────────────────────────────────────────
  return (
    <main className="mx-auto w-full max-w-xl px-5 py-10">
      <div className="flex items-baseline justify-between gap-4">
        <h1 className="text-h2 font-bold text-text">Trabajos del día</h1>
        <button
          type="button"
          onClick={() => load(pin)}
          className="text-small font-semibold text-accent hover:text-accent-soft"
        >
          {loading ? "Cargando…" : "Actualizar"}
        </button>
      </div>

      {loadError && <p className="mt-4 text-small text-error">{loadError}</p>}

      {jobs && jobs.length === 0 && (
        <p className="mt-8 text-body text-text-muted">
          No hay trabajos pendientes.
        </p>
      )}

      <ul className="mt-6 flex flex-col gap-4">
        {(jobs ?? []).map((job) => {
          const guardado = job.dirt_level ?? DIRT_LEVEL.default;
          const nivel = draft[job.id] ?? guardado;
          const nuevoTotal = totalWith(job, nivel);
          const cambio = nuevoTotal !== job.total_cents;

          return (
            <li
              key={job.id}
              className="rounded-lg border-2 border-border bg-surface p-5"
            >
              <p className="text-small font-semibold uppercase tracking-wider text-text-faint">
                {job.when_label}
              </p>
              <p className="mt-2 text-h3 font-semibold text-text">
                {job.contact_address}
              </p>
              <p className="mt-1 text-small text-text-muted">
                {job.contact_name} ·{" "}
                <a href={`tel:${job.contact_phone}`} className="text-accent">
                  {job.contact_phone}
                </a>
              </p>
              <p className="mt-1 text-small text-text-muted">
                {job.bedrooms} hab · {job.full_baths} baños
                {job.half_baths > 0 ? ` · ${job.half_baths} medios` : ""}
              </p>

              {job.contact_notes && (
                <p className="mt-3 rounded-md bg-bg-alt px-4 py-3 text-small text-text">
                  {job.contact_notes}
                </p>
              )}

              {/* Nivel de suciedad */}
              <div className="mt-5 border-t border-border pt-4">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-small font-semibold text-text">
                    Nivel de suciedad
                  </span>
                  <span className="text-h3 font-black tabular-nums text-accent">
                    {nivel}
                  </span>
                </div>

                {job.base_cents ? (
                  <>
                    <input
                      type="range"
                      min={DIRT_LEVEL.min}
                      max={DIRT_LEVEL.max}
                      step={1}
                      value={nivel}
                      onChange={(e) => {
                        // El valor se lee ANTES de llamar a setDraft, y no es
                        // estilo: la función que se le pasa a un setState
                        // corre DESPUÉS, durante el render, y para entonces
                        // React ya ha puesto `currentTarget` a null. Leerlo
                        // ahí dentro revienta la pantalla entera
                        // ("Cannot read properties of null"). Comprobado
                        // moviendo el control varias veces seguidas.
                        const valor = Number(e.currentTarget.value);
                        setDraft((d) => ({ ...d, [job.id]: valor }));
                      }}
                      aria-label="Nivel de suciedad"
                      aria-valuetext={`${nivel} — ${BAND_LABEL[bandFor(nivel).id]}`}
                      className="mt-3 h-11 w-full cursor-pointer accent-[var(--brand-accent)]"
                    />
                    <p className="text-small text-text-muted">
                      {BAND_LABEL[bandFor(nivel).id]}
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-small text-text-faint">
                    Reserva anterior al nivel de suciedad: su precio no se
                    cambia desde aquí.
                  </p>
                )}

                {/* El total antes y el de después, uno al lado del otro: es
                    lo único que deja ver de verdad qué hace mover el nivel. */}
                <div className="mt-4 flex items-baseline justify-between gap-3">
                  <span className="text-small text-text-muted">Total</span>
                  <span className="flex items-baseline gap-2 tabular-nums">
                    {cambio && (
                      <span className="text-small text-text-faint line-through">
                        {money(job.total_cents)}
                      </span>
                    )}
                    <span className="text-h3 font-bold text-text">
                      {money(nuevoTotal)}
                    </span>
                  </span>
                </div>
              </div>

              {errors[job.id] && (
                <p className="mt-3 text-small text-error">{errors[job.id]}</p>
              )}

              <div className="mt-4 flex flex-col gap-2">
                {cambio && (
                  <button
                    type="button"
                    disabled={busyId === job.id}
                    onClick={() => guardarNivel(job)}
                    className="h-12 w-full rounded-pill border-2 border-border-strong text-small font-semibold text-text transition-colors hover:bg-surface-hover disabled:opacity-50"
                  >
                    Guardar nivel ({money(nuevoTotal)})
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyId === job.id}
                  onClick={() => marcarHecho(job)}
                  className="h-12 w-full rounded-pill bg-accent text-body font-semibold text-on-accent transition-colors hover:bg-accent-hover disabled:opacity-50"
                >
                  {busyId === job.id ? "Guardando…" : "Marcar trabajo hecho"}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
