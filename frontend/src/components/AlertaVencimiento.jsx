import styles from './AlertaVencimiento.module.css'

/**
 * Muestra el estado de vencimiento de un producto.
 * - Rojo:     ya venció (dias_restantes < 0)
 * - Naranja:  vence en menos de 30 días
 * - Verde:    más de 30 días restantes
 * - Gris:     sin fecha registrada
 */
export default function AlertaVencimiento({ diasRestantes }) {
  if (diasRestantes === null || diasRestantes === undefined) {
    return <span className={`${styles.badge} ${styles.sinFecha}`}>Sin fecha</span>
  }

  if (diasRestantes < 0) {
    return (
      <span className={`${styles.badge} ${styles.vencido}`}>
        ⚠ Vencido hace {Math.abs(diasRestantes)} días
      </span>
    )
  }

  if (diasRestantes === 0) {
    return (
      <span className={`${styles.badge} ${styles.vencido}`}>
        ⚠ Vence hoy
      </span>
    )
  }

  if (diasRestantes <= 30) {
    return (
      <span className={`${styles.badge} ${styles.proximo}`}>
        ⏱ {diasRestantes} días restantes
      </span>
    )
  }

  return (
    <span className={`${styles.badge} ${styles.vigente}`}>
      ✓ {diasRestantes} días
    </span>
  )
}