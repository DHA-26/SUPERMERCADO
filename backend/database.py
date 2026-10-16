import pyodbc
import os
from dotenv import load_dotenv

load_dotenv()

def get_connection():
    """Retorna una conexión a SQL Server."""
    conn_str = (
        f"DRIVER={{ODBC Driver 17 for SQL Server}};"
        f"SERVER={os.getenv('DB_SERVER')};"
        f"DATABASE={os.getenv('DB_NAME')};"
        f"UID={os.getenv('DB_USER')};"
        f"PWD={os.getenv('DB_PASSWORD')};"
    )
    return pyodbc.connect(conn_str)


def init_db():
    """Crea las tablas si no existen."""
    conn = get_connection()
    cursor = conn.cursor()

    # Tabla de usuarios
    cursor.execute("""
        IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='usuarios' AND xtype='U')
        CREATE TABLE usuarios (
            id          INT IDENTITY(1,1) PRIMARY KEY,
            username    NVARCHAR(60)  UNIQUE NOT NULL,
            nombre      NVARCHAR(120) NOT NULL,
            password    NVARCHAR(255) NOT NULL,
            rol         NVARCHAR(20)  NOT NULL DEFAULT 'cajero',
            activo      BIT           NOT NULL DEFAULT 1,
            creado_en   DATETIME      DEFAULT GETDATE(),
            permisos    NVARCHAR(MAX) NULL,
            pagina_inicial NVARCHAR(50) NULL
        )
    """)

    cursor.execute("""
        IF COL_LENGTH('usuarios', 'pagina_inicial') IS NULL
        ALTER TABLE usuarios ADD pagina_inicial NVARCHAR(50) NULL
    """)

    # Configuración dinámica de roles
    cursor.execute("""
        IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='roles_config' AND xtype='U')
        CREATE TABLE roles_config (
            rol           NVARCHAR(20) PRIMARY KEY,
            permisos      NVARCHAR(MAX) NOT NULL,
            pagina_inicial NVARCHAR(50) NOT NULL
        )
    """)

    # Tabla de productos
    cursor.execute("""
        IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='productos' AND xtype='U')
        CREATE TABLE productos (
            id              INT IDENTITY(1,1) PRIMARY KEY,
            nombre          NVARCHAR(150) NOT NULL,
            codigo_nfc      NVARCHAR(100) UNIQUE,
            categoria       NVARCHAR(80),
            precio          DECIMAL(10,2) NOT NULL,
            stock           INT           NOT NULL DEFAULT 0,
            fecha_vencimiento DATE,
            creado_en       DATETIME      DEFAULT GETDATE()
        )
    """)

    # Tabla de ventas
    cursor.execute("""
        IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='ventas' AND xtype='U')
        CREATE TABLE ventas (
            id          INT IDENTITY(1,1) PRIMARY KEY,
            usuario_id  INT REFERENCES usuarios(id),
            total       DECIMAL(10,2) NOT NULL,
            fecha       DATETIME      DEFAULT GETDATE()
        )
    """)

    # Tabla de detalle de ventas
    cursor.execute("""
        IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='detalle_ventas' AND xtype='U')
        CREATE TABLE detalle_ventas (
            id          INT IDENTITY(1,1) PRIMARY KEY,
            venta_id    INT REFERENCES ventas(id),
            producto_id INT REFERENCES productos(id),
            cantidad    INT           NOT NULL,
            precio_unit DECIMAL(10,2) NOT NULL
        )
    """)

    conn.commit()
    cursor.close()
    conn.close()
    print("✅ Base de datos inicializada correctamente.")