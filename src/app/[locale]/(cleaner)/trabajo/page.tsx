import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import CleanerJobsView from "@/components/cleaner/CleanerJobsView";

/**
 * La pantalla de la limpiadora, protegida por PIN (ver src/lib/cleaner-auth.ts).
 *
 * El segmento va en español en los dos idiomas, como el resto del sitio, para
 * que un mismo enlace guardado en el teléfono funcione sin importar cómo se
 * abra.
 *
 * `noindex` por lo mismo que `/admin/reservas`: hoy el sitio entero ya es
 * indexable, así que esta página necesita decirlo por su cuenta. No contiene
 * nada sin PIN, pero no hay razón para que aparezca en una búsqueda.
 */
export const metadata: Metadata = {
  title: "Trabajos del día",
  robots: { index: false, follow: false },
};

export default async function TrabajoPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  return <CleanerJobsView />;
}
