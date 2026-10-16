import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../services/api'
import { useAuth } from '../context/AuthContext'
import { getResumenVentas } from '../services/ventasService'
import { getProductos, getVencimientos } from '../services/productosService'
import styles from './Dashboard.module.css'

export default function Dashboard() {
  const { permisos, isAdmin } = useAuth()
  const [resumen, setResumen] = useState(null)
  const [errorResumen, setErrorResumen] = useState('')
  const [errorProductos, setErrorProductos] = useState('')
  const [cargandoResumen, setCargandoResumen] = useState(true)
  const [cargandoProductos, setCargandoProductos] = useState(true)
  const [fechaDesde, setFechaDesde] = useState('')
  const [fechaHasta, setFechaHasta] = useState('')
  const [rangoAplicado, setRangoAplicado] = useState({ fechaDesde: '', fechaHasta: '' })
  const [productos, setProductos] = useState([])
  const [vencimientos, setVencimientos] = useState([])
  const [reporte, setReporte] = useState(null)
  const [cargandoReporte, setCargandoReporte] = useState(false)
  const [descargandoExcel, setDescargandoExcel] = useState(false)
  const [errorReporte, setErrorReporte] = useState('')
  const [reporteFechaDesde, setReporteFechaDesde] = useState('')
  const [reporteFechaHasta, setReporteFechaHasta] = useState('')

  useEffect(() => {
    setCargandoResumen(true)
    setErrorResumen('')
    getResumenVentas({
      fecha_desde: rangoAplicado.fechaDesde || undefined,
      fecha_hasta: rangoAplicado.fechaHasta || undefined,
    })
      .then(resumenResponse => {
        setResumen(resumenResponse.data)
      })
      .catch(errorResponse => {
        setResumen(null)
        setErrorResumen(errorResponse.response?.data?.detail || 'No se pudo cargar el resumen. Verifica tu conexión e inténtalo de nuevo.')
      })
      .finally(() => setCargandoResumen(false))
  }, [rangoAplicado])

  useEffect(() => {
    Promise.all([getProductos(), getVencimientos()])
      .then(([productosResponse, vencimientosResponse]) => {
        setProductos(productosResponse.data)
        setVencimientos(vencimientosResponse.data)
      })
      .catch(() => setErrorProductos('No se pudieron cargar los productos. Verifica tu conexión e inténtalo de nuevo.'))
      .finally(() => setCargandoProductos(false))
  }, [])

  const rangoInvalido = Boolean(fechaDesde && fechaHasta && fechaDesde > fechaHasta)
  const fechasPendientes = fechaDesde !== rangoAplicado.fechaDesde || fechaHasta !== rangoAplicado.fechaHasta
  const aplicarFechas = event => {
    event.preventDefault()
    if (rangoInvalido || !fechasPendientes) return
    setRangoAplicado({ fechaDesde, fechaHasta })
  }
  const limpiarFechas = () => {
    setFechaDesde('')
    setFechaHasta('')
    setRangoAplicado({ fechaDesde: '', fechaHasta: '' })
  }
  const productosPocoStock = productos
    .filter(producto => producto.stock <= 5)
    .sort((a, b) => a.stock - b.stock)
  const productosPocoStockVisibles = productosPocoStock.slice(0, 5)
  const formatoFecha = fecha => new Date(`${fecha}T00:00:00`).toLocaleDateString('es-GT')
  const descripcionRango = rangoAplicado.fechaDesde && rangoAplicado.fechaHasta
    ? `del ${formatoFecha(rangoAplicado.fechaDesde)} al ${formatoFecha(rangoAplicado.fechaHasta)}`
    : rangoAplicado.fechaDesde
      ? `desde ${formatoFecha(rangoAplicado.fechaDesde)}`
      : rangoAplicado.fechaHasta
        ? `hasta ${formatoFecha(rangoAplicado.fechaHasta)}`
        : 'en todo el historial'

  const parametrosReporte = {
    fecha_desde: reporteFechaDesde || undefined,
    fecha_hasta: reporteFechaHasta || undefined,
  }
  const periodoReporteInvalido = Boolean(
    reporteFechaDesde && reporteFechaHasta && reporteFechaDesde > reporteFechaHasta,
  )
  const descripcionPeriodoReporte = reporteFechaDesde && reporteFechaHasta
    ? `del ${formatoFecha(reporteFechaDesde)} al ${formatoFecha(reporteFechaHasta)}`
    : reporteFechaDesde
      ? `desde ${formatoFecha(reporteFechaDesde)}`
      : reporteFechaHasta
        ? `hasta ${formatoFecha(reporteFechaHasta)}`
        : 'todo el historial de ventas'

  const prepararReportePdf = async () => {
    if (periodoReporteInvalido) return
    setCargandoReporte(true)
    setErrorReporte('')
    try {
      const { data } = await api.get('/reportes/', { params: parametrosReporte })
      setReporte(data)
    } catch (error) {
      setErrorReporte(error.response?.data?.detail || 'No se pudo preparar el reporte PDF.')
    } finally {
      setCargandoReporte(false)
    }
  }

  const descargarReporteExcel = async () => {
    if (periodoReporteInvalido) return
    setDescargandoExcel(true)
    setErrorReporte('')
    try {
      const { data } = await api.get('/reportes/excel', {
        params: parametrosReporte,
        responseType: 'blob',
      })
      const url = window.URL.createObjectURL(data)
      const link = document.createElement('a')
      link.href = url
      link.download = `OsiMarket-Reporte-${reporteFechaDesde || 'inicio'}-${reporteFechaHasta || 'hoy'}.xlsx`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => window.URL.revokeObjectURL(url), 1000)
    } catch (error) {
      setErrorReporte(error.response?.data?.detail || 'No se pudo descargar el reporte Excel.')
    } finally {
      setDescargandoExcel(false)
    }
  }

  const cerrarReporte = () => setReporte(null)
  const imprimirReporte = () => window.print()
  const limpiarPeriodoReporte = () => {
    setReporteFechaDesde('')
    setReporteFechaHasta('')
    setErrorReporte('')
  }
  const formatoFechaReporte = value => {
    if (!value) return 'Sin fecha'
    const fecha = new Date(value.replace(' ', 'T'))
    if (Number.isNaN(fecha.getTime())) return value
    return value.includes('T')
      ? fecha.toLocaleString('es-GT')
      : fecha.toLocaleDateString('es-GT')
  }

  const metricas = resumen ? [
    ['Ventas en el período', resumen.total_ventas, descripcionRango],
    ['Ingresos del período', `Q ${resumen.ingresos_totales.toFixed(2)}`, descripcionRango],
    ['Productos por revisar', resumen.vencimientos, 'vencidos o próximos a vencer'],
    ['Productos con poco stock', resumen.stock_bajo, '5 unidades o menos'],
  ] : []

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.kicker}>RESUMEN DEL NEGOCIO</p>
          <h1 className={styles.title}>Dashboard</h1>
          <p className={styles.subtitle}>Consulta las ventas y detecta productos que necesitan atención.</p>
        </div>
        <span className={styles.live}>Resumen general</span>
      </header>

      <form className={styles.salesSection} aria-labelledby="sales-title" onSubmit={aplicarFechas}>
        <div className={styles.sectionHeader}>
          <div>
            <h2 id="sales-title">Ventas</h2>
            <p>Elige las fechas que quieres consultar. Las ventas e ingresos se actualizarán con ese rango.</p>
          </div>
        </div>
        <div className={styles.dateFilters}>
          <label>
            Desde
            <input
              type="date"
              value={fechaDesde}
              max={fechaHasta || undefined}
              onChange={event => setFechaDesde(event.target.value)}
            />
          </label>
          <label>
            Hasta
            <input
              type="date"
              value={fechaHasta}
              min={fechaDesde || undefined}
              onChange={event => setFechaHasta(event.target.value)}
            />
          </label>
          <button type="submit" className={styles.applyDates} disabled={rangoInvalido || !fechasPendientes}>
            Aplicar fechas
          </button>
          <button type="button" className={styles.clearDates} onClick={limpiarFechas} disabled={!fechaDesde && !fechaHasta && !rangoAplicado.fechaDesde && !rangoAplicado.fechaHasta}>
            Limpiar filtros
          </button>
        </div>
        {rangoInvalido
          ? <p className={styles.dateHelp} role="alert">La fecha “Desde” debe ser igual o anterior a “Hasta”.</p>
          : fechasPendientes
            ? <p className={styles.dateHelp}>Tienes fechas seleccionadas sin aplicar. Presiona “Aplicar fechas” para actualizar el resumen.</p>
          : <p className={styles.dateHelp}>Si dejas una fecha vacía, el rango queda abierto por ese lado. Si dejas ambas vacías, se muestra todo el historial.</p>}
      </form>

      {errorResumen && <p className={styles.error} role="alert">{errorResumen}</p>}
      {errorProductos && <p className={styles.error} role="alert">{errorProductos}</p>}
      {cargandoResumen && <p className={styles.loading}>Cargando el resumen de ventas...</p>}
      {!cargandoResumen && resumen && <>
        <section className={styles.metrics} aria-label="Indicadores del negocio">
          {metricas.map(([label, value, detail]) => (
            <article className={styles.metric} key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
              <small>{detail}</small>
            </article>
          ))}
        </section>

        <section className={styles.lowerGrid} aria-label="Productos que requieren atención">
          <div className={styles.panel}>
            <div className={styles.panelHeader}>
              <div>
                <h2>Vencidos o próximos a vencer</h2>
                <p>Productos con vencimiento dentro de los próximos 30 días o ya vencidos.</p>
              </div>
              <span>{cargandoProductos ? 'Cargando...' : errorProductos ? 'No disponible' : `${vencimientos.length} productos`}</span>
            </div>
            {vencimientos.slice(0, 5).map(producto => (
              <div className={styles.alertRow} key={producto.id}>
                <b>{producto.dias_restantes < 0 ? 'Vencido' : `Vence en ${producto.dias_restantes} días`}</b>
                <span>{producto.nombre}</span>
                <small>{producto.categoria || 'Sin categoría'}</small>
              </div>
            ))}
            {cargandoProductos && <p className={styles.muted}>Cargando productos próximos a vencer...</p>}
            {!cargandoProductos && !errorProductos && !vencimientos.length && (
              <p className={styles.muted}>No hay productos vencidos ni próximos a vencer.</p>
            )}
            {vencimientos.length > 5 && (
              <p className={styles.muted}>Se muestran 5 de {vencimientos.length}. Consulta el resto en Vencimientos.</p>
            )}
            {permisos.includes('vencimientos') && (
              <Link className={styles.panelLink} to="/vencimientos">Revisar vencimientos</Link>
            )}
          </div>

          <div className={styles.panel}>
            <div className={styles.panelHeader}>
              <div>
                <h2>Productos con poco stock</h2>
                <p>Necesitan revisión para decidir si hay que reponerlos.</p>
              </div>
              <span>{cargandoProductos ? 'Cargando...' : errorProductos ? 'No disponible' : `${productosPocoStock.length} productos`}</span>
            </div>
            {productosPocoStockVisibles.map(producto => (
              <div className={styles.stockRow} key={producto.id}>
                <span>{producto.nombre}</span>
                <small>{producto.stock === 0 ? 'Agotado' : `${producto.stock} ${producto.stock === 1 ? 'unidad' : 'unidades'}`}</small>
                <b>{producto.categoria || 'Sin categoría'}</b>
              </div>
            ))}
            {cargandoProductos && <p className={styles.muted}>Cargando el estado del inventario...</p>}
            {!cargandoProductos && !errorProductos && !productosPocoStock.length && (
              <p className={styles.muted}>No hay productos con 5 unidades o menos.</p>
            )}
            {!cargandoProductos && productosPocoStock.length > 5 && (
              <p className={styles.muted}>Se muestran 5 de {productosPocoStock.length} productos.</p>
            )}
            {permisos.includes('inventario') && (
              <Link className={styles.panelLink} to="/inventario">Gestionar inventario</Link>
            )}
          </div>
        </section>
      </>}

      {isAdmin && (
        <section className={styles.reportSection} aria-labelledby="report-title">
          <div>
            <p className={styles.kicker}>EXPORTACIÓN PARA ADMINISTRACIÓN</p>
            <h2 id="report-title">Reporte general del negocio</h2>
            <p>Ventas, inventario, productos por vencer y productos más vendidos en un solo reporte.</p>
            <small>El período elegido se aplica a las ventas y productos más vendidos. El inventario y los vencimientos reflejan el estado actual.</small>
          </div>
          <div className={styles.reportPeriod} aria-label="Período del reporte">
            <h3>Período del reporte</h3>
            <div className={styles.reportDateFields}>
              <label>
                Desde
                <input
                  type="date"
                  aria-label="Fecha inicial del período del reporte"
                  value={reporteFechaDesde}
                  max={reporteFechaHasta || undefined}
                  onChange={event => setReporteFechaDesde(event.target.value)}
                />
              </label>
              <label>
                Hasta
                <input
                  type="date"
                  aria-label="Fecha final del período del reporte"
                  value={reporteFechaHasta}
                  min={reporteFechaDesde || undefined}
                  onChange={event => setReporteFechaHasta(event.target.value)}
                />
              </label>
            </div>
            <p className={styles.reportPeriodDescription}>Se incluirán ventas {descripcionPeriodoReporte}.</p>
            {periodoReporteInvalido && <p className={styles.error} role="alert">La fecha “Desde” debe ser igual o anterior a “Hasta”.</p>}
          </div>
          <div className={styles.reportActions}>
            <button type="button" className={styles.secondaryButton} onClick={limpiarPeriodoReporte} disabled={!reporteFechaDesde && !reporteFechaHasta}>
              Todo el historial
            </button>
            <button type="button" onClick={descargarReporteExcel} disabled={descargandoExcel || periodoReporteInvalido}>
              {descargandoExcel ? 'Preparando Excel...' : 'Descargar Excel'}
            </button>
            <button type="button" className={styles.secondaryButton} onClick={prepararReportePdf} disabled={cargandoReporte || periodoReporteInvalido}>
              {cargandoReporte ? 'Preparando PDF...' : 'Vista previa / PDF'}
            </button>
          </div>
          {errorReporte && <p className={styles.error} role="alert">{errorReporte}</p>}
        </section>
      )}

      {reporte && (
        <section className={styles.printReport} role="dialog" aria-modal="true" aria-label="Vista previa del reporte OsiMarket">
          <div className={styles.printActions}>
            <button type="button" className={styles.secondaryButton} onClick={cerrarReporte}>Cerrar vista previa</button>
            <button type="button" onClick={imprimirReporte}>Imprimir / Guardar como PDF</button>
          </div>
          <header className={styles.reportHeader}>
            <img src="/IMG/1.png" alt="Bubu, Dudu y OsiMarket" />
            <div>
              <p className={styles.kicker}>OSIMARKET · REPORTE ADMINISTRATIVO</p>
              <h1>Reporte general del negocio</h1>
              <p>Período de ventas: {reporte.periodo}</p>
              <p>Generado: {new Date().toLocaleString('es-GT')}</p>
            </div>
          </header>

          <section className={styles.reportSummary}>
            <h2>Resumen</h2>
            <p>El valor estimado del inventario usa los precios de venta actuales; no representa costo de compra ni ganancia.</p>
            <div className={styles.reportMetrics}>
              <article><span>Ventas</span><strong>{reporte.resumen.total_ventas}</strong></article>
              <article><span>Ingresos</span><strong>Q {reporte.resumen.ingresos.toFixed(2)}</strong></article>
              <article><span>Unidades vendidas</span><strong>{reporte.resumen.unidades_vendidas}</strong></article>
              <article><span>Productos en inventario</span><strong>{reporte.resumen.productos_registrados}</strong></article>
              <article><span>Existencias totales</span><strong>{reporte.resumen.unidades_en_inventario}</strong></article>
              <article><span>Valor estimado del inventario</span><strong>Q {reporte.resumen.valor_estimado_inventario.toFixed(2)}</strong></article>
              <article><span>Stock bajo (5 o menos)</span><strong>{reporte.resumen.productos_stock_bajo}</strong></article>
              <article><span>Vencidos / por vencer</span><strong>{reporte.resumen.productos_vencidos} / {reporte.resumen.productos_por_vencer}</strong></article>
            </div>
          </section>

          <section className={styles.reportTableSection}>
            <h2>Detalle de ventas</h2>
            <div className={styles.reportTableScroll}><table><thead><tr><th>Venta</th><th>Fecha</th><th>Usuario</th><th>Rol</th><th>Producto</th><th>Unidades</th><th>Precio unitario</th><th>Subtotal</th></tr></thead>
              <tbody>{reporte.ventas.length ? reporte.ventas.map((venta, index) => (
                <tr key={`${venta.venta_id}-${index}`}><td>#{venta.venta_id}</td><td>{formatoFechaReporte(venta.fecha)}</td><td>{venta.usuario}</td><td>{venta.rol}</td><td>{venta.producto}</td><td>{venta.cantidad}</td><td>Q {venta.precio_unitario.toFixed(2)}</td><td>Q {venta.subtotal.toFixed(2)}</td></tr>
              )) : <tr><td colSpan="8">No hay ventas para el período seleccionado.</td></tr>}</tbody>
            </table></div>
          </section>

          <section className={styles.reportTableSection}>
            <h2>Inventario actual</h2>
            <div className={styles.reportTableScroll}><table><thead><tr><th>Producto</th><th>Categoría</th><th>Precio</th><th>Existencias</th><th>Valor estimado</th><th>Vencimiento</th></tr></thead>
              <tbody>{reporte.inventario.length ? reporte.inventario.map(producto => (
                <tr key={producto.id}><td>{producto.nombre}</td><td>{producto.categoria}</td><td>Q {producto.precio.toFixed(2)}</td><td>{producto.stock}</td><td>Q {producto.valor_existencia.toFixed(2)}</td><td>{formatoFechaReporte(producto.fecha_vencimiento)}</td></tr>
              )) : <tr><td colSpan="6">No hay productos registrados.</td></tr>}</tbody>
            </table></div>
          </section>

          <section className={styles.reportTableSection}>
            <h2>Productos vencidos o por vencer</h2>
            <div className={styles.reportTableScroll}><table><thead><tr><th>Producto</th><th>Categoría</th><th>Fecha límite</th><th>Días restantes</th><th>Existencias</th><th>Estado</th></tr></thead>
              <tbody>{reporte.vencimientos.length ? reporte.vencimientos.map(producto => (
                <tr key={producto.id}><td>{producto.nombre}</td><td>{producto.categoria}</td><td>{formatoFechaReporte(producto.fecha_vencimiento)}</td><td>{producto.dias_restantes}</td><td>{producto.stock}</td><td>{producto.estado}</td></tr>
              )) : <tr><td colSpan="6">No hay productos vencidos ni próximos a vencer.</td></tr>}</tbody>
            </table></div>
          </section>

          <section className={styles.reportTableSection}>
            <h2>Productos más vendidos</h2>
            <div className={styles.reportTableScroll}><table><thead><tr><th>Posición</th><th>Producto</th><th>Categoría</th><th>Unidades</th><th>Ingresos</th></tr></thead>
              <tbody>{reporte.productos_mas_vendidos.length ? reporte.productos_mas_vendidos.map((producto, index) => (
                <tr key={producto.producto}><td>{index + 1}</td><td>{producto.producto}</td><td>{producto.categoria}</td><td>{producto.unidades}</td><td>Q {producto.ingresos.toFixed(2)}</td></tr>
              )) : <tr><td colSpan="5">No hay productos vendidos en el período seleccionado.</td></tr>}</tbody>
            </table></div>
          </section>
          <footer className={styles.reportFooter}>OsiMarket · Reporte generado para uso administrativo.</footer>
        </section>
      )}
    </div>
  )
}
