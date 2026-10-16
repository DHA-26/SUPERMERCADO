import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import Layout from './components/Layout'

import Login        from './pages/Login'
import Dashboard    from './pages/Dashboard'
import Inventario   from './pages/Inventario'
import Scanner      from './pages/Scanner'
import PuntoDeVenta from './pages/PuntoDeVenta'
import Ventas       from './pages/Ventas'
import Vencimientos from './pages/Vencimientos'
import Usuarios     from './pages/Usuarios'

function AppRoutes() {
  const { user, permisos, paginaInicial } = useAuth()

  const getHomeRoute = () => {
    const permisoRutas = {
      dashboard: '/dashboard',
      inventario: '/inventario',
      scanner: '/scanner',
      punto_de_venta: '/punto-de-venta',
      ventas: '/ventas',
      vencimientos: '/vencimientos',
      usuarios: '/usuarios',
    }

    const paginaElegida = paginaInicial || (permisos || []).find(permiso => permisoRutas[permiso])
    if (paginaElegida && permisoRutas[paginaElegida] && permisos.includes(paginaElegida)) {
      return permisoRutas[paginaElegida]
    }

    for (const permiso of permisos || []) {
      if (permisoRutas[permiso]) return permisoRutas[permiso]
    }

    return '/login'
  }

  return (
    <Routes>
      {/* Ruta pública */}
      <Route path="/login" element={
        user ? <Navigate to={getHomeRoute()} replace /> : <Login />
      } />

      {/* Rutas protegidas — Admin + Cajero */}
      <Route path="/punto-de-venta" element={
        <ProtectedRoute permission="punto_de_venta"><Layout><PuntoDeVenta /></Layout></ProtectedRoute>
      } />
      <Route path="/vencimientos" element={
        <ProtectedRoute permission="vencimientos"><Layout><Vencimientos /></Layout></ProtectedRoute>
      } />

      {/* Rutas protegidas — Solo Admin */}
      <Route path="/dashboard" element={
        <ProtectedRoute permission="dashboard"><Layout><Dashboard /></Layout></ProtectedRoute>
      } />
      <Route path="/inventario" element={
        <ProtectedRoute permission="inventario"><Layout><Inventario /></Layout></ProtectedRoute>
      } />
      <Route path="/scanner" element={
        <ProtectedRoute permission="scanner"><Layout><Scanner /></Layout></ProtectedRoute>
      } />
      <Route path="/ventas" element={
        <ProtectedRoute permission="ventas"><Layout><Ventas /></Layout></ProtectedRoute>
      } />
      <Route path="/usuarios" element={
        <ProtectedRoute permission="usuarios"><Layout><Usuarios /></Layout></ProtectedRoute>
      } />

      {/* Redireccionamiento por defecto */}
      <Route path="*" element={<Navigate to={user ? getHomeRoute() : '/login'} replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}