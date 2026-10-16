import styles from './ReciboModal.module.css'

export default function ReciboModal({ venta, onClose }) {
	if (!venta) return null

	return (
		<div className={styles.backdrop} role="presentation" onClick={onClose}>
			<section className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="recibo-title" onClick={event => event.stopPropagation()}>
				<div className={styles.header}>
					<div>
						<p className={styles.eyebrow}>OSI MARKET</p>
						<h2 id="recibo-title">Venta completada</h2>
					</div>
					<button type="button" className={styles.close} onClick={onClose} aria-label="Cerrar recibo">×</button>
				</div>
				<p className={styles.number}>Recibo #{venta.id}</p>
				<div className={styles.items}>
					{venta.items.map(item => (
						<div className={styles.row} key={item.producto_id}>
							<span>{item.cantidad} × {item.nombre}</span>
							<strong>Q {item.subtotal.toFixed(2)}</strong>
						</div>
					))}
				</div>
				<div className={styles.total}><span>Total</span><strong>Q {venta.total.toFixed(2)}</strong></div>
				<button type="button" className={styles.done} onClick={onClose}>Nueva venta</button>
			</section>
		</div>
	)
}
