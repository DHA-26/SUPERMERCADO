import { useState, useEffect, useMemo } from 'react'
import {
  getProductos,
  getCategorias,
  crearProducto,
  editarProducto,
  eliminarProducto,
  renombrarCategoria,
  eliminarCategoria,
} from '../services/productosService'
import AlertaVencimiento from '../components/AlertaVencimiento'
import ProductoModal     from '../components/ProductoModal'
import styles from './Inventario.module.css'

export default function Inventario() {
  const [productos, setProductos]       = useState([])
  const [categorias, setCategorias]     = useState([])
  const [cargando,  setCargando]        = useState(true)
  const [error,     setError]           = useState('')
  const [modalAbierto, setModalAbierto] = useState(false)
  const [productoEditar, setProductoEditar] = useState(null)
  const [guardando, setGuardando]       = useState(false)
  const [modalError, setModalError]     = useState('')
  const [busqueda,   setBusqueda]       = useState('')
  const [categoria,  setCategoria]      = useState('')
  const [soloAlerta, setSoloAlerta]     = useState(false)
  const [eliminandoId, setEliminandoId] = useState(null)
  const [gestionCategorias, setGestionCategorias] = useState(false)
  const [categoriaEditando, setCategoriaEditando] = useState(null)
  const [nuevoNombreCategoria, setNuevoNombreCategoria] = useState('')
  const [fechaDesde, setFechaDesde]     = useState('')
  const [fechaHasta, setFechaHasta]     = useState('')

  const cargarProductos = async () => {
    setCargando(true)
    setError('')
    try {
      const [{ data: productosData }, { data: categoriasData }] = await Promise.all([
        getProductos(),
        getCategorias(),
      ])
      setProductos(productosData)
      setCategorias(categoriasData)
    } catch {
      setError('No se pudo cargar el inventario. Verifica tu conexión.')
    } finally {
      setCargando(false)
    }
  }

  useEffect(() => { cargarProductos() }, [])

  const productosFiltrados = useMemo(() => {
    return productos.filter(p => {
      const coincideNombre    = p.nombre.toLowerCase().includes(busqueda.toLowerCase())
      const coincideCategoria = !categoria || p.categoria === categoria
      const coincideAlerta    = !soloAlerta || (p.dias_restantes !== null && p.dias_restantes <= 30)
      
      // Filtro de fecha
      let coincideFecha = true
      if (p.fecha_vencimiento) {
        const fechaProducto = new Date(p.fecha_vencimiento + 'T00:00:00')
        if (fechaDesde) {
          const desde = new Date(fechaDesde + 'T00:00:00')
          if (fechaProducto < desde) coincideFecha = false
        }
        if (fechaHasta && coincideFecha) {
          const hasta = new Date(fechaHasta + 'T23:59:59')
          if (fechaProducto > hasta) coincideFecha = false
        }
      } else {
        // Si no tiene fecha y hay filtro de fecha, no mostrar
        coincideFecha = !fechaDesde && !fechaHasta
      }
      
      return coincideNombre && coincideCategoria && coincideAlerta && coincideFecha
    })
  }, [productos, busqueda, categoria, soloAlerta, fechaDesde, fechaHasta])

  const totalAlertas = productos.filter(
    p => p.dias_restantes !== null && p.dias_restantes <= 30
  ).length

  const abrirCrear  = () => { setProductoEditar(null); setModalError(''); setModalAbierto(true) }
  const abrirEditar = (p) => { setProductoEditar(p);   setModalError(''); setModalAbierto(true) }
  const cerrarModal = () => { setModalAbierto(false); setProductoEditar(null); setModalError('') }

  const handleSubmit = async (data) => {
    setGuardando(true)
    setModalError('')
    try {
      if (productoEditar) { await editarProducto(productoEditar.id, data) }
      else                { await crearProducto(data) }
      cerrarModal()
      await cargarProductos()
    } catch (err) {
      setModalError(err.response?.data?.detail ?? 'Error al guardar el producto.')
    } finally {
      setGuardando(false)
    }
  }

  const handleEliminar = async (id) => {
    if (!window.confirm('¿Seguro que deseas eliminar este producto?')) return
    setEliminandoId(id)
    setError('')
    try {
      await eliminarProducto(id)
      setProductos(prev => prev.filter(p => p.id !== id))
    } catch (err) {
      const mensaje = err.response?.data?.detail ?? 'No se pudo eliminar el producto.'
      setError(mensaje)
    } finally {
      setEliminandoId(null)
    }
  }

  const handleRenombrarCategoria = async (categoriaAnterior) => {
    const nombreNuevo = nuevoNombreCategoria.trim()
    if (!nombreNuevo || nombreNuevo === categoriaAnterior) return
    try {
      await renombrarCategoria(categoriaAnterior, nombreNuevo)
      setCategoriaEditando(null)
      setNuevoNombreCategoria('')
      await cargarProductos()
    } catch (err) {
      setError(err.response?.data?.detail ?? 'No se pudo renombrar la categoría.')
    }
  }

  const handleEliminarCategoria = async (categoria) => {
    if (!window.confirm(`¿Eliminar la categoría "${categoria}"? Sus productos quedarán sin categoría.`)) return
    try {
      await eliminarCategoria(categoria)
      setCategoria('')
      await cargarProductos()
    } catch (err) {
      setError(err.response?.data?.detail ?? 'No se pudo eliminar la categoría.')
    }
  }

  const limpiarFiltros = () => {
    setBusqueda('')
    setCategoria('')
    setFechaDesde('')
    setFechaHasta('')
    setSoloAlerta(false)
  }

  const hayFiltrosActivos = Boolean(
    busqueda || categoria || fechaDesde || fechaHasta || soloAlerta
  )

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Inventario</h1>
          <p className={styles.subtitle}>
            {productos.length} productos registrados
            {totalAlertas > 0 && (
              <span className={styles.alertaBadge}>⚠ {totalAlertas} con alerta de vencimiento</span>
            )}
          </p>
        </div>
        <div className={styles.headerActions}>
          <button className={styles.btnCategorias} onClick={() => setGestionCategorias(prev => !prev)}>
            {gestionCategorias ? 'Cerrar categorías' : 'Gestionar categorías'}
          </button>
          <button className={styles.btnAgregar} onClick={abrirCrear}>+ Agregar producto</button>
        </div>
      </div>

      {gestionCategorias && (
        <div className={styles.categoriasPanel}>
          <div className={styles.categoriasHeader}>
            <div><strong>Categorías</strong><span>Renombra o elimina categorías sin borrar productos.</span></div>
          </div>
          <div className={styles.categoriasLista}>
            {categorias.length === 0 && <span className={styles.sinDato}>No hay categorías registradas.</span>}
            {categorias.map(cat => (
              <div className={styles.categoriaItem} key={cat}>
                {categoriaEditando === cat ? (
                  <input autoFocus value={nuevoNombreCategoria} onChange={event => setNuevoNombreCategoria(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') handleRenombrarCategoria(cat); if (event.key === 'Escape') setCategoriaEditando(null) }} />
                ) : <strong>{cat}</strong>}
                <div className={styles.categoriaAcciones}>
                  {categoriaEditando === cat ? (
                    <><button onClick={() => handleRenombrarCategoria(cat)}>Guardar</button><button onClick={() => setCategoriaEditando(null)}>Cancelar</button></>
                  ) : (
                    <><button onClick={() => { setCategoriaEditando(cat); setNuevoNombreCategoria(cat) }}>Renombrar</button><button className={styles.eliminarCategoria} onClick={() => handleEliminarCategoria(cat)}>Eliminar</button></>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <section className={styles.filtrosSection} aria-label="Filtros del inventario">
        <div className={styles.filtrosIntro}>
          <strong>Encuentra productos</strong>
          <span>Filtra por nombre, categoría o fecha de vencimiento.</span>
        </div>
        <div className={styles.filtros}>
          <label className={styles.filtroCampo}>
            Buscar producto
            <input
              type="text" className={styles.buscador}
              placeholder="Escribe el nombre..."
              value={busqueda} onChange={e => setBusqueda(e.target.value)}
            />
          </label>
          <label className={styles.filtroCampo}>
            Categoría
            <select className={styles.select} value={categoria} onChange={e => setCategoria(e.target.value)}>
              <option value="">Todas las categorías</option>
              {categorias.map(cat => <option key={cat} value={cat}>{cat}</option>)}
            </select>
          </label>
          <fieldset className={styles.rangoFechas}>
            <legend>Fecha de vencimiento</legend>
            <label>
              Desde
              <input
                type="date" className={styles.select}
                value={fechaDesde} max={fechaHasta || undefined}
                onChange={e => setFechaDesde(e.target.value)}
              />
            </label>
            <label>
              Hasta
              <input
                type="date" className={styles.select}
                value={fechaHasta} min={fechaDesde || undefined}
                onChange={e => setFechaHasta(e.target.value)}
              />
            </label>
          </fieldset>
          <label className={styles.checkLabel}>
            <input type="checkbox" checked={soloAlerta} onChange={e => setSoloAlerta(e.target.checked)} />
            Solo productos con alerta
          </label>

          <button
            type="button"
            className={styles.btnLimpiarFiltros}
            onClick={limpiarFiltros}
            disabled={!hayFiltrosActivos}
          >
            Limpiar filtros
          </button>
        </div>
        <p className={styles.ayudaFechas}>
          El rango incluye ambas fechas. Si eliges fechas, solo se muestran productos con vencimiento registrado.
        </p>
      </section>

      {cargando && <p className={styles.estado}>Cargando inventario...</p>}
      {error    && <p className={styles.estadoError}>{error}</p>}

      {!cargando && !error && (
        <div className={styles.tableWrapper}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Producto</th>
                <th>Categoría</th>
                <th>Precio</th>
                <th>Stock</th>
                <th>Vencimiento</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {productosFiltrados.length === 0 ? (
                <tr><td colSpan={7} className={styles.sinResultados}>No hay productos que coincidan con estos filtros. Prueba otros valores o selecciona “Limpiar filtros”.</td></tr>
              ) : (
                productosFiltrados.map(p => (
                  <tr key={p.id} className={
                    p.dias_restantes !== null && p.dias_restantes < 0 ? styles.rowVencido :
                    p.dias_restantes !== null && p.dias_restantes <= 30 ? styles.rowProximo : ''
                  }>
                    <td>
                      <div className={styles.nombreProducto}>{p.nombre}</div>
                      {p.codigo_nfc && <div className={styles.codigoNfc}>NFC: {p.codigo_nfc}</div>}
                    </td>
                    <td>{p.categoria ?? <span className={styles.sinDato}>—</span>}</td>
                    <td className={styles.precio}>Q {parseFloat(p.precio).toFixed(2)}</td>
                    <td><span className={p.stock === 0 ? styles.stockCero : ''}>{p.stock}</span></td>
                    <td>
                      {p.fecha_vencimiento
                        ? new Date(p.fecha_vencimiento + 'T00:00:00').toLocaleDateString('es-GT')
                        : <span className={styles.sinDato}>—</span>}
                    </td>
                    <td><AlertaVencimiento diasRestantes={p.dias_restantes} /></td>
                    <td>
                      <div className={styles.acciones}>
                        <button className={styles.btnEditar} onClick={() => abrirEditar(p)}>Editar</button>
                        <button className={styles.btnEliminar} onClick={() => handleEliminar(p.id)} disabled={eliminandoId === p.id}>
                          {eliminandoId === p.id ? '...' : 'Eliminar'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      <ProductoModal
        isOpen={modalAbierto} onClose={cerrarModal}
        onSubmit={handleSubmit} producto={productoEditar} loading={guardando}
        categorias={categorias}
      />
      {modalError && <div className={styles.toastError}>⚠  {modalError}</div>}
    </div>
  )
}