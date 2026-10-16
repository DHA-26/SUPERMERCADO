USE supermercado_db;
GO

-- Datos iniciales de ejemplo para las cinco tarjetas NFC.
-- Los nombres, precios y stock se pueden editar después desde Inventario.

IF EXISTS (SELECT 1 FROM productos WHERE codigo_nfc = '0D1176E3')
    UPDATE productos SET nombre = 'Queso fresco', categoria = 'Lácteos', precio = 25.00 WHERE codigo_nfc = '0D1176E3';
ELSE
    INSERT INTO productos (nombre, codigo_nfc, categoria, precio, stock) VALUES ('Queso fresco', '0D1176E3', 'Lácteos', 25.00, 10);
GO

IF EXISTS (SELECT 1 FROM productos WHERE codigo_nfc = '339A1930')
    UPDATE productos SET nombre = 'Leche entera 1L', categoria = 'Lácteos', precio = 12.50 WHERE codigo_nfc = '339A1930';
ELSE
    INSERT INTO productos (nombre, codigo_nfc, categoria, precio, stock) VALUES ('Leche entera 1L', '339A1930', 'Lácteos', 12.50, 10);
GO

IF EXISTS (SELECT 1 FROM productos WHERE codigo_nfc = 'CE19EF1D')
    UPDATE productos SET nombre = 'Bebida gaseosa 2L', categoria = 'Bebidas', precio = 18.00 WHERE codigo_nfc = 'CE19EF1D';
ELSE
    INSERT INTO productos (nombre, codigo_nfc, categoria, precio, stock) VALUES ('Bebida gaseosa 2L', 'CE19EF1D', 'Bebidas', 18.00, 10);
GO

IF EXISTS (SELECT 1 FROM productos WHERE codigo_nfc = '823F9102')
    UPDATE productos SET nombre = 'Arroz 1kg', categoria = 'Abarrotes', precio = 10.00 WHERE codigo_nfc = '823F9102';
ELSE
    INSERT INTO productos (nombre, codigo_nfc, categoria, precio, stock) VALUES ('Arroz 1kg', '823F9102', 'Abarrotes', 10.00, 10);
GO

IF EXISTS (SELECT 1 FROM productos WHERE codigo_nfc = 'F32FE22C')
    UPDATE productos SET nombre = 'Jabón líquido 1L', categoria = 'Limpieza', precio = 22.00 WHERE codigo_nfc = 'F32FE22C';
ELSE
    INSERT INTO productos (nombre, codigo_nfc, categoria, precio, stock) VALUES ('Jabón líquido 1L', 'F32FE22C', 'Limpieza', 22.00, 10);
GO

SELECT id, nombre, codigo_nfc, categoria, precio, stock
FROM productos
WHERE codigo_nfc IN ('0D1176E3', '339A1930', 'CE19EF1D', '823F9102', 'F32FE22C');
GO
