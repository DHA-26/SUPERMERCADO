import { useEffect, useRef, useState } from 'react'
import { asociarNfc, getProductos } from '../services/productosService'
import styles from './Scanner.module.css'

export default function Scanner() {
  const [productos, setProductos] = useState([])
  const [codigo, setCodigo] = useState('')
  const [productoId, setProductoId] = useState('')
  const [conectado, setConectado] = useState(false)
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState('')
  const [ultimaLectura, setUltimaLectura] = useState('')
  const readerRef = useRef(null)
  const portRef = useRef(null)

  const cargarProductos = () => getProductos()
    .then(({ data }) => setProductos(data))
    .catch(() => setError('No se pudieron cargar los productos.'))
    .finally(() => setCargando(false))

  useEffect(() => {
    cargarProductos()
    return () => readerRef.current?.cancel()
  }, [])

  const procesarCodigo = valor => {
    const linea = valor.trim()
    if (!linea) return
    
    setUltimaLectura(linea)

    if (linea.startsWith('ERROR:')) {
      setError(linea.replace(/^ERROR:\s*/i, ''))
      return
    }
    
    // Buscar líneas que contengan UID: seguido de hexadecimales
    const coincidencia = linea.match(/UID\s*[:=]\s*([0-9A-Fa-f\s]+)/i)
    if (coincidencia) {
      // Limpiar: eliminar espacios y convertir a mayúsculas
      const limpio = coincidencia[1].replace(/\s+/g, '').trim().toUpperCase()
      
      // Validar que sea un UID válido (4-10 bytes, 8-20 caracteres hexadecimales)
      if (/^[0-9A-F]{8,20}$/.test(limpio)) {
        setCodigo(limpio)
        setMensaje('✓ Tarjeta leída correctamente. Selecciona el producto que deseas asociar.')
        setError('')
      }
    } else if (linea.includes('initialized') || linea.includes('Ready')) {
      // Ignorar mensajes de inicialización del Arduino
      return
    }
  }

  const conectar = async () => {
    if (!('serial' in navigator)) {
      setError('Usa Chrome o Edge para conectar Arduino desde la página.')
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
      setConectado(true)
      setMensaje('Lector conectado. Acerca una tarjeta NFC.')
      const decoder = new TextDecoder()
      let buffer = ''
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const lineas = buffer.split(/\r?\n/)
        buffer = lineas.pop() || ''
        lineas.forEach(procesarCodigo)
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
              ? 'Chrome bloqueó el acceso al puerto. Abre el sistema desde http://localhost:5173.'
              : err.name === 'NetworkError'
                ? 'No se pudo abrir COM3. Desconecta y vuelve a conectar el Arduino.'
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
      setConectado(false)
    }
  }

  const desconectar = () => readerRef.current?.cancel()

  const asociarTarjeta = async event => {
    event.preventDefault()
    if (!codigo || !productoId) return
    setGuardando(true)
    setError('')
    try {
      await asociarNfc(productoId, codigo)
      setMensaje('Tarjeta asociada correctamente al producto.')
      await cargarProductos()
    } catch (err) {
      setError(err.response?.data?.detail || 'No se pudo asociar la tarjeta.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div><p className={styles.kicker}>CONFIGURACIÓN DE HARDWARE</p><h1>Escáner NFC</h1><p className={styles.subtitle}>Registra una tarjeta y asígnala a un producto sin consultar el código manualmente.</p></div>
        <button type="button" className={styles.connect} onClick={conectado ? desconectar : conectar}>{conectado ? 'Desconectar lector' : 'Conectar lector'}</button>
      </header>
      <section className={styles.panel}>
        <div className={styles.readBox}>
          <span className={styles.icon}>NFC</span>
          <h2>{codigo ? 'Tarjeta detectada' : conectado ? 'Esperando tarjeta...' : 'Lector desconectado'}</h2>
          <p>Acerca la tarjeta al lector RC522 para capturar su UID.</p>
          <strong className={styles.uid}>{codigo || 'Sin código'}</strong>
          {ultimaLectura && <small className={styles.lastRead}>Última línea recibida: {ultimaLectura}</small>}
        </div>
        <form className={styles.form} onSubmit={asociarTarjeta}>
          <label htmlFor="producto">Producto</label>
          <select id="producto" value={productoId} onChange={event => setProductoId(event.target.value)} disabled={!codigo || cargando}>
            <option value="">Selecciona un producto</option>
            {productos.map(producto => <option key={producto.id} value={producto.id}>{producto.nombre} {producto.codigo_nfc ? `(NFC: ${producto.codigo_nfc})` : ''}</option>)}
          </select>
          <button type="submit" className={styles.save} disabled={!codigo || !productoId || guardando}>{guardando ? 'Guardando...' : 'Asociar tarjeta al producto'}</button>
          {mensaje && <p className={styles.success}>{mensaje}</p>}
          {error && <p className={styles.error}>{error}</p>}
        </form>
      </section>
      <section className={styles.list}>
        <div className={styles.listHeader}><h2>Tarjetas registradas</h2><span>{productos.filter(producto => producto.codigo_nfc).length} asociadas</span></div>
        {productos.filter(producto => producto.codigo_nfc).map(producto => <div className={styles.registered} key={producto.id}><strong>{producto.nombre}</strong><code>{producto.codigo_nfc}</code><span>{producto.categoria || 'Sin categoría'}</span></div>)}
      </section>
    </div>
  )
}