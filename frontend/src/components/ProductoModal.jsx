import { useState, useEffect } from 'react'
import styles from './ProductoModal.module.css'

const FORM_INICIAL = {
  nombre:            '',
  codigo_nfc:        '',
  categoria:         '',
  precio:            '',
  stock:             '',
  fecha_vencimiento: '',
  sin_vencimiento:   false,
}

/**
 * Modal para crear o editar un producto.
 * Props:
 *  - isOpen:    boolean
 *  - onClose:   fn()
 *  - onSubmit:  fn(data)
 *  - producto:  objeto producto para editar (null = crear nuevo)
 *  - loading:   boolean
 */
export default function ProductoModal({ isOpen, onClose, onSubmit, producto, loading, categorias = [] }) {
  const [form, setForm] = useState(FORM_INICIAL)
  const [errors, setErrors] = useState({})
  const [nuevaCategoria, setNuevaCategoria] = useState(false)

  // Precargar datos al editar
  useEffect(() => {
    if (producto) {
      setForm({
        nombre:            producto.nombre            ?? '',
        codigo_nfc:        producto.codigo_nfc        ?? '',
        categoria:         producto.categoria         ?? '',
        precio:            producto.precio            ?? '',
        stock:             producto.stock             ?? '',
        fecha_vencimiento: producto.fecha_vencimiento ?? '',
        sin_vencimiento:   !producto.fecha_vencimiento,
      })
    } else {
      setForm(FORM_INICIAL)
    }
    setNuevaCategoria(false)
    setErrors({})
  }, [producto, isOpen])

  if (!isOpen) return null

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    if (name === 'categoria' && value === '__nueva__') {
      setNuevaCategoria(true)
      setForm(prev => ({ ...prev, categoria: '' }))
      return
    }

    if (name === 'sin_vencimiento') {
      setForm(prev => ({
        ...prev,
        sin_vencimiento: checked,
        fecha_vencimiento: checked ? '' : prev.fecha_vencimiento,
      }))
      return
    }

    setForm(prev => ({ ...prev, [name]: type === 'checkbox' ? checked : value }))
    setErrors(prev => ({ ...prev, [name]: '' }))
  }

  const validate = () => {
    const errs = {}
    if (!form.nombre.trim())   errs.nombre  = 'El nombre es obligatorio.'
    if (!form.precio)          errs.precio  = 'El precio es obligatorio.'
    if (parseFloat(form.precio) <= 0) errs.precio = 'El precio debe ser mayor a 0.'
    if (!form.stock && form.stock !== 0) errs.stock = 'El stock es obligatorio.'
    if (parseInt(form.stock) < 0) errs.stock = 'El stock no puede ser negativo.'
    return errs
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    const errs = validate()
    if (Object.keys(errs).length > 0) { setErrors(errs); return }

    onSubmit({
      nombre:            form.nombre.trim(),
      codigo_nfc:        form.codigo_nfc.trim() || null,
      categoria:         form.categoria         || null,
      precio:            parseFloat(form.precio),
      stock:             parseInt(form.stock),
      fecha_vencimiento: form.sin_vencimiento ? null : (form.fecha_vencimiento || null),
    })
  }

  const esEdicion = !!producto

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} onClick={e => e.stopPropagation()}>

        <div className={styles.header}>
          <h2 className={styles.title}>
            {esEdicion ? 'Editar producto' : 'Agregar producto'}
          </h2>
          <button className={styles.closeBtn} onClick={onClose} aria-label="Cerrar">✕</button>
        </div>

        <form onSubmit={handleSubmit} className={styles.form}>

          {/* Nombre */}
          <div className={styles.field}>
            <label className={styles.label} htmlFor="nombre">Nombre del producto *</label>
            <input
              id="nombre" name="nombre" type="text"
              className={`${styles.input} ${errors.nombre ? styles.inputError : ''}`}
              placeholder="Ej. Leche entera 1L"
              value={form.nombre} onChange={handleChange}
            />
            {errors.nombre && <span className={styles.error}>{errors.nombre}</span>}
          </div>

          {/* Fila: Categoría + Código NFC */}
          <div className={styles.row}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="categoria">Categoría</label>
              <select
                id="categoria" name="categoria"
                className={styles.input}
                value={form.categoria} onChange={handleChange}
              >
                <option value="">Sin categoría</option>
                {[...new Set([...categorias, producto?.categoria].filter(Boolean))].map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
                <option value="__nueva__">+ Nueva categoría</option>
              </select>
              {nuevaCategoria && (
                <input
                  name="categoria" type="text" className={styles.input}
                  placeholder="Escribe la nueva categoría"
                  value={form.categoria} onChange={handleChange} autoFocus
                />
              )}
            </div>

            <div className={styles.field}>
              <label className={styles.label} htmlFor="codigo_nfc">Código NFC</label>
              <input
                id="codigo_nfc" name="codigo_nfc" type="text"
                className={styles.input}
                placeholder="ID de la tarjeta NFC"
                value={form.codigo_nfc} onChange={handleChange}
              />
            </div>
          </div>

          {/* Fila: Precio + Stock */}
          <div className={styles.row}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="precio">Precio (Q) *</label>
              <input
                id="precio" name="precio" type="number" min="0" step="0.01"
                className={`${styles.input} ${errors.precio ? styles.inputError : ''}`}
                placeholder="0.00"
                value={form.precio} onChange={handleChange}
              />
              {errors.precio && <span className={styles.error}>{errors.precio}</span>}
            </div>

            <div className={styles.field}>
              <label className={styles.label} htmlFor="stock">Stock (unidades) *</label>
              <input
                id="stock" name="stock" type="number" min="0"
                className={`${styles.input} ${errors.stock ? styles.inputError : ''}`}
                placeholder="0"
                value={form.stock} onChange={handleChange}
              />
              {errors.stock && <span className={styles.error}>{errors.stock}</span>}
            </div>
          </div>

          {/* Fecha de vencimiento */}
          <div className={styles.field}>
            <div className={styles.dateHeader}>
              <label className={styles.label} htmlFor="fecha_vencimiento">
                Fecha de vencimiento
              </label>
              <label className={styles.checkLabel}>
                <input
                  type="checkbox"
                  name="sin_vencimiento"
                  checked={form.sin_vencimiento}
                  onChange={handleChange}
                />
                <span>Sin fecha de caducidad</span>
              </label>
            </div>
            <input
              id="fecha_vencimiento" name="fecha_vencimiento" type="date"
              className={styles.input}
              value={form.fecha_vencimiento}
              onChange={handleChange}
              disabled={form.sin_vencimiento}
            />
            <span className={styles.hint}>
              {form.sin_vencimiento
                ? 'Este producto no tendrá alerta de vencimiento.'
                : 'Se alertará 30 días antes del vencimiento.'}
            </span>
          </div>

          {/* Acciones */}
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.btnSecondary}
              onClick={onClose}
              disabled={loading}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className={styles.btnPrimary}
              disabled={loading}
            >
              {loading ? 'Guardando...' : esEdicion ? 'Guardar cambios' : 'Agregar producto'}
            </button>
          </div>

        </form>
      </div>
    </div>
  )
}