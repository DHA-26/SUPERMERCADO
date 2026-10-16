USE supermercado_db;
GO

IF COL_LENGTH('dbo.usuarios', 'permisos') IS NULL
BEGIN
    ALTER TABLE dbo.usuarios ADD permisos NVARCHAR(MAX) NULL;
END;
GO

-- Permisos por defecto: admin ve todo; cajero solo vende y consulta vencimientos.
UPDATE dbo.usuarios
SET permisos = CASE
    WHEN LOWER(LTRIM(RTRIM(rol))) = 'admin'
        THEN N'["dashboard","inventario","scanner","punto_de_venta","ventas","vencimientos","usuarios"]'
    WHEN LOWER(LTRIM(RTRIM(rol))) = 'bodeguero'
        THEN N'["scanner"]'
    ELSE N'["punto_de_venta","vencimientos"]'
END
WHERE permisos IS NULL OR LTRIM(RTRIM(permisos)) = '';
GO

SELECT id, username, nombre, rol, activo, permisos
FROM dbo.usuarios
ORDER BY id;
GO
