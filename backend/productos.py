from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import Optional
from datetime import date
from database import get_connection
from auth import require_any_permission, require_permission

router = APIRouter(prefix="/api/productos", tags=["productos"])


# ── Schemas ──────────────────────────────────────────

class ProductoCreate(BaseModel):
    nombre:            str
    codigo_nfc:        Optional[str] = None
    categoria:         Optional[str] = None
    precio:            float
    stock:             int
    fecha_vencimiento: Optional[date] = None


class CategoriaUpdate(BaseModel):
    nombre_nuevo: str


class CodigoNfcUpdate(BaseModel):
    codigo_nfc: str


@router.get("/categorias")
def listar_categorias(user=Depends(require_permission("inventario"))):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT nombre FROM categorias ORDER BY nombre")
    categorias = [row.nombre for row in cursor.fetchall()]
    cursor.close()
    conn.close()
    return categorias


class ProductoUpdate(BaseModel):
    nombre:            Optional[str]  = None
    codigo_nfc:        Optional[str]  = None
    categoria:         Optional[str]  = None
    precio:            Optional[float] = None
    stock:             Optional[int]   = None
    fecha_vencimiento: Optional[date]  = None


# ── Rutas ────────────────────────────────────────────

@router.get("/")
def listar_productos(user=Depends(require_any_permission("dashboard", "inventario", "scanner", "punto_de_venta"))):
    """Lista todos los productos con días restantes hasta vencimiento."""
    conn   = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT
            id, nombre, codigo_nfc, categoria,
            precio, stock, fecha_vencimiento, creado_en,
            CASE
                WHEN fecha_vencimiento IS NOT NULL
                THEN DATEDIFF(day, GETDATE(), fecha_vencimiento)
                ELSE NULL
            END AS dias_restantes
        FROM productos
        ORDER BY fecha_vencimiento ASC, nombre ASC
    """)
    rows = cursor.fetchall()
    cursor.close()
    conn.close()

    return [
        {
            "id":                r.id,
            "nombre":            r.nombre,
            "codigo_nfc":        r.codigo_nfc,
            "categoria":         r.categoria,
            "precio":            float(r.precio),
            "stock":             r.stock,
            "fecha_vencimiento": str(r.fecha_vencimiento) if r.fecha_vencimiento else None,
            "creado_en":         str(r.creado_en),
            "dias_restantes":    r.dias_restantes,
        }
        for r in rows
    ]


@router.get("/vencimientos")
def productos_por_vencer(user=Depends(require_any_permission("dashboard", "vencimientos"))):
    """Productos que vencen en los próximos 30 días o ya vencidos."""
    conn   = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT
            id, nombre, categoria, stock, fecha_vencimiento,
            DATEDIFF(day, GETDATE(), fecha_vencimiento) AS dias_restantes
        FROM productos
        WHERE fecha_vencimiento IS NOT NULL
          AND fecha_vencimiento <= DATEADD(day, 30, GETDATE())
        ORDER BY fecha_vencimiento ASC
    """)
    rows = cursor.fetchall()
    cursor.close()
    conn.close()

    return [
        {
            "id":                r.id,
            "nombre":            r.nombre,
            "categoria":         r.categoria,
            "stock":             r.stock,
            "fecha_vencimiento": str(r.fecha_vencimiento),
            "dias_restantes":    r.dias_restantes,
        }
        for r in rows
    ]


@router.get("/nfc/{codigo_nfc}")
def buscar_por_nfc(codigo_nfc: str, user=Depends(require_any_permission("scanner", "punto_de_venta"))):
    """Busca un producto por el código enviado por el lector NFC."""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id, nombre, codigo_nfc, categoria, precio, stock FROM productos WHERE codigo_nfc = ?", codigo_nfc)
    row = cursor.fetchone()
    cursor.close()
    conn.close()

    if not row:
        raise HTTPException(status_code=404, detail=f"No existe un producto con código NFC '{codigo_nfc}'.")

    return {
        "id": row.id,
        "nombre": row.nombre,
        "codigo_nfc": row.codigo_nfc,
        "categoria": row.categoria,
        "precio": float(row.precio),
        "stock": row.stock,
    }


@router.put("/asociar-nfc/{producto_id}")
def asociar_nfc(producto_id: int, body: CodigoNfcUpdate, usuario=Depends(require_permission("scanner"))):
    """Asocia una tarjeta sin permitir cambios en los demás datos del producto."""
    codigo = body.codigo_nfc.replace(" ", "").strip().upper()
    if not codigo:
        raise HTTPException(status_code=400, detail="El código NFC es obligatorio.")
    conn = get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("SELECT id FROM productos WHERE id = ?", producto_id)
        if not cursor.fetchone():
            raise HTTPException(status_code=404, detail="Producto no encontrado.")
        cursor.execute("SELECT id FROM productos WHERE codigo_nfc = ? AND id <> ?", codigo, producto_id)
        if cursor.fetchone():
            raise HTTPException(status_code=400, detail="La tarjeta ya está asociada a otro producto.")
        cursor.execute("UPDATE productos SET codigo_nfc = ? WHERE id = ?", codigo, producto_id)
        conn.commit()
    except HTTPException:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()
    return {"message": "Tarjeta NFC asociada correctamente."}


@router.put("/categorias/{categoria}")
def renombrar_categoria(categoria: str, body: CategoriaUpdate, admin=Depends(require_permission("inventario"))):
    """Renombra una categoría en todos los productos que la utilizan."""
    nombre_nuevo = body.nombre_nuevo.strip()
    if not nombre_nuevo:
        raise HTTPException(status_code=400, detail="El nombre de la categoría no puede estar vacío.")

    conn = get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("SELECT id FROM categorias WHERE nombre = ?", categoria)
        if not cursor.fetchone():
            raise HTTPException(status_code=404, detail="Categoría no encontrada.")
        cursor.execute("SELECT id FROM categorias WHERE nombre = ?", nombre_nuevo)
        if cursor.fetchone():
            raise HTTPException(status_code=400, detail="Ya existe una categoría con ese nombre.")
        cursor.execute("UPDATE productos SET categoria = ? WHERE categoria = ?", nombre_nuevo, categoria)
        cursor.execute("UPDATE categorias SET nombre = ? WHERE nombre = ?", nombre_nuevo, categoria)
        conn.commit()
    except HTTPException:
        conn.rollback()
        raise
    except Exception as error:
        conn.rollback()
        raise HTTPException(status_code=400, detail=f"No se pudo renombrar la categoría: {error}")
    finally:
        cursor.close()
        conn.close()

    return {"message": "Categoría actualizada correctamente."}


@router.delete("/categorias/{categoria}")
def eliminar_categoria(categoria: str, admin=Depends(require_permission("inventario"))):
    """Quita una categoría de los productos sin eliminar los productos."""
    conn = get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("SELECT id FROM categorias WHERE nombre = ?", categoria)
        if not cursor.fetchone():
            raise HTTPException(status_code=404, detail="Categoría no encontrada.")
        cursor.execute("UPDATE productos SET categoria = NULL WHERE categoria = ?", categoria)
        cursor.execute("DELETE FROM categorias WHERE nombre = ?", categoria)
        conn.commit()
    except HTTPException:
        conn.rollback()
        raise
    except Exception as error:
        conn.rollback()
        raise HTTPException(status_code=400, detail=f"No se pudo eliminar la categoría: {error}")
    finally:
        cursor.close()
        conn.close()

    return {"message": "Categoría eliminada correctamente."}


@router.post("/", status_code=201)
def crear_producto(body: ProductoCreate, admin=Depends(require_permission("inventario"))):
    """Crea un nuevo producto. Solo admin."""
    conn   = get_connection()
    cursor = conn.cursor()
    try:
        if body.categoria:
            cursor.execute("IF NOT EXISTS (SELECT 1 FROM categorias WHERE nombre = ?) INSERT INTO categorias (nombre) VALUES (?)", body.categoria, body.categoria)
        cursor.execute("""
            INSERT INTO productos
                (nombre, codigo_nfc, categoria, precio, stock, fecha_vencimiento)
            VALUES (?, ?, ?, ?, ?, ?)
        """,
            body.nombre, body.codigo_nfc, body.categoria,
            body.precio, body.stock, body.fecha_vencimiento
        )
        conn.commit()
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error al crear producto: {str(e)}")
    finally:
        cursor.close()
        conn.close()

    return {"message": f"Producto '{body.nombre}' creado correctamente."}


@router.put("/{producto_id}")
def editar_producto(producto_id: int, body: ProductoUpdate, admin=Depends(require_permission("inventario"))):
    """Edita un producto existente. Solo admin."""
    conn   = get_connection()
    cursor = conn.cursor()

    # Verificar que existe
    cursor.execute("SELECT id FROM productos WHERE id = ?", producto_id)
    if not cursor.fetchone():
        raise HTTPException(status_code=404, detail="Producto no encontrado.")

    # Construir SET dinámico solo con campos enviados
    campos = {k: v for k, v in body.model_dump().items() if v is not None}
    if not campos:
        raise HTTPException(status_code=400, detail="No se enviaron campos para actualizar.")

    set_clause = ", ".join(f"{k} = ?" for k in campos)
    valores    = list(campos.values()) + [producto_id]

    try:
        cursor.execute(f"UPDATE productos SET {set_clause} WHERE id = ?", *valores)
        conn.commit()
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error al actualizar: {str(e)}")
    finally:
        cursor.close()
        conn.close()

    return {"message": "Producto actualizado correctamente."}


@router.delete("/{producto_id}", status_code=204)
def eliminar_producto(producto_id: int, admin=Depends(require_permission("inventario"))):
    """Elimina un producto y sus referencias en detalle de ventas. Solo admin."""
    conn   = get_connection()
    cursor = conn.cursor()

    cursor.execute("SELECT id FROM productos WHERE id = ?", producto_id)
    if not cursor.fetchone():
        raise HTTPException(status_code=404, detail="Producto no encontrado.")

    try:
        # SQL Server bloquea la eliminación del producto si existen registros en detalle_ventas
        # que lo referencian. Se eliminan primero esas referencias para dejar el producto sin dependencias.
        cursor.execute("DELETE FROM detalle_ventas WHERE producto_id = ?", producto_id)
        cursor.execute("DELETE FROM productos WHERE id = ?", producto_id)
        conn.commit()
    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=400, detail=f"Error al eliminar: {str(e)}")
    finally:
        cursor.close()
        conn.close()