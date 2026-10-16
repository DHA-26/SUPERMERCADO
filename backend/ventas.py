from decimal import Decimal
from typing import List, Optional
from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from auth import require_permission
from database import get_connection


router = APIRouter(prefix="/api/ventas", tags=["ventas"])


class DetalleVentaCreate(BaseModel):
    producto_id: int
    cantidad: int = Field(gt=0)


class VentaCreate(BaseModel):
    items: List[DetalleVentaCreate] = Field(min_length=1)


@router.get("/resumen")
def obtener_resumen(
    fecha_desde: Optional[date] = None,
    fecha_hasta: Optional[date] = None,
    admin=Depends(require_permission("dashboard")),
):
    """Devuelve los indicadores principales para el dashboard."""
    if fecha_desde and fecha_hasta and fecha_desde > fecha_hasta:
        raise HTTPException(
            status_code=400,
            detail="La fecha Desde no puede ser posterior a la fecha Hasta.",
        )

    connection = get_connection()
    cursor = connection.cursor()
    try:
        condiciones = []
        parametros = []
        if fecha_desde:
            condiciones.append("fecha >= ?")
            parametros.append(fecha_desde)
        if fecha_hasta:
            condiciones.append("fecha < DATEADD(day, 1, ?)")
            parametros.append(fecha_hasta)
        filtro = f"WHERE {' AND '.join(condiciones)}" if condiciones else ""

        cursor.execute(f"""
            SELECT
                COUNT(*) AS total_ventas,
                COALESCE(SUM(total), 0) AS ingresos_totales,
                COALESCE(SUM(CASE WHEN CAST(fecha AS DATE) = CAST(GETDATE() AS DATE) THEN total ELSE 0 END), 0) AS ingresos_hoy,
                COALESCE(SUM(CASE WHEN CAST(fecha AS DATE) = CAST(GETDATE() AS DATE) THEN 1 ELSE 0 END), 0) AS ventas_hoy
            FROM ventas
            {filtro}
        """, *parametros)
        resumen = cursor.fetchone()

        cursor.execute("SELECT COUNT(*) FROM productos")
        total_productos = cursor.fetchone()[0]
        cursor.execute("SELECT COUNT(*) FROM productos WHERE stock <= 5")
        stock_bajo = cursor.fetchone()[0]
        cursor.execute("""
            SELECT COUNT(*) FROM productos
            WHERE fecha_vencimiento IS NOT NULL
              AND fecha_vencimiento <= DATEADD(day, 30, GETDATE())
        """)
        vencimientos = cursor.fetchone()[0]

        return {
            "total_ventas": resumen.total_ventas,
            "ingresos_totales": float(resumen.ingresos_totales),
            "ingresos_hoy": float(resumen.ingresos_hoy),
            "ventas_hoy": resumen.ventas_hoy,
            "total_productos": total_productos,
            "stock_bajo": stock_bajo,
            "vencimientos": vencimientos,
        }
    finally:
        cursor.close()
        connection.close()


@router.get("/")
def listar_ventas(
    fecha_desde: Optional[date] = None,
    fecha_hasta: Optional[date] = None,
    usuario_id: Optional[int] = None,
    rol: Optional[str] = None,
    admin=Depends(require_permission("ventas")),
):
    """Lista las ventas recientes con el usuario que las registró."""
    connection = get_connection()
    cursor = connection.cursor()
    try:
        condiciones = []
        parametros = []
        if fecha_desde:
            condiciones.append("CAST(v.fecha AS DATE) >= ?")
            parametros.append(fecha_desde)
        if fecha_hasta:
            condiciones.append("CAST(v.fecha AS DATE) <= ?")
            parametros.append(fecha_hasta)
        if usuario_id:
            condiciones.append("v.usuario_id = ?")
            parametros.append(usuario_id)
        if rol:
            condiciones.append("LOWER(u.rol) = LOWER(?)")
            parametros.append(rol)
        where = f"WHERE {' AND '.join(condiciones)}" if condiciones else ""

        cursor.execute(f"""
            SELECT v.id, v.total, v.fecha, u.nombre AS usuario, u.rol AS rol,
                   COALESCE(SUM(d.cantidad), 0) AS unidades
            FROM ventas v
            LEFT JOIN usuarios u ON u.id = v.usuario_id
            LEFT JOIN detalle_ventas d ON d.venta_id = v.id
            {where}
                GROUP BY v.id, v.total, v.fecha, u.nombre, u.rol
            ORDER BY v.fecha DESC
        """, *parametros)
        return [
            {
                "id": row.id,
                "total": float(row.total),
                "fecha": str(row.fecha),
                "usuario": row.usuario or "Sin usuario",
                "rol": row.rol or "Sin rol",
                "unidades": int(row.unidades),
            }
            for row in cursor.fetchall()
        ]
    finally:
        cursor.close()
        connection.close()


@router.post("/", status_code=201)
def crear_venta(body: VentaCreate, user=Depends(require_permission("punto_de_venta"))):
    """Registra una venta, descuenta el stock y devuelve el recibo."""
    connection = get_connection()
    cursor = connection.cursor()

    try:
        usuario_id = int(user["sub"])
        producto_ids = [item.producto_id for item in body.items]

        if len(producto_ids) != len(set(producto_ids)):
            raise HTTPException(
                status_code=400,
                detail="No se puede repetir un producto dentro de la misma venta.",
            )

        placeholders = ", ".join("?" for _ in producto_ids)
        cursor.execute(
            f"""
            SELECT id, nombre, precio, stock, fecha_vencimiento
            FROM productos WITH (UPDLOCK, ROWLOCK)
            WHERE id IN ({placeholders})
            """,
            *producto_ids,
        )
        productos = {row.id: row for row in cursor.fetchall()}

        if len(productos) != len(producto_ids):
            raise HTTPException(status_code=404, detail="Uno o más productos no existen.")

        recibo_items = []
        total = Decimal("0")

        for item in body.items:
            producto = productos[item.producto_id]
            if producto.fecha_vencimiento and producto.fecha_vencimiento < date.today():
                raise HTTPException(
                    status_code=400,
                    detail=f"No se puede vender '{producto.nombre}' porque está vencido.",
                )
            if item.cantidad > producto.stock:
                raise HTTPException(
                    status_code=400,
                    detail=f"Stock insuficiente para '{producto.nombre}'. Disponible: {producto.stock}.",
                )

            precio = Decimal(str(producto.precio))
            subtotal = precio * item.cantidad
            total += subtotal
            recibo_items.append(
                {
                    "producto_id": producto.id,
                    "nombre": producto.nombre,
                    "cantidad": item.cantidad,
                    "precio_unitario": float(precio),
                    "subtotal": float(subtotal),
                }
            )

        cursor.execute(
            "INSERT INTO ventas (usuario_id, total) OUTPUT INSERTED.id VALUES (?, ?)",
            usuario_id,
            total,
        )
        venta_id = cursor.fetchone()[0]

        for item in body.items:
            producto = productos[item.producto_id]
            cursor.execute(
                """
                INSERT INTO detalle_ventas (venta_id, producto_id, cantidad, precio_unit)
                VALUES (?, ?, ?, ?)
                """,
                venta_id,
                item.producto_id,
                item.cantidad,
                producto.precio,
            )
            cursor.execute(
                "UPDATE productos SET stock = stock - ? WHERE id = ?",
                item.cantidad,
                item.producto_id,
            )

        connection.commit()
        return {
            "id": venta_id,
            "usuario_id": usuario_id,
            "total": float(total),
            "items": recibo_items,
        }
    except HTTPException:
        connection.rollback()
        raise
    except Exception as error:
        connection.rollback()
        raise HTTPException(status_code=500, detail=f"Error al registrar la venta: {error}")
    finally:
        cursor.close()
        connection.close()
