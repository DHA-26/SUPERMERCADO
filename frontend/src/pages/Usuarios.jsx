import { useEffect, useMemo, useState } from 'react'
import api from '../services/api'
import styles from './Usuarios.module.css'

const PERMISOS = [
  ['dashboard', 'Dashboard'], ['inventario', 'Inventario'], ['scanner', 'Escáner NFC'],
  ['punto_de_venta', 'Punto de venta'], ['ventas', 'Ventas'], ['vencimientos', 'Vencimientos'], ['usuarios', 'Usuarios'],
]

const FORM_INICIAL = {
  username: '', nombre: '', password: '', confirmPassword: '',
  rol: 'cajero', permisos: ['punto_de_venta', 'vencimientos'], paginaInicial: 'punto_de_venta'
}

export default function Usuarios() {
  const [usuarios, setUsuarios] = useState([])
  const [form, setForm] = useState(FORM_INICIAL)
  const [editando, setEditando] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [filtroRol, setFiltroRol] = useState('')
  const [filtroNombre, setFiltroNombre] = useState('')
  const [eliminando, setEliminando] = useState(null)
  const [cambiarPassword, setCambiarPassword] = useState(false)
  const [editarNombre, setEditarNombre] = useState(false)
  const [rolesConfig, setRolesConfig] = useState({})

  const cargar = () => api.get('/usuarios').then(({ data }) => setUsuarios(data)).catch(() => setError('No se pudieron cargar los usuarios.')).finally(() => setCargando(false))

  const cargarRolesConfig = async () => {
    try {
      const { data } = await api.get('/roles-config')
      const map = {}
      data.forEach(item => { map[item.rol] = item })
      setRolesConfig(map)
    } catch {
      setRolesConfig({})
    }
  }

  useEffect(() => { cargar(); cargarRolesConfig() }, [])

  const permisosPorRol = rol => {
    const config = rolesConfig[rol]
    if (config?.permisos?.length) return config.permisos
    return rol === 'admin' ? PERMISOS.map(([id]) => id) : rol === 'bodeguero' ? ['scanner'] : ['punto_de_venta', 'vencimientos']
  }

  const paginaInicialPorRol = rol => {
    const permisos = permisosPorRol(rol)
    const config = rolesConfig[rol]
    if (config?.pagina_inicial && permisos.includes(config.pagina_inicial)) return config.pagina_inicial
    if (rol === 'admin') return 'dashboard'
    if (rol === 'bodeguero') return 'scanner'
    return 'punto_de_venta'
  }

  const cambiarRol = rol => setForm(actual => ({
    ...actual,
    rol,
    permisos: permisosPorRol(rol),
    paginaInicial: paginaInicialPorRol(rol),
  }))

  const alternarPermiso = permiso => setForm(actual => {
    if (actual.rol === 'admin') return actual

    const permisos = actual.permisos.includes(permiso)
      ? actual.permisos.filter(item => item !== permiso)
      : [...actual.permisos, permiso]

    const paginaInicial = actual.paginaInicial && permisos.includes(actual.paginaInicial)
      ? actual.paginaInicial
      : permisos[0] || ''

    return { ...actual, permisos, paginaInicial }
  })

  const guardar = async event => {
    event.preventDefault()
    setError('')
    setMensaje('')
    
    if (!editando) {
      if (!form.password) {
        setError('Debes ingresar una contraseña.')
        return
      }
      if (form.password.length < 6) {
        setError('La contraseña debe tener al menos 6 caracteres.')
        return
      }
      if (!form.confirmPassword) {
        setError('Debes confirmar la contraseña.')
        return
      }
      if (form.password !== form.confirmPassword) {
        setError('Las contraseñas no coinciden.')
        return
      }
    }

    // Validar cambio de contraseña al editar
    if (editando && cambiarPassword) {
      if (!form.password) {
        setError('Debes ingresar una nueva contraseña.')
        return
      }
      if (form.password.length < 6) {
        setError('La contraseña debe tener al menos 6 caracteres.')
        return
      }
      if (form.password !== form.confirmPassword) {
        setError('Las contraseñas no coinciden.')
        return
      }
    }

    try {
      const payload = { rol: form.rol, permisos: form.permisos }
      payload.pagina_inicial = form.paginaInicial
      if (editando && editarNombre) {
        payload.nombre = form.nombre
      }
      if (editando && cambiarPassword && form.password) {
        payload.password = form.password
      }

      if (editando) {
        await api.put(`/usuarios/${editando.id}`, payload)
      } else {
        await api.post('/usuarios', { ...form, pagina_inicial: form.paginaInicial })
      }

      setMensaje(editando ? 'Usuario actualizado correctamente.' : 'Usuario creado.')
      setEditando(null)
      setCambiarPassword(false)
      setForm(FORM_INICIAL)
      await cargar()
      await cargarRolesConfig()
    } catch (err) {
      setError(err.response?.data?.detail || 'No se pudo guardar el usuario.')
    }
  }

  const editar = usuario => {
    setEditando(usuario)
    setCambiarPassword(false)
    setEditarNombre(false)
    const permisos = usuario.permisos?.length ? usuario.permisos : permisosPorRol(usuario.rol)
    const paginaConfigurada = usuario.pagina_inicial || rolesConfig[usuario.rol]?.pagina_inicial
    const paginaInicial = permisos.includes(paginaConfigurada) ? paginaConfigurada : permisos[0] || 'dashboard'
    setForm({ username: usuario.username, nombre: usuario.nombre, password: '', confirmPassword: '', rol: usuario.rol, permisos, paginaInicial })
  }

  const cambiarActivo = async usuario => {
    try {
      await api.put(`/usuarios/${usuario.id}`, { activo: !usuario.activo })
      await cargar()
    } catch {
      setError('No se pudo cambiar el estado del usuario.')
    }
  }

  const eliminarUsuario = async usuario => {
    if (window.confirm(`¿Estás seguro de que deseas eliminar a ${usuario.nombre}? Esta acción no se puede deshacer.`)) {
      setEliminando(usuario.id)
      try {
        await api.delete(`/usuarios/${usuario.id}`)
        setMensaje('Usuario eliminado correctamente.')
        await cargar()
      } catch (err) {
        setError(err.response?.data?.detail || 'No se pudo eliminar el usuario.')
      } finally {
        setEliminando(null)
      }
    }
  }

  const usuariosFiltrados = useMemo(() => usuarios.filter(usuario => (
    (!filtroRol || usuario.rol === filtroRol) &&
    usuario.nombre.toLowerCase().includes(filtroNombre.toLowerCase())
  )), [usuarios, filtroRol, filtroNombre])

  return (
    <div className={styles.page}>
      <header className={styles.header}><div><p className={styles.kicker}>ADMINISTRACIÓN</p><h1>Usuarios</h1><p className={styles.subtitle}>Gestiona roles, estado y permisos de acceso.</p></div></header>
      <section className={styles.layout}>
        <form className={styles.form} onSubmit={guardar}>
          <h2>{editando ? 'Editar permisos' : 'Nuevo usuario'}</h2>
          {!editando && <>
            <label>Usuario<input required value={form.username} onChange={event => setForm({ ...form, username: event.target.value })} /></label>
            <label>Nombre<input required value={form.nombre} onChange={event => setForm({ ...form, nombre: event.target.value })} /></label>
            <label>Contraseña<input required type="password" value={form.password} onChange={event => setForm({ ...form, password: event.target.value })} /></label>
            <label>Confirmar contraseña<input required type="password" value={form.confirmPassword} onChange={event => setForm({ ...form, confirmPassword: event.target.value })} /></label>
          </>}
          {editando && <>
            <label className={styles.checkLabel}><input type="checkbox" checked={editarNombre} onChange={e => { setEditarNombre(e.target.checked); if (!e.target.checked) setForm({ ...form, nombre: form.nombre }) }} />Editar nombre</label>
            {editarNombre && <label>Nombre<input required value={form.nombre} onChange={event => setForm({ ...form, nombre: event.target.value })} /></label>}
            <label className={styles.checkLabel}><input type="checkbox" checked={cambiarPassword} onChange={e => { setCambiarPassword(e.target.checked); if (!e.target.checked) setForm({ ...form, password: '', confirmPassword: '' }) }} />Cambiar contraseña</label>
            {cambiarPassword && <><label>Nueva contraseña<input required type="password" value={form.password} onChange={event => setForm({ ...form, password: event.target.value })} /></label><label>Confirmar contraseña<input required type="password" value={form.confirmPassword} onChange={event => setForm({ ...form, confirmPassword: event.target.value })} /></label></>}
          </>}
          <label>Rol<select value={form.rol} onChange={event => cambiarRol(event.target.value)}><option value="cajero">Cajero</option><option value="bodeguero">Bodeguero</option><option value="admin">Administrador</option></select></label>
          <label>Página inicial<select value={form.paginaInicial} onChange={event => setForm({ ...form, paginaInicial: event.target.value })}>
            {PERMISOS.filter(([id]) => form.permisos.includes(id)).map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select></label>
          <fieldset><legend>Permisos {form.rol === 'admin' && '— el administrador siempre conserva acceso completo'}</legend>{PERMISOS.map(([id, label]) => <label className={styles.check} key={id}><input type="checkbox" checked={form.permisos.includes(id)} disabled={form.rol === 'admin'} onChange={() => alternarPermiso(id)} />{label}</label>)}</fieldset>
          <div className={styles.actions}><button type="submit">{editando ? 'Guardar cambios' : 'Crear usuario'}</button>{editando && <button type="button" className={styles.cancel} onClick={() => { setEditando(null); setCambiarPassword(false); setEditarNombre(false); setForm(FORM_INICIAL) }}>Cancelar</button>}</div>
        </form>
        <section className={styles.list}><div className={styles.listHeader}><h2>Usuarios registrados</h2><span>{usuariosFiltrados.length} resultados</span></div><div className={styles.filters}><input value={filtroNombre} onChange={event => setFiltroNombre(event.target.value)} placeholder="Buscar por nombre..." /><select value={filtroRol} onChange={event => setFiltroRol(event.target.value)}><option value="">Todos los roles</option><option value="admin">Administradores</option><option value="cajero">Cajeros</option><option value="bodeguero">Bodegueros</option></select></div>{cargando && <p>Cargando...</p>}{usuariosFiltrados.map(usuario => <article className={styles.user} key={usuario.id}><div className={styles.avatar}>{usuario.nombre[0].toUpperCase()}</div><div className={styles.userInfo}><strong>{usuario.nombre}</strong><span>@{usuario.username}</span></div><span className={styles.role}>{usuario.rol}</span><span className={usuario.activo ? styles.active : styles.inactive}>{usuario.activo ? 'Activo' : 'Inactivo'}</span><button onClick={() => editar(usuario)}>Editar</button><button className={styles.toggle} onClick={() => cambiarActivo(usuario)}>{usuario.activo ? 'Desactivar' : 'Activar'}</button><button className={styles.delete} onClick={() => eliminarUsuario(usuario)} disabled={eliminando === usuario.id}>{eliminando === usuario.id ? 'Eliminando...' : 'Eliminar'}</button></article>)}</section>
      </section>
      {(error || mensaje) && <p className={error ? styles.error : styles.success}>{error || mensaje}</p>}
    </div>
  )
}
