import api from './api'

export const registrarVenta = (items) => api.post('/ventas/', { items })
export const getResumenVentas = (filtros = {}) => api.get('/ventas/resumen', { params: filtros })
export const getVentas = (filtros = {}) => api.get('/ventas/', { params: filtros })
