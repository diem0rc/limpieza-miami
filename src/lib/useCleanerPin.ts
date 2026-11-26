"use client";

import { useSyncExternalStore } from "react";

/**
 * El PIN de la limpiadora, guardado en `sessionStorage` (dura mientras la
 * pestaña esté abierta).
 *
 * Mismo patrón exacto que `useAdminToken.ts`, y por el mismo motivo: leer
 * `sessionStorage` dentro de un `useEffect` obligaría a un `setState` que el
 * lint de este proyecto trata como ERROR
 * (`react-hooks/set-state-in-effect`). Con `useSyncExternalStore`, el
 * `getServerSnapshot` devuelve `null` y ese es también el primer valor en el
 * cliente, así que no hay desajuste de hidratación ni efecto que escribir.
 *
 * Son dos archivos y no uno genérico a propósito: son dos credenciales
 * distintas, de dos personas distintas, y que no compartan código hace
 * imposible que un cambio en una toque la otra sin querer.
 */
const PIN_KEY = "cleaner-pin";
const listeners = new Set<() => void>();

function readPin(): string | null {
  try {
    return sessionStorage.getItem(PIN_KEY);
  } catch {
    return null; // ventana privada o almacenamiento bloqueado
  }
}

function getServerSnapshot(): string | null {
  return null;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useCleanerPin(): [string | null, (value: string | null) => void] {
  const pin = useSyncExternalStore(subscribe, readPin, getServerSnapshot);

  function setPin(value: string | null) {
    try {
      if (value) sessionStorage.setItem(PIN_KEY, value);
      else sessionStorage.removeItem(PIN_KEY);
    } catch {
      // Sin almacenamiento, el PIN vive solo en memoria: sigue funcionando,
      // simplemente no sobrevive a un F5.
    }
    for (const listener of listeners) listener();
  }

  return [pin, setPin];
}
