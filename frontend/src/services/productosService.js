import api from './api'

/**
 * Obtiene todos los productos con días restantes calculados.
 */
export const getProductos = () => api.get('/productos/')

export const getCategorias = () => api.get('/productos/categorias')

export const buscarProductoPorNfc = (codigo) => api.get(`/productos/nfc/${encodeURIComponent(codigo)}`)
export const asociarNfc = (id, codigo) => api.put(`/productos/asociar-nfc/${id}`, { codigo_nfc: codigo })

/**
 * Obtiene productos que vencen en los próximos 30 días o ya vencidos.
 */
export const getVencimientos = () => api.get('/productos/vencimientos')

/**
 * Crea un nuevo producto.
 * @param {Object} data - { nombre, codigo_nfc, categoria, precio, stock, fecha_vencimiento }
 */
export const crearProducto = (data) => api.post('/productos/', data)

/**
 * Edita un producto existente.
 * @param {number} id
 * @param {Object} data - Campos a actualizar
 */
export const editarProducto = (id, data) => api.put(`/productos/${id}`, data)

/**
 * Elimina un producto por ID.
 * @param {number} id
 */
export const eliminarProducto = (id) => api.delete(`/productos/${id}`)

export const renombrarCategoria = (categoria, nombreNuevo) => api.put(`/productos/categorias/${encodeURIComponent(categoria)}`, { nombre_nuevo: nombreNuevo })

export const eliminarCategoria = (categoria) => api.delete(`/productos/categorias/${encodeURIComponent(categoria)}`)