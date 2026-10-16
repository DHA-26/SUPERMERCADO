import { useEffect, useState } from 'react'
import { getVentas } from '../services/ventasService'
import api from '../services/api'
import styles from './Ventas.module.css'

export default function Ventas() {
  const [ventas, setVentas] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [fechaDesde, setFechaDesde] = useState('')
  const [fechaHasta, setFechaHasta] = useState('')
  const [usuarioId, setUsuarioId] = useState('')
  const [rol, setRol] = useState('')
  const [nombreUsuario, setNombreUsuario] = useState('')
  const [usuarios, setUsuarios] = useState([])

  useEffect(() => {
    setCargando(true)
    setError('')
    getVentas({ fecha_desde: fechaDesde || undefined, fecha_hasta: fechaHasta || undefined, usuario_id: usuarioId || undefined, rol: rol || undefined })
      .then(({ data }) => setVentas(data))
      .catch(() => setError('No se pudo cargar el historial de ventas.'))
      .finally(() => setCargando(false))
    api.get('/usuarios')
      .then(({ data }) => setUsuarios(data))
  }, [fechaDesde, fechaHasta, usuarioId, rol])

  const ventasFiltradas = ventas.filter(venta => venta.usuario.toLowerCase().includes(nombreUsuario.toLowerCase()))

  return (
    <div className={styles.page}>
      <header className={styles.header}><div><p className={styles.kicker}>HISTORIAL COMERCIAL</p><h1>Ventas</h1><p className={styles.subtitle}>{ventasFiltradas.length} transacciones registradas.</p></div></header>
      <section className={styles.filters}><label>Desde<input type="date" value={fechaDesde} onChange={event => setFechaDesde(event.target.value)} /></label><label>Hasta<input type="date" value={fechaHasta} onChange={event => setFechaHasta(event.target.value)} /></label><label>Rol<select value={rol} onChange={event => setRol(event.target.value)}><option value="">Todos los roles</option><option value="admin">Administrador</option><option value="cajero">Cajero</option><option value="bodeguero">Bodeguero</option></select></label><label>Usuario<select value={usuarioId} onChange={event => setUsuarioId(event.target.value)}><option value="">Todos los usuarios</option>{usuarios.filter(usuario => !rol || usuario.rol === rol).map(usuario => <option key={usuario.id} value={usuario.id}>{usuario.nombre} ({usuario.rol})</option>)}</select></label><label>Buscar nombre<input type="search" value={nombreUsuario} onChange={event => setNombreUsuario(event.target.value)} placeholder="Nombre..." /></label><button type="button" onClick={() => { setFechaDesde(''); setFechaHasta(''); setUsuarioId(''); setRol(''); setNombreUsuario('') }}>Limpiar filtros</button></section>
      {cargando && <p className={styles.message}>Cargando ventas...</p>}
      {error && <p className={styles.error}>{error}</p>}
      {!cargando && !error && <div className={styles.tableWrapper}><table><thead><tr><th>Venta</th><th>Fecha</th><th>Usuario</th><th>Rol</th><th>Unidades</th><th>Total</th></tr></thead><tbody>{ventasFiltradas.length === 0 ? <tr><td colSpan="6" className={styles.empty}>Aún no hay ventas registradas.</td></tr> : ventasFiltradas.map(venta => <tr key={venta.id}><td className={styles.id}>#{venta.id}</td><td>{new Date(venta.fecha).toLocaleString('es-GT')}</td><td>{venta.usuario}</td><td className={styles.role}>{venta.rol}</td><td>{venta.unidades}</td><td className={styles.total}>Q {venta.total.toFixed(2)}</td></tr>)}</tbody></table></div>}
    </div>
  )
}