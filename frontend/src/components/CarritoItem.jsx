import styles from './CarritoItem.module.css'

export default function CarritoItem({ item, onChange, onRemove }) {
	return (
		<div className={styles.item}>
			<div className={styles.info}>
				<strong>{item.nombre}</strong>
				<span>Q {Number(item.precio).toFixed(2)} c/u</span>
			</div>
			<div className={styles.controls}>
				<button type="button" onClick={() => onChange(Math.max(1, item.cantidad - 1))}>-</button>
				<span>{item.cantidad}</span>
				<button type="button" onClick={() => onChange(Math.min(item.stock, item.cantidad + 1))}>+</button>
				<button type="button" className={styles.remove} onClick={onRemove} aria-label={`Quitar ${item.nombre}`}>×</button>
			</div>
			<strong className={styles.subtotal}>Q {(Number(item.precio) * item.cantidad).toFixed(2)}</strong>
		</div>
	)
}
