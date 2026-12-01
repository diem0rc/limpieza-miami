import Image from "next/image";
import { BRAND } from "@/config/brand.config";

/**
 * Muestra el logo si `BRAND.logoPath` existe; si no, el nombre en texto.
 * Cuando llegue el logo definitivo basta con apuntar `logoPath` en
 * brand.config.ts y todo el sitio pasa a mostrarlo.
 */
export default function BrandMark({
  className = "",
  sizes,
}: {
  className?: string;
  /**
   * Ancho real al que se va a pintar, en sintaxis de `sizes`.
   *
   * HACE FALTA cuando el logo se muestra GRANDE, y no es un detalle de
   * rendimiento sino de nitidez. Sin `sizes`, `next/image` arma el srcset a
   * partir del `width` de abajo (161) y solo ofrece variantes de 256 y 384
   * píxeles. En el header eso sobra; en la animación de entrada, donde el
   * logo ocupa media pantalla, el navegador estiraba esos 384 px hasta más
   * de 2000 en una pantalla Retina — cinco veces su tamaño. De ahí que se
   * viera borroso.
   *
   * Con `sizes`, Next pasa a ofrecer variantes grandes y el navegador baja
   * la que de verdad necesita. Ojo con el techo: el archivo mide 1288 px de
   * ancho, así que pintarlo a más de ~644 px en una pantalla Retina vuelve
   * a ser estirar. Para ir más grande hace falta un archivo mejor (un SVG
   * o un PNG de más resolución del diseñador), no más código.
   */
  sizes?: string;
}) {
  if (BRAND.logoPath) {
    return (
      <Image
        src={BRAND.logoPath}
        alt={BRAND.name}
        // Proporción real del archivo (1288×864 ≈ 3:2, no una tira ancha).
        // Declarar la proporción que no es no distorsiona el logo — con
        // `w-auto`, el ancho se calcula a partir de esta relación.
        width={161}
        height={108}
        sizes={sizes}
        priority
        className={`h-10 w-auto ${className}`}
      />
    );
  }

  return (
    <span className={`text-h3 font-bold tracking-tight text-text ${className}`}>
      {BRAND.name}
    </span>
  );
}
