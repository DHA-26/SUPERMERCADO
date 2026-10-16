import os
import json
from datetime import datetime, timedelta
from jose import JWTError, jwt
import bcrypt
from dotenv import load_dotenv
from fastapi import HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from database import get_connection

load_dotenv()

SECRET_KEY = os.getenv("SECRET_KEY")
if not SECRET_KEY:
    raise RuntimeError("Configura SECRET_KEY en backend/.env antes de iniciar la API.")
ALGORITHM = os.getenv("ALGORITHM", "HS256")
EXPIRE_MIN = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", 480))

bearer = HTTPBearer()

PERMISOS_VALIDOS = [
    "dashboard",
    "inventario",
    "scanner",
    "punto_de_venta",
    "ventas",
    "vencimientos",
    "usuarios",
]

PERMISOS_POR_ROL = {
    "admin": {
        "permisos": ["dashboard", "inventario", "scanner", "punto_de_venta", "ventas", "vencimientos", "usuarios"],
        "pagina_inicial": "dashboard",
    },
    "cajero": {
        "permisos": ["punto_de_venta", "vencimientos"],
        "pagina_inicial": "punto_de_venta",
    },
    "bodeguero": {
        "permisos": ["scanner"],
        "pagina_inicial": "scanner",
    },
}

PERMISO_A_RUTA = {
    "dashboard": "/dashboard",
    "inventario": "/inventario",
    "scanner": "/scanner",
    "punto_de_venta": "/punto-de-venta",
    "ventas": "/ventas",
    "vencimientos": "/vencimientos",
    "usuarios": "/usuarios",
}

# PASSWORD (bcrypt puro)

def hash_password(password: str) -> str:
    return bcrypt.hashpw(
        password.encode("utf-8"),
        bcrypt.gensalt()
    ).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(
            plain.encode("utf-8"),
            hashed.encode("utf-8")
        )
    except Exception:
        return False



# JWT

def create_token(data: dict) -> str:
    payload = data.copy()
    payload["exp"] = datetime.utcnow() + timedelta(minutes=EXPIRE_MIN)
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def decode_token(token: str):
    try:
        return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except JWTError:
        return None


def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(bearer)):
    payload = decode_token(credentials.credentials)
    if not payload:
        raise HTTPException(status_code=401, detail="Token inválido o expirado.")
    try:
        user_id = int(payload.get("sub"))
    except (TypeError, ValueError):
        raise HTTPException(status_code=401, detail="Token inválido o expirado.")

    connection = get_connection()
    cursor = connection.cursor()
    try:
        cursor.execute(
            "SELECT id, username, nombre, rol, activo, permisos, pagina_inicial FROM usuarios WHERE id = ?",
            user_id,
        )
        row = cursor.fetchone()
    finally:
        cursor.close()
        connection.close()

    if not row or not row.activo:
        raise HTTPException(status_code=401, detail="La sesión ya no está activa. Inicia sesión nuevamente.")

    role = row.rol.strip().lower()
    role_config = get_role_config(role)
    permissions = (
        parse_permissions(row.permisos, role)
        if row.permisos
        else role_config["permisos"]
    )
    initial_page = row.pagina_inicial or role_config["pagina_inicial"]
    if initial_page not in permissions:
        initial_page = permissions[0] if permissions else role_config["pagina_inicial"]

    return {
        **payload,
        "sub": str(row.id),
        "username": row.username,
        "nombre": row.nombre,
        "rol": role,
        "permisos": permissions,
        "pagina_inicial": initial_page,
    }


def require_permission(permission: str):
    def dependency(user=Depends(get_current_user)):
        if user.get("rol", "").strip().lower() == "admin":
            return user
        permisos = user.get("permisos", [])
        if permission not in permisos:
            raise HTTPException(status_code=403, detail="No tienes permisos para acceder a esta sección.")
        return user
    return dependency


def require_any_permission(*permissions: str):
    def dependency(user=Depends(get_current_user)):
        if user.get("rol", "").strip().lower() == "admin":
            return user
        if not any(permission in user.get("permisos", []) for permission in permissions):
            raise HTTPException(status_code=403, detail="No tienes permisos para acceder a esta sección.")
        return user
    return dependency


def get_default_role_config(role):
    key = (role or "").strip().lower()
    data = PERMISOS_POR_ROL.get(key, {"permisos": [], "pagina_inicial": "dashboard"})
    return {
        "permisos": list(data.get("permisos", [])),
        "pagina_inicial": data.get("pagina_inicial", "dashboard"),
    }


def parse_permissions(value, role):
    default = get_default_role_config(role)["permisos"]
    if (role or "").strip().lower() == "admin":
        return default
    if not value:
        return default
    try:
        if isinstance(value, str):
            parsed = json.loads(value)
        else:
            parsed = value
        if isinstance(parsed, list):
            permisos = [p for p in parsed if p in PERMISOS_VALIDOS]
            return permisos or default
        return default
    except (TypeError, ValueError):
        return default


def get_role_config(role):
    key = (role or "").strip().lower()
    default = get_default_role_config(key)
    conn = get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("SELECT permisos, pagina_inicial FROM roles_config WHERE rol = ?", key)
        row = cursor.fetchone()
        if row:
            permisos = parse_permissions(row.permisos, key)
            pagina = row.pagina_inicial if row.pagina_inicial in PERMISOS_VALIDOS else default["pagina_inicial"]
            if pagina not in permisos:
                pagina = permisos[0] if permisos else default["pagina_inicial"]
            return {"permisos": permisos, "pagina_inicial": pagina}
        cursor.execute(
            "INSERT INTO roles_config (rol, permisos, pagina_inicial) VALUES (?, ?, ?)",
            key,
            json.dumps(default["permisos"]),
            default["pagina_inicial"],
        )
        conn.commit()
        return default
    finally:
        cursor.close()
        conn.close()


def require_admin(user=Depends(get_current_user)):
    role = user.get("rol")
    if not isinstance(role, str) or role.strip().lower() != "admin":
        raise HTTPException(status_code=403, detail="Acceso solo para administradores.")
    return user
