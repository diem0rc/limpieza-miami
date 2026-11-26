import "server-only";
import { timingSafeEqual } from "node:crypto";

/**
 * El PIN de la limpiadora.
 *
 * POR QUÉ UN PIN Y NO UNA CUENTA. El panel del negocio
 * (`/admin/reservas`) usa Supabase Auth con la cuenta del dueño, y esa
 * cuenta lo ve TODO: precios de todas las reservas, correos de clientes,
 * reseñas, links de pago. La limpiadora no tiene por qué ver nada de eso, y
 * darle esa contraseña sería darle el negocio entero. Esta pantalla aparte
 * solo enseña los trabajos pendientes y solo deja hacer dos cosas: corregir
 * el nivel de suciedad y marcar el trabajo como hecho.
 *
 * LARGO MÍNIMO, Y NO ES CAPRICHO. Esto corre en funciones sin estado
 * compartido, así que no hay forma honesta de limitar los intentos: dos
 * peticiones a la vez caen en dos instancias distintas y ninguna sabe de la
 * otra. Lo que sí se puede es hacer que adivinar no valga la pena. Un PIN de
 * 4 dígitos son 10.000 combinaciones —cuestión de minutos—, así que el
 * servidor se niega a funcionar con menos de 10 caracteres. Si la variable
 * falta o es corta, NADIE entra: se prefiere que la pantalla no funcione a
 * que funcione mal.
 */
export const MIN_PIN_LENGTH = 10;

/** Para que la UI pueda decir "falta configurar" en vez de "PIN incorrecto". */
export function isCleanerPinConfigured(): boolean {
  return (process.env.CLEANER_PIN ?? "").length >= MIN_PIN_LENGTH;
}

export function isAuthorizedCleaner(request: Request): boolean {
  const expected = process.env.CLEANER_PIN ?? "";
  if (expected.length < MIN_PIN_LENGTH) return false;

  const given = request.headers.get("x-cleaner-pin") ?? "";

  // `timingSafeEqual` lanza si los buffers miden distinto, así que el largo
  // se compara antes. Eso filtra el largo del PIN, que no es un secreto
  // interesante; lo que importa es que comparar el CONTENIDO no se pueda
  // cronometrar carácter a carácter.
  const a = Buffer.from(given, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;

  return timingSafeEqual(a, b);
}
