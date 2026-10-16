import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import styles from './Login.module.css'

const getHomeRoute = (role, permisos, paginaInicial) => {
  const permisoRutas = {
    dashboard: '/dashboard',
    inventario: '/inventario',
    scanner: '/scanner',
    punto_de_venta: '/punto-de-venta',
    ventas: '/ventas',
    vencimientos: '/vencimientos',
    usuarios: '/usuarios',
  }

  const pagina = paginaInicial || (permisos || []).find(permiso => permisoRutas[permiso])
  if (pagina && permisoRutas[pagina] && (permisos || []).includes(pagina)) return permisoRutas[pagina]

  const lista = permisos || []
  for (const permiso of lista) {
    if (permisoRutas[permiso]) return permisoRutas[permiso]
  }

  const rolLower = role?.toString().trim().toLowerCase()
  if (rolLower === 'admin') return '/dashboard'
  if (rolLower === 'bodeguero') return '/scanner'
  if (rolLower === 'cajero') return '/punto-de-venta'

  return '/login'
}

export default function Login() {
  const [form, setForm]     = useState({ username: '', password: '' })
  const [error, setError]   = useState('')
  const [loading, setLoading] = useState(false)
  const { login }  = useAuth()
  const navigate            = useNavigate()

  const handleChange = e =>
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }))

  const handleSubmit = async e => {
    e.preventDefault()
    if (!form.username || !form.password) {
      setError('Completa todos los campos.')
      return
    }
    setError('')
    setLoading(true)
    try {
      const user = await login(form.username, form.password)
      const homeRoute = getHomeRoute(user.rol, user.permisos, user.pagina_inicial)
      navigate(homeRoute, { replace: true })
    } catch (err) {
      setError(err.response?.data?.detail ?? 'Usuario o contraseña incorrectos.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className={styles.page}>
      {/* Fondo decorativo */}
      <div className={styles.bg}>
        <div className={styles.glow} />
      </div>

      <div className={styles.card}>
        <img className={styles.logo} src="/IMG/1.png" alt="Bubu, Dudu y OsiMarket" />
        <p className={styles.subtitle}>Sistema de gestión</p>

        <form onSubmit={handleSubmit} className={styles.form}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="username">Usuario</label>
            <input
              id="username"
              name="username"
              type="text"
              className={styles.input}
              placeholder="Tu nombre de usuario"
              value={form.username}
              onChange={handleChange}
              autoComplete="username"
              autoFocus
            />
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="password">Contraseña</label>
            <input
              id="password"
              name="password"
              type="password"
              className={styles.input}
              placeholder="••••••••"
              value={form.password}
              onChange={handleChange}
              autoComplete="current-password"
            />
          </div>

          {error && <p className={styles.error}>⚠ {error}</p>}

          <button
            type="submit"
            className={styles.btn}
            disabled={loading}
          >
            {loading ? 'Ingresando...' : 'Ingresar'}
          </button>
        </form>

        <p className={styles.footer}>
          ¿Sin cuenta? Contacta al administrador principal.
        </p>
      </div>
    </div>
  )
}