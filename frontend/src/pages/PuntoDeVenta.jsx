import { useEffect, useMemo, useRef, useState } from 'react'
import { buscarProductoPorNfc, getProductos } from '../services/productosService'
import { registrarVenta } from '../services/ventasService'
import CarritoItem from '../components/CarritoItem'
import ReciboModal from '../components/ReciboModal'
import styles from './PuntoDeVenta.module.css'

export default function PuntoDeVenta() {
	const [productos, setProductos] = useState([])
	const [carrito, setCarrito] = useState([])
	const [busqueda, setBusqueda] = useState('')
	const [cargando, setCargando] = useState(true)
	const [procesando, setProcesando] = useState(false)
	const [error, setError] = useState('')
	const [venta, setVenta] = useState(null)
	const [scannerConectado, setScannerConectado] = useState(false)
	const readerRef = useRef(null)
	const portRef = useRef(null)

	useEffect(() => {
		getProductos()
			.then(({ data }) => setProductos(data))
			.catch(() => setError('No se pudo cargar el catálogo.'))
			.finally(() => setCargando(false))
	}, [])

	useEffect(() => () => { readerRef.current?.cancel() }, [])

	const disponibles = useMemo(() => productos.filter(producto => {
		const tieneStock = producto.stock > 0
		const tieneNfc = producto.codigo_nfc
		const noVencido = !producto.dias_restantes || producto.dias_restantes >= 0
		const coincideBusqueda = producto.nombre.toLowerCase().includes(busqueda.toLowerCase())
		return tieneStock && tieneNfc && noVencido && coincideBusqueda
	}), [productos, busqueda])

	const total = carrito.reduce((sum, item) => sum + Number(item.precio) * item.cantidad, 0)

	const agregarAlCarrito = producto => {
		setError('')
		setCarrito(actual => {
			const existente = actual.find(item => item.id === producto.id)
			if (existente) {
				return actual.map(item => item.id === producto.id
					? { ...item, cantidad: Math.min(item.stock, item.cantidad + 1) }
					: item)
			}
			return [...actual, { ...producto, cantidad: 1 }]
		})
	}

	const agregarProductoNfc = async codigo => {
		if (codigo.trim().startsWith('ERROR:')) {
			setError(codigo.trim().replace(/^ERROR:\s*/i, ''))
			return
		}
		const coincidencia = codigo.match(/UID\s*[:=]\s*([0-9A-Fa-f\s]+)/i)
		if (!coincidencia) return
		const codigoLimpio = coincidencia[1].replace(/\s+/g, '').trim().toUpperCase()
		if (!codigoLimpio || !/^[0-9A-F]{8,20}$/.test(codigoLimpio)) return
		try {
			const { data } = await buscarProductoPorNfc(codigoLimpio)
			if (data.stock < 1) throw new Error(`'${data.nombre}' no tiene existencias.`)
			agregarAlCarrito(data)
		} catch (err) {
			setError(err.response?.data?.detail || err.message || 'No se pudo leer el producto NFC.')
		}
	}

	const conectarScanner = async () => {
		if (!('serial' in navigator)) {
			setError('Tu navegador no permite Web Serial. Usa Chrome o Edge para conectar Arduino.')
			return
		}
		try {
			const puertosAutorizados = await navigator.serial.getPorts()
			const port = puertosAutorizados.length === 1
				? puertosAutorizados[0]
				: await navigator.serial.requestPort()
			portRef.current = port
			await port.open({ baudRate: 9600 })
			const reader = port.readable.getReader()
			readerRef.current = reader
			setScannerConectado(true)
			setError('')
			const decoder = new TextDecoder()
			let buffer = ''
			while (true) {
				const { value, done } = await reader.read()
				if (done) break
				buffer += decoder.decode(value, { stream: true })
				const lineas = buffer.split(/\r?\n/)
				buffer = lineas.pop() || ''
				for (const linea of lineas) await agregarProductoNfc(linea)
			}
			reader.releaseLock()
			await port.close()
		} catch (err) {
			if (err.name !== 'AbortError') {
				const detalle = err.name === 'InvalidStateError'
					? 'El puerto está ocupado. Cierra el Monitor Serial de Arduino IDE y vuelve a intentar.'
					: err.name === 'NotFoundError'
						? 'No se seleccionó ningún puerto Arduino.'
						: err.name === 'SecurityError'
							? 'Chrome bloqueó el acceso al puerto. Abre el sistema desde http://localhost.'
							: err.name === 'NetworkError'
								? 'Se perdió la conexión con Arduino. Desconéctalo y vuelve a conectarlo.'
								: 'No se pudo conectar con el lector NFC.'
				setError(err.message ? `${detalle} (${err.message})` : detalle)
			}
		} finally {
			const reader = readerRef.current
			const portActual = portRef.current
			try { reader?.releaseLock() } catch {}
			try { if (portActual?.readable || portActual?.writable) await portActual.close() } catch {}
			readerRef.current = null
			portRef.current = null
			setScannerConectado(false)
		}
	}

	const desconectarScanner = () => readerRef.current?.cancel()

	const cambiarCantidad = (id, cantidad) => {
		setCarrito(actual => actual.map(item => item.id === id ? { ...item, cantidad } : item))
	}

	const finalizarVenta = async () => {
		if (!carrito.length) return
		setProcesando(true)
		setError('')
		try {
			const { data } = await registrarVenta(carrito.map(item => ({ producto_id: item.id, cantidad: item.cantidad })))
			setVenta(data)
			setProductos(actual => actual.map(producto => {
				const vendido = carrito.find(item => item.id === producto.id)
				return vendido ? { ...producto, stock: producto.stock - vendido.cantidad } : producto
			}))
			setCarrito([])
		} catch (err) {
			setError(err.response?.data?.detail || 'No se pudo registrar la venta.')
		} finally {
			setProcesando(false)
		}
	}

	return (
		<div className={styles.page}>
			<header className={styles.header}>
				<div><p className={styles.kicker}>OPERACIÓN DE CAJA</p><h1>Punto de venta</h1></div>
				<div className={styles.headerActions}>
					<button type="button" className={styles.scannerButton} onClick={scannerConectado ? desconectarScanner : conectarScanner}>
						{scannerConectado ? 'Desconectar lector NFC' : 'Conectar lector NFC'}
					</button>
					<span className={styles.status}>● Catálogo conectado</span>
				</div>
			</header>
			<div className={styles.content}>
				<section className={styles.catalog}>
					<div className={styles.sectionHeader}><h2>Productos</h2><span>{disponibles.length} disponibles</span></div>
					<input className={styles.search} value={busqueda} onChange={event => setBusqueda(event.target.value)} placeholder="Buscar producto..." />
					{cargando && <p className={styles.message}>Cargando productos...</p>}
					{!cargando && !disponibles.length && <p className={styles.message}>No hay productos disponibles.</p>}
					<div className={styles.products}>
						{disponibles.map(producto => (
							<button type="button" className={styles.product} key={producto.id} onClick={() => agregarAlCarrito(producto)}>
								<span className={styles.category}>{producto.categoria || 'Producto'}</span>
								<strong>{producto.nombre}</strong>
								<span className={styles.productFooter}><b>Q {Number(producto.precio).toFixed(2)}</b><small>{producto.stock} en stock</small></span>
							</button>
						))}
					</div>
				</section>
				<aside className={styles.cart}>
					<div className={styles.sectionHeader}><h2>Carrito</h2><span>{carrito.length} productos</span></div>
					{!carrito.length ? <p className={styles.empty}>Selecciona productos para comenzar una venta.</p> : <div className={styles.cartItems}>{carrito.map(item => <CarritoItem key={item.id} item={item} onChange={cantidad => cambiarCantidad(item.id, cantidad)} onRemove={() => setCarrito(actual => actual.filter(row => row.id !== item.id))} />)}</div>}
					<div className={styles.summary}><span>Total</span><strong>Q {total.toFixed(2)}</strong></div>
					{error && <p className={styles.error}>{error}</p>}
					<button type="button" className={styles.checkout} disabled={!carrito.length || procesando} onClick={finalizarVenta}>{procesando ? 'Registrando...' : 'Finalizar venta'}</button>
				</aside>
			</div>
			<ReciboModal venta={venta} onClose={() => setVenta(null)} />
		</div>
	)
}
