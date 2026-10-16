CREATE DATABASE supermercado_db;

USE supermercado_db;

INSERT INTO usuarios (username, nombre, password, rol)
VALUES (
  'admin',
  'Denilson Leal',
  '$2b$12$LrYys8e0B7vmncc6JQ8sTeSIHhhdCJ2n45xeN2e9147q8MS3ndwRS',
  'admin'
);

USE supermercado_db;
SELECT * FROM usuarios;

USE supermercado_db;
SELECT id, username, nombre, rol, password FROM usuarios;