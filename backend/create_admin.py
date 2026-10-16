from getpass import getpass

from auth import hash_password
from database import get_connection

username = input("Usuario administrador: ").strip()
nombre = input("Nombre del administrador: ").strip()
password = getpass("Contraseña: ")
confirmation = getpass("Confirma la contraseña: ")

if not username or not nombre or not password:
    raise SystemExit("Usuario, nombre y contraseña son obligatorios.")
if password != confirmation:
    raise SystemExit("Las contraseñas no coinciden.")

password_hash = hash_password(password)
rol = "admin"

conn = get_connection()
cursor = conn.cursor()

try:
    cursor.execute(
        """
        INSERT INTO usuarios (username, nombre, password, rol)
        VALUES (?, ?, ?, ?)
        """,
        (username, nombre, password_hash, rol),
    )
    conn.commit()
finally:
    cursor.close()
    conn.close()

print("Admin creado correctamente")