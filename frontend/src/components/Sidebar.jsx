import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import styles from './Sidebar.module.css'

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: '▦', permiso: 'dashboard' },
  { to: '/inventario', label: 'Inventario', icon: '◫', permiso: 'inventario' },
  { to: '/scanner', label: 'Escáner NFC', icon: '⊡', permiso: 'scanner' },
  { to: '/punto-de-venta', label: 'Punto de venta', icon: '⊞', permiso: 'punto_de_venta' },
  { to: '/ventas', label: 'Ventas', icon: '↗', permiso: 'ventas' },
  { to: '/vencimientos', label: 'Vencimientos', icon: '◷', permiso: 'vencimientos' },
  { to: '/usuarios', label: 'Usuarios', icon: '◎', permiso: 'usuarios' },
]

export default function Sidebar() {
  const { user, permisos, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const visibleItems = NAV_ITEMS.filter(item => permisos.includes(item.permiso))

  return (
    <aside className={styles.sidebar}>
      <div className={styles.brand}>
        <span className={styles.brandIcon}>🐻🐻‍❄️</span>
        <span className={styles.brandName}>OsiMarket</span>
      </div>

      <div className={styles.userBadge}>
        <div className={styles.avatar}>{user?.nombre?.[0]?.toUpperCase() ?? 'U'}</div>
        <div>
          <div className={styles.userName}>{user?.nombre ?? user?.username}</div>
          <div className={styles.userRole}>{
            user?.rol?.toString().trim().toLowerCase() === 'admin' ? 'Administrador' :
            user?.rol?.toString().trim().toLowerCase() === 'bodeguero' ? 'Bodeguero' :
            'Cajero'
          }</div>
        </div>
      </div>

      <nav className={styles.nav}>
        {visibleItems.map(item => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `${styles.navItem} ${isActive ? styles.active : ''}`
            }
          >
            <span className={styles.navIcon}>{item.icon}</span>
            {item.label}
          </NavLink>
        ))}
      </nav>

      <button className={styles.logoutBtn} onClick={handleLogout}>
        <span>⎋</span> Cerrar sesión
      </button>
    </aside>
  )
}