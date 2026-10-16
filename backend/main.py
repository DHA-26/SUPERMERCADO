from fastapi import FastAPI, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional
import json
from database import get_connection, init_db
from auth import (
    verify_password,
    create_token,
    hash_password,
    get_current_user,
    require_admin,
    parse_permissions,
    get_default_role_config,
    get_role_config,
)
from productos import router as productos_router
from ventas import router as ventas_router
from reportes import router as reportes_router


app = FastAPI(title="OsiMarket API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",               
        "http://127.0.0.1:5174",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(productos_router)
app.include_router(ventas_router)
app.include_router(reportes_router)


# ── Schemas ──────────────────────────────────────────

class LoginRequest(BaseModel):
    username: str
    password: str

class CrearUsuarioRequest(BaseModel):
    username: str
    nombre:   str
    password: str
    rol:      str = "cajero"
    permisos: Optional[List[str]] = None
    pagina_inicial: Optional[str] = None


class ActualizarUsuarioRequest(BaseModel):
    nombre: Optional[str] = None
    rol: Optional[str] = None
    activo: Optional[bool] = None
    permisos: Optional[List[str]] = None
    password: Optional[str] = None
    pagina_inicial: Optional[str] = None


class RoleConfigUpdate(BaseModel):
    permisos: List[str]
    pagina_inicial: str


# ── Startup ──────────────────────────────────────────

@app.on_event("startup")
def startup():
    init_db()


# ── Auth ─────────────────────────────────────────────

@app.post("/api/auth/login")
def login(body: LoginRequest):
    conn   = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        "SELECT id, username, nombre, rol, password, permisos, pagina_inicial FROM usuarios WHERE username = ? AND activo = 1",
        body.username.strip()
    )
    row = cursor.fetchone()
    cursor.close()
    conn.close()

    if not row or not verify_password(body.password, row.password):
        raise HTTPException(status_code=401, detail="Usuario o contraseña incorrectos.")

    rol = row.rol.strip().lower()
    config = get_role_config(rol)
    permisos = parse_permissions(row.permisos, rol) if row.permisos else config["permisos"]
    pagina_inicial = row.pagina_inicial or config["pagina_inicial"]
    if pagina_inicial not in permisos:
        pagina_inicial = permisos[0] if permisos else config["pagina_inicial"]

    token = create_token({"sub": str(row.id), "username": row.username, "rol": rol, "permisos": permisos, "pagina_inicial": pagina_inicial})
    return {
        "id":            row.id,
        "username":      row.username,
        "nombre":        row.nombre,
        "rol":           rol,
        "permisos":     permisos,
        "pagina_inicial": pagina_inicial,
        "token":         token,
    }


@app.get("/api/auth/me")
def me(user=Depends(get_current_user)):
    return user


# ── Usuarios ─────────────────────────────────────────

@app.post("/api/usuarios", status_code=201)
def crear_usuario(body: CrearUsuarioRequest, admin=Depends(require_admin)):
    username = body.username.strip()
    nombre = body.nombre.strip()
    rol = body.rol.strip().lower()
    if not username or not nombre:
        raise HTTPException(status_code=400, detail="El usuario y el nombre son obligatorios.")
    if len(body.password) < 6:
        raise HTTPException(status_code=400, detail="La contraseña debe tener al menos 6 caracteres.")
    if rol not in ("admin", "cajero", "bodeguero"):
        raise HTTPException(status_code=400, detail="Rol inválido. Usa 'admin', 'cajero' o 'bodeguero'.")

    config = get_role_config(rol)
    if body.permisos == []:
        raise HTTPException(status_code=400, detail="El usuario debe tener al menos un permiso.")
    permisos = body.permisos if body.permisos is not None else config["permisos"]
    if any(permiso not in {"dashboard", "inventario", "scanner", "punto_de_venta", "ventas", "vencimientos", "usuarios"} for permiso in permisos):
        raise HTTPException(status_code=400, detail="Permiso inválido.")
    if not permisos:
        raise HTTPException(status_code=400, detail="El rol debe tener al menos un permiso válido.")
    if rol == "admin" and set(permisos) != set(get_default_role_config("admin")["permisos"]):
        raise HTTPException(status_code=400, detail="El administrador debe conservar todos los permisos.")
    pagina_inicial = body.pagina_inicial or config["pagina_inicial"]
    if pagina_inicial not in permisos:
        raise HTTPException(status_code=400, detail="La página inicial debe estar dentro de los permisos del usuario.")

    conn   = get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(
            "INSERT INTO usuarios (username, nombre, password, rol, permisos, pagina_inicial) VALUES (?, ?, ?, ?, ?, ?)",
            username, nombre, hash_password(body.password), rol, json.dumps(permisos), pagina_inicial
        )
        conn.commit()
    except Exception:
        raise HTTPException(status_code=400, detail="El nombre de usuario ya existe.")
    finally:
        cursor.close()
        conn.close()

    return {"message": f"Usuario '{username}' creado con rol '{rol}'."}


@app.get("/api/usuarios")
def listar_usuarios(admin=Depends(require_admin)):
    conn   = get_connection()
    cursor = conn.cursor()
    cursor.execute(
            "SELECT id, username, nombre, rol, activo, creado_en, permisos, pagina_inicial FROM usuarios ORDER BY creado_en DESC"
    )
    rows = cursor.fetchall()
    cursor.close()
    conn.close()
    return [
        {
            "id": r.id, "username": r.username, "nombre": r.nombre,
            "rol": r.rol, "activo": r.activo, "creado_en": str(r.creado_en),
            "permisos": parse_permissions(r.permisos, r.rol),
            "pagina_inicial": r.pagina_inicial,
        }
        for r in rows
    ]


@app.get("/api/roles-config")
def listar_config_roles(admin=Depends(require_admin)):
    conn = get_connection(); cursor = conn.cursor()
    try:
        cursor.execute("SELECT rol, permisos, pagina_inicial FROM roles_config ORDER BY rol")
        rows = cursor.fetchall()
        return [
            {
                "rol": row.rol,
                "permisos": parse_permissions(row.permisos, row.rol),
                "pagina_inicial": row.pagina_inicial,
            }
            for row in rows
        ]
    finally:
        cursor.close(); conn.close()


@app.put("/api/roles-config/{rol}")
def actualizar_config_rol(rol: str, body: RoleConfigUpdate, admin=Depends(require_admin)):
    rol_norm = rol.strip().lower()
    if rol_norm not in ("admin", "cajero", "bodeguero"):
        raise HTTPException(status_code=400, detail="Rol inválido.")
    permisos = [p for p in body.permisos if p in {"dashboard", "inventario", "scanner", "punto_de_venta", "ventas", "vencimientos", "usuarios"}]
    if rol_norm == "admin" and set(permisos) != set(get_default_role_config("admin")["permisos"]):
        raise HTTPException(status_code=400, detail="El administrador debe conservar todos los permisos.")
    if not permisos:
        raise HTTPException(status_code=400, detail="Debe seleccionar al menos un permiso.")
    if body.pagina_inicial not in permisos:
        raise HTTPException(status_code=400, detail="La página inicial debe estar dentro de los permisos del rol.")

    conn = get_connection(); cursor = conn.cursor()
    try:
        cursor.execute(
            "UPDATE roles_config SET permisos = ?, pagina_inicial = ? WHERE rol = ?",
            json.dumps(permisos), body.pagina_inicial, rol_norm
        )
        if cursor.rowcount == 0:
            cursor.execute(
                "INSERT INTO roles_config (rol, permisos, pagina_inicial) VALUES (?, ?, ?)",
                rol_norm, json.dumps(permisos), body.pagina_inicial
            )
        cursor.execute(
            "UPDATE usuarios SET permisos = ? WHERE rol = ?",
            json.dumps(permisos), rol_norm
        )
        cursor.execute(
            "UPDATE usuarios SET pagina_inicial = ? WHERE rol = ?",
            body.pagina_inicial, rol_norm
        )
        conn.commit()
        return {"message": f"Configuración del rol '{rol_norm}' actualizada correctamente."}
    except Exception as exc:
        conn.rollback(); raise HTTPException(status_code=400, detail=f"No se pudo guardar la configuración: {exc}")
    finally:
        cursor.close(); conn.close()


@app.put("/api/usuarios/{usuario_id}")
def actualizar_usuario(usuario_id: int, body: ActualizarUsuarioRequest, admin=Depends(require_admin)):
    permitidos = {"dashboard", "inventario", "scanner", "punto_de_venta", "ventas", "vencimientos", "usuarios"}
    if body.rol is not None and body.rol.strip().lower() not in ("admin", "cajero", "bodeguero"):
        raise HTTPException(status_code=400, detail="Rol inválido.")
    if body.permisos is not None and any(permiso not in permitidos for permiso in body.permisos):
        raise HTTPException(status_code=400, detail="Permiso inválido.")
    if body.permisos is not None and not body.permisos:
        raise HTTPException(status_code=400, detail="El usuario debe tener al menos un permiso.")

    if body.password is not None and len(body.password) < 6:
        raise HTTPException(status_code=400, detail="La contraseña debe tener al menos 6 caracteres.")
    es_propio_usuario = str(usuario_id) == str(admin.get("sub"))
    if es_propio_usuario and body.rol is not None and body.rol.strip().lower() != "admin":
        raise HTTPException(status_code=400, detail="No puedes cambiar tu propio rol de administrador.")
    if es_propio_usuario and body.activo is False:
        raise HTTPException(status_code=400, detail="No puedes desactivar tu propio usuario administrador.")

    connection = get_connection()
    cursor = connection.cursor()
    try:
        cursor.execute("SELECT id, rol, permisos, pagina_inicial FROM usuarios WHERE id = ?", usuario_id)
        usuario = cursor.fetchone()
        if not usuario:
            raise HTTPException(status_code=404, detail="Usuario no encontrado.")

        rol_actual = body.rol.strip().lower() if body.rol else usuario.rol.strip().lower()
        cambio_rol = rol_actual != usuario.rol.strip().lower()
        config = get_role_config(rol_actual)
        permisos_actuales = (
            list(body.permisos)
            if body.permisos is not None
            else config["permisos"] if cambio_rol
            else parse_permissions(usuario.permisos, rol_actual)
        )
        if rol_actual == "admin" and set(permisos_actuales) != set(get_default_role_config("admin")["permisos"]):
            raise HTTPException(status_code=400, detail="El administrador debe conservar todos los permisos.")
        pagina_inicial = body.pagina_inicial or (config["pagina_inicial"] if cambio_rol else usuario.pagina_inicial)
        if body.pagina_inicial is not None and body.pagina_inicial not in permisos_actuales:
            raise HTTPException(status_code=400, detail="La página inicial debe estar dentro de los permisos del usuario.")
        if pagina_inicial not in permisos_actuales:
            pagina_inicial = config["pagina_inicial"] if config["pagina_inicial"] in permisos_actuales else permisos_actuales[0]

        campos = {}
        if body.nombre is not None:
            nombre = body.nombre.strip()
            if not nombre:
                raise HTTPException(status_code=400, detail="El nombre no puede estar vacío.")
            campos["nombre"] = nombre
        if body.rol is not None: campos["rol"] = rol_actual
        if body.activo is not None: campos["activo"] = body.activo
        if body.permisos is not None or cambio_rol:
            campos["permisos"] = json.dumps(permisos_actuales)
        if body.pagina_inicial is not None or cambio_rol or body.permisos is not None:
            campos["pagina_inicial"] = pagina_inicial
        if body.password is not None: campos["password"] = hash_password(body.password)

        if not campos:
            raise HTTPException(status_code=400, detail="No se enviaron cambios.")

        set_clause = ", ".join(f"{campo} = ?" for campo in campos)
        cursor.execute(f"UPDATE usuarios SET {set_clause} WHERE id = ?", *list(campos.values()), usuario_id)

        connection.commit()
    except HTTPException:
        connection.rollback(); raise
    finally:
        cursor.close(); connection.close()
    return {"message": "Usuario actualizado correctamente."}


@app.delete("/api/usuarios/{usuario_id}", status_code=204)
def eliminar_usuario(usuario_id: int, admin=Depends(require_admin)):
    """Elimina usuarios que todavía no tienen ventas asociadas."""
    if str(usuario_id) == str(admin.get("sub")):
        raise HTTPException(status_code=400, detail="No puedes eliminar tu propio usuario administrador.")

    connection = get_connection()
    cursor = connection.cursor()
    try:
        cursor.execute("SELECT id FROM usuarios WHERE id = ?", usuario_id)
        if not cursor.fetchone():
            raise HTTPException(status_code=404, detail="Usuario no encontrado.")
        cursor.execute("SELECT COUNT(*) FROM ventas WHERE usuario_id = ?", usuario_id)
        if cursor.fetchone()[0] > 0:
            raise HTTPException(status_code=409, detail="No se puede eliminar: este usuario tiene ventas registradas. Puedes desactivarlo.")
        cursor.execute("DELETE FROM usuarios WHERE id = ?", usuario_id)
        connection.commit()
    except HTTPException:
        connection.rollback()
        raise
    finally:
        cursor.close()
        connection.close()