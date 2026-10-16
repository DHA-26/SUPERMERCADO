import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

/**
 * Props:
 *  - adminOnly: true  → solo admin puede entrar
 *  - (sin prop)       → cualquier usuario autenticado
 */
export default function ProtectedRoute({ children, adminOnly = false, permission }) {
  const { user, loading, permisos, paginaInicial } = useAuth()
  const navigate = useNavigate()

  if (loading) return <div style={{ color: '#7A8099', padding: '2rem' }}>Cargando...</div>

  if (!user) return <Navigate to="/login" replace />

  const role = user?.rol?.toString().trim().toLowerCase()
  const permisoRutas = {
    dashboard: '/dashboard',
    inventario: '/inventario',
    scanner: '/scanner',
    punto_de_venta: '/punto-de-venta',
    ventas: '/ventas',
    vencimientos: '/vencimientos',
    usuarios: '/usuarios',
  }
  const rutaInicial = permisoRutas[paginaInicial] || permisoRutas[permisos[0]] || '/login'
  if ((adminOnly && role !== 'admin') || (permission && !permisos.includes(permission))) {
    return (
      <div style={{ padding: '2rem', color: '#333' }}>
        <h2 style={{ marginBottom: '1rem' }}>Acceso denegado</h2>
        <p>Tu usuario no tiene permiso para acceder a esta sección.</p>
        <button
          style={{
            marginTop: '1.5rem',
            padding: '0.8rem 1.2rem',
            background: '#1f7aea',
            color: '#fff',
            border: 'none',
            borderRadius: '0.5rem',
            cursor: 'pointer'
          }}
          onClick={() => navigate(rutaInicial)}
        >
          Ir a mi página de inicio
        </button>
      </div>
    )
  }

  return children
}