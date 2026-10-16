from collections import defaultdict
from datetime import date, datetime
from io import BytesIO
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from openpyxl import Workbook
from openpyxl.drawing.image import Image
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from starlette.responses import StreamingResponse

from auth import require_admin
from database import get_connection


router = APIRouter(prefix="/api/reportes", tags=["reportes"])

HEADER_FILL = PatternFill("solid", fgColor="20324A")
HEADER_FONT = Font(color="FFFFFF", bold=True)
TITLE_FONT = Font(size=18, bold=True, color="20324A")
ACCENT_FONT = Font(bold=True, color="2878D0")
MONEY_FORMAT = '"Q" #,##0.00'
DATE_FORMAT = "dd/mm/yyyy"
DATETIME_FORMAT = "dd/mm/yyyy hh:mm"


def _to_iso(value):
    return value.isoformat(sep=" ") if isinstance(value, datetime) else value.isoformat() if isinstance(value, date) else value


def _as_float(value):
    return float(value or 0)


def _build_report(fecha_desde, fecha_hasta):
    if fecha_desde and fecha_hasta and fecha_desde > fecha_hasta:
        raise HTTPException(status_code=400, detail="La fecha Desde no puede ser posterior a la fecha Hasta.")

    conditions = []
    params = []
    if fecha_desde:
        conditions.append("v.fecha >= ?")
        params.append(fecha_desde)
    if fecha_hasta:
        conditions.append("v.fecha < DATEADD(day, 1, ?)")
        params.append(fecha_hasta)
    sales_filter = f"WHERE {' AND '.join(conditions)}" if conditions else ""

    connection = get_connection()
    cursor = connection.cursor()
    try:
        cursor.execute(
            f"SELECT COUNT(*) AS total_ventas, COALESCE(SUM(v.total), 0) AS ingresos "
            f"FROM ventas v {sales_filter}",
            *params,
        )
        sales_summary = cursor.fetchone()

        cursor.execute(
            f"""
            SELECT
                v.id AS venta_id, v.fecha, COALESCE(u.nombre, 'Sin usuario') AS usuario,
                COALESCE(u.rol, 'Sin rol') AS rol, COALESCE(p.nombre, 'Producto eliminado') AS producto,
                d.producto_id, COALESCE(p.categoria, 'Sin categoría') AS categoria,
                COALESCE(d.cantidad, 0) AS cantidad, COALESCE(d.precio_unit, 0) AS precio_unitario,
                COALESCE(d.cantidad * d.precio_unit, 0) AS subtotal
            FROM ventas v
            LEFT JOIN usuarios u ON u.id = v.usuario_id
            LEFT JOIN detalle_ventas d ON d.venta_id = v.id
            LEFT JOIN productos p ON p.id = d.producto_id
            {sales_filter}
            ORDER BY v.fecha DESC, v.id DESC, p.nombre
            """,
            *params,
        )
        sales = [
            {
                "venta_id": row.venta_id,
                "fecha": _to_iso(row.fecha),
                "usuario": row.usuario,
                "rol": row.rol,
                "producto": row.producto,
                "producto_id": row.producto_id,
                "categoria": row.categoria,
                "cantidad": int(row.cantidad),
                "precio_unitario": _as_float(row.precio_unitario),
                "subtotal": _as_float(row.subtotal),
            }
            for row in cursor.fetchall()
        ]

        cursor.execute(
            f"""
            SELECT COALESCE(SUM(d.cantidad), 0) AS unidades
            FROM ventas v
            INNER JOIN detalle_ventas d ON d.venta_id = v.id
            {sales_filter}
            """,
            *params,
        )
        sold_units = int(cursor.fetchone().unidades)

        cursor.execute("""
            SELECT id, nombre, codigo_nfc, categoria, precio, stock, fecha_vencimiento,
                   DATEDIFF(day, CAST(GETDATE() AS DATE), fecha_vencimiento) AS dias_restantes
            FROM productos
            ORDER BY nombre
        """)
        products = []
        for row in cursor.fetchall():
            unit_price = _as_float(row.precio)
            stock = int(row.stock)
            products.append({
                "id": row.id,
                "nombre": row.nombre,
                "codigo_nfc": row.codigo_nfc or "",
                "categoria": row.categoria or "Sin categoría",
                "precio": unit_price,
                "stock": stock,
                "valor_existencia": unit_price * stock,
                "fecha_vencimiento": _to_iso(row.fecha_vencimiento),
                "dias_restantes": row.dias_restantes,
            })

        expiring = [
            {
                **product,
                "estado": "Vencido" if product["dias_restantes"] < 0
                else "Vence hoy" if product["dias_restantes"] == 0
                else "Por vencer",
            }
            for product in products
            if product["dias_restantes"] is not None and product["dias_restantes"] <= 30
        ]
    finally:
        cursor.close()
        connection.close()

    ranking = defaultdict(lambda: {"producto": "", "categoria": "", "unidades": 0, "ingresos": 0.0})
    for sale in sales:
        if sale["cantidad"] <= 0:
            continue
        key = sale["producto_id"] or sale["producto"]
        item = ranking[key]
        item["producto"] = sale["producto"]
        item["categoria"] = sale["categoria"]
        item["unidades"] += sale["cantidad"]
        item["ingresos"] += sale["subtotal"]
    best_sellers = [
        values
        for _, values in sorted(
            ranking.items(),
            key=lambda entry: (-entry[1]["unidades"], entry[1]["producto"].casefold()),
        )
    ]

    period = "Todo el historial"
    if fecha_desde or fecha_hasta:
        period = f"{fecha_desde or 'Inicio'} a {fecha_hasta or 'Hoy'}"

    return {
        "periodo": period,
        "resumen": {
            "total_ventas": int(sales_summary.total_ventas),
            "ingresos": _as_float(sales_summary.ingresos),
            "unidades_vendidas": sold_units,
            "productos_registrados": len(products),
            "unidades_en_inventario": sum(product["stock"] for product in products),
            "productos_stock_bajo": sum(product["stock"] <= 5 for product in products),
            "valor_estimado_inventario": round(sum(product["valor_existencia"] for product in products), 2),
            "productos_vencidos": sum(item["estado"] == "Vencido" for item in expiring),
            "productos_por_vencer": sum(item["estado"] != "Vencido" for item in expiring),
        },
        "ventas": sales,
        "inventario": products,
        "vencimientos": expiring,
        "productos_mas_vendidos": best_sellers,
    }


@router.get("/")
def obtener_reporte(
    fecha_desde: date | None = None,
    fecha_hasta: date | None = None,
    admin=Depends(require_admin),
):
    return _build_report(fecha_desde, fecha_hasta)


def _safe_excel_text(value):
    if isinstance(value, str) and value.lstrip().startswith(("=", "+", "-", "@")):
        return f"'{value}"
    return value


def _excel_date(value):
    return date.fromisoformat(value[:10]) if value else None


def _add_data_sheet(workbook, title, headers, rows, date_columns=(), datetime_columns=(), money_columns=()):
    sheet = workbook.create_sheet(title)
    sheet.append(headers)
    for cell in sheet[1]:
        cell.fill = HEADER_FILL
        cell.font = HEADER_FONT
        cell.alignment = Alignment(vertical="center", wrap_text=True)

    for row in rows:
        sheet.append([_safe_excel_text(value) for value in row])

    sheet.freeze_panes = "A2"
    sheet.auto_filter.ref = sheet.dimensions
    sheet.sheet_view.showGridLines = False
    sheet.sheet_properties.pageSetUpPr.fitToPage = True
    sheet.page_setup.orientation = "landscape"
    sheet.page_setup.fitToWidth = 1
    for index, column in enumerate(sheet.columns, 1):
        values = [len(str(cell.value or "")) for cell in column]
        sheet.column_dimensions[get_column_letter(index)].width = min(max(max(values, default=10) + 2, 12), 42)
    for row in sheet.iter_rows(min_row=2):
        for cell in row:
            if cell.column in date_columns and isinstance(cell.value, (date, datetime)):
                cell.number_format = DATE_FORMAT
            elif cell.column in datetime_columns and isinstance(cell.value, datetime):
                cell.number_format = DATETIME_FORMAT
            elif cell.column in money_columns:
                cell.number_format = MONEY_FORMAT
    return sheet


def _create_workbook(report):
    workbook = Workbook()
    summary = workbook.active
    summary.title = "Resumen"
    summary.sheet_view.showGridLines = False
    summary.merge_cells("A1:C1")
    summary["A1"] = "OsiMarket | Reporte general"
    summary["A1"].font = TITLE_FONT
    summary["A2"] = "Período"
    summary["A2"].font = ACCENT_FONT
    summary["B2"] = report["periodo"]
    summary["A4"] = "Indicador"
    summary["B4"] = "Resultado"
    for cell in summary[4][:2]:
        cell.fill = HEADER_FILL
        cell.font = HEADER_FONT
    labels = [
        ("Ventas registradas", report["resumen"]["total_ventas"]),
        ("Ingresos por ventas", report["resumen"]["ingresos"], MONEY_FORMAT),
        ("Unidades vendidas", report["resumen"]["unidades_vendidas"]),
        ("Productos registrados", report["resumen"]["productos_registrados"]),
        ("Unidades en inventario", report["resumen"]["unidades_en_inventario"]),
        ("Productos con stock bajo (5 o menos)", report["resumen"]["productos_stock_bajo"]),
        ("Valor estimado del inventario al precio actual", report["resumen"]["valor_estimado_inventario"], MONEY_FORMAT),
        ("Productos vencidos", report["resumen"]["productos_vencidos"]),
        ("Productos por vencer (próximos 30 días)", report["resumen"]["productos_por_vencer"]),
    ]
    for label, value, *number_format in labels:
        summary.append([label, value])
        if number_format:
            summary.cell(summary.max_row, 2).number_format = number_format[0]
    summary.cell(summary.max_row + 2, 1, "El valor estimado del inventario usa los precios actuales; no representa costo de compra ni ganancia.")
    summary.column_dimensions["A"].width = 48
    summary.column_dimensions["B"].width = 24
    summary.freeze_panes = "A5"
    summary.sheet_properties.pageSetUpPr.fitToPage = True
    summary.page_setup.fitToWidth = 1

    logo_path = Path(__file__).resolve().parent.parent / "frontend" / "public" / "IMG" / "1.png"
    if logo_path.is_file():
        logo = Image(str(logo_path))
        logo.width = 120
        logo.height = 72
        summary.add_image(logo, "D1")

    sales_rows = [
        (
            item["venta_id"], datetime.fromisoformat(item["fecha"]) if item["fecha"] else None,
            item["usuario"], item["rol"], item["producto"], item["categoria"],
            item["cantidad"], item["precio_unitario"], item["subtotal"],
        )
        for item in report["ventas"]
    ]
    _add_data_sheet(
        workbook, "Ventas",
        ["N.º venta", "Fecha y hora", "Usuario", "Rol", "Producto", "Categoría", "Unidades", "Precio unitario", "Subtotal"],
        sales_rows, datetime_columns=(2,), money_columns=(8, 9),
    )

    inventory_rows = [
        (item["id"], item["nombre"], item["codigo_nfc"], item["categoria"], item["precio"],
         item["stock"], item["valor_existencia"], _excel_date(item["fecha_vencimiento"]))
        for item in report["inventario"]
    ]
    _add_data_sheet(
        workbook, "Inventario",
        ["ID", "Producto", "Código NFC", "Categoría", "Precio actual", "Existencias",
         "Valor estimado", "Fecha de vencimiento"],
        inventory_rows, date_columns=(8,), money_columns=(5, 7),
    )

    expiry_rows = [
        (item["nombre"], item["categoria"], _excel_date(item["fecha_vencimiento"]), item["dias_restantes"],
         item["stock"], item["estado"])
        for item in report["vencimientos"]
    ]
    _add_data_sheet(
        workbook, "Vencimientos",
        ["Producto", "Categoría", "Fecha de vencimiento", "Días restantes", "Existencias", "Estado"],
        expiry_rows, date_columns=(3,),
    )

    ranking_rows = [
        (index, item["producto"], item["categoria"], item["unidades"], round(item["ingresos"], 2))
        for index, item in enumerate(report["productos_mas_vendidos"], 1)
    ]
    _add_data_sheet(
        workbook, "Más vendidos",
        ["Posición", "Producto", "Categoría", "Unidades vendidas", "Ingresos"],
        ranking_rows, money_columns=(5,),
    )

    output = BytesIO()
    workbook.save(output)
    output.seek(0)
    return output


@router.get("/excel")
def exportar_excel(
    fecha_desde: date | None = None,
    fecha_hasta: date | None = None,
    admin=Depends(require_admin),
):
    report = _build_report(fecha_desde, fecha_hasta)
    workbook = _create_workbook(report)
    filename = f"osimarket-reporte-{date.today().isoformat()}.xlsx"
    return StreamingResponse(
        workbook,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
