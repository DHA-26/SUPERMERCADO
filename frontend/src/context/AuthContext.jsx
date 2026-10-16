import { createContext, useContext, useState, useEffect } from 'react'
import api from '../services/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser]       = useState(null)
  const [loading, setLoading] = useState(true)

  // Al iniciar, revisar si hay sesión guardada
  useEffect(() => {
    const stored = sessionStorage.getItem('sm_user')
    if (!stored) {
      setLoading(false)
      return
    }

    let savedUser
    try {
      savedUser = JSON.parse(stored)
    } catch {
      sessionStorage.removeItem('sm_user')
      setLoading(false)
      return
    }

    if (!savedUser?.token) {
      sessionStorage.removeItem('sm_user')
      setLoading(false)
      return
    }

    api.get('/auth/me')
      .then(({ data }) => {
        const refreshedUser = { ...data, token: savedUser.token }
        if (refreshedUser?.rol) refreshedUser.rol = refreshedUser.rol.toString().trim().toLowerCase()
        sessionStorage.setItem('sm_user', JSON.stringify(refreshedUser))
        setUser(refreshedUser)
      })
      .catch(() => {
        sessionStorage.removeItem('sm_user')
        setUser(null)
      })
      .finally(() => setLoading(false))
  }, [])

  const login = async (username, password) => {
    const { data } = await api.post('/auth/login', { username, password })
    // data = { id, username, nombre, rol: 'admin' | 'cajero', token }
    if (data?.rol) data.rol = data.rol.toString().trim().toLowerCase()
    setUser(data)
    sessionStorage.setItem('sm_user', JSON.stringify(data))
    return data
  }

  const logout = () => {
    setUser(null)
    sessionStorage.removeItem('sm_user')
  }

  const role = user?.rol?.toString().trim().toLowerCase()
  const isAdmin  = role === 'admin'
  const isCajero = role === 'cajero'
  const permisos = isAdmin
    ? ['dashboard', 'inventario', 'scanner', 'punto_de_venta', 'ventas', 'vencimientos', 'usuarios']
    : Array.isArray(user?.permisos) ? user.permisos : []
  const paginaInicial = user?.pagina_inicial && permisos.includes(user.pagina_inicial)
    ? user.pagina_inicial
    : permisos[0] || 'login'

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, isAdmin, isCajero, permisos, paginaInicial }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider')
  return ctx
}