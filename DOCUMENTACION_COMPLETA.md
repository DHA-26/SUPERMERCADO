# Documentación completa del proyecto OsiMarket

## 1. Propósito y alcance

OsiMarket es una aplicación web para administrar operaciones básicas de un supermercado. Reúne:

- Inicio de sesión y control de acceso por rol y permiso.
- Catálogo e inventario de productos, categorías, existencias y vencimientos.
- Punto de venta con carrito, registro de transacciones y descuento de inventario.
- Asociación de tarjetas NFC a productos y lectura de tarjetas mediante un Arduino RC522.
- Consulta de ventas, indicadores del negocio y generación de reportes para administración.
- Administración de usuarios, estados, roles, permisos y página inicial.

La interfaz está escrita en React y JavaScript, se desarrolla/compila con Vite y consume una API REST hecha con FastAPI. Los datos persistentes se guardan en Microsoft SQL Server. El firmware de Arduino lee el UID de una tarjeta y lo envía al navegador por USB/serial; el navegador hace la búsqueda del producto en la API.

Esta documentación describe los archivos y comportamientos presentes en el repositorio al momento de su elaboración. No presupone que una instalación local tenga ya configuradas la base de datos, las categorías o las credenciales.

## 2. Arquitectura y recorrido de datos

```text
Persona usuaria
  └─ Navegador (React + React Router)
       ├─ Pantallas, formularios y estado temporal
       ├─ Axios: solicitudes HTTP bajo /api
       ├─ Web Serial API: lectura USB desde Arduino (NFC)
       └─ Vite: servidor de desarrollo y proxy /api
             └─ FastAPI / Uvicorn (puerto 8000)
                  ├─ Autenticación, permisos y endpoints
                  ├─ Reglas de ventas, inventario y reportes
                  └─ pyodbc / ODBC Driver 17
                        └─ Microsoft SQL Server

Arduino + RC522 ── USB/serial (9600 baudios) ──> Navegador
```

1. React inicia desde `frontend/src/main.jsx`, monta `App` y envuelve las rutas en `AuthProvider`.
2. Las páginas llaman a los servicios de `frontend/src/services/`, o directamente a `api.js`, para enviar solicitudes a `/api`.
3. El servidor de desarrollo de Vite reenvía `/api` a `http://127.0.0.1:8000`; Axios no necesita conocer la URL local de FastAPI.
4. FastAPI valida el cuerpo de las solicitudes con modelos Pydantic. Las rutas protegidas extraen el JWT del encabezado HTTP de autenticación (esquema Bearer) y comprueban los permisos.
5. Los módulos de negocio abren conexiones a SQL Server mediante `database.get_connection()`. La API devuelve JSON, salvo la exportación Excel, que devuelve un archivo XLSX.
6. Para NFC, el navegador lee líneas seriales del Arduino, normaliza el UID y solicita el producto por su código; el firmware no accede directamente a la API ni a la base de datos.

## 3. Estructura del repositorio

### Raíz

| Archivo o carpeta | Función |
|---|---|
| `run.bat` | Abre dos consolas: una activa `.venv` y arranca Uvicorn en `backend`; la otra ejecuta el servidor Vite en `frontend`. |
| `.gitignore` | Excluye entornos Python, bytecode, archivos `.env`, dependencias y compilados del frontend, archivos de IDE y logs. |
| `backend/` | API, autenticación y acceso a SQL Server. |
| `frontend/` | Aplicación React, recursos web y configuración de Vite. |
| `arduino/` | Firmware para el lector RC522. |
| `Querys SQLSERVER/` | Scripts SQL para crear/preparar la base y cargar ejemplos o revisar datos. |
| `Mockups/` | Capturas de referencia de pantallas: Dashboard, Escáner, Inventario, Punto de venta, Ventas, Vencimientos y Administradores. Son imágenes de diseño, no código ejecutable. |

### Backend

| Archivo | Responsabilidad |
|---|---|
| `backend/main.py` | Crea la aplicación FastAPI, configura CORS, inicializa la base al arrancar, monta routers y define autenticación, administración de usuarios y configuración de roles. |
| `backend/database.py` | Carga variables de entorno, crea conexiones ODBC a SQL Server y define `init_db()`, que crea las tablas principales si faltan. |
| `backend/auth.py` | Hash y verificación de contraseñas con bcrypt, emisión y decodificación de JWT, carga del usuario autenticado y dependencias de autorización. |
| `backend/productos.py` | Endpoints del inventario, vencimientos, categorías y asociación/consulta NFC. |
| `backend/ventas.py` | Esquemas de venta, métricas, historial y registro transaccional de ventas con comprobación y descuento de existencias. |
| `backend/reportes.py` | Construye datos agregados de ventas e inventario, entrega el reporte JSON y crea un libro Excel con varias hojas. |
| `backend/create_admin.py` | Script manual para insertar un usuario administrador inicial; no lo invoca automáticamente `run.bat` ni el evento de inicio de FastAPI. |
| `backend/requirements.txt` | Dependencias Python fijadas para ejecutar la API, conectarse a SQL Server y construir archivos XLSX. |
| `backend/.env.example` | Plantilla de variables de entorno; copiar a `backend/.env` y reemplazar todos los valores de ejemplo. El archivo `.env` local está excluido por Git. |

### Frontend

| Archivo | Responsabilidad |
|---|---|
| `frontend/index.html` | Documento HTML anfitrión en español, define el título, viewport, fuentes web y elemento raíz `#root`. |
| `frontend/package.json` | Dependencias y comandos `dev`, `build` y `preview`. React 18, React Router 6, Axios y Vite. |
| `frontend/package-lock.json` | Bloquea las versiones resueltas por npm. |
| `frontend/vite.config.js` | Activa el plugin React y configura el proxy `/api` hacia FastAPI en el puerto 8000. |
| `frontend/eslint.config.js` | Reglas de ESLint para JavaScript/JSX, React Hooks y React Refresh; excluye `dist`. |
| `frontend/README.md` | Texto base de la plantilla React + Vite; no es una guía específica del negocio. |
| `frontend/src/main.jsx` | Punto de entrada React: carga estilos globales, activa `StrictMode` y monta la aplicación. |
| `frontend/src/App.jsx` | Define rutas, inicialización de contexto y páginas públicas/protegidas. |
| `frontend/src/index.css` | Tokens de color, tipografías, reglas globales y scrollbar. |
| `frontend/src/context/AuthContext.jsx` | Mantiene la sesión en memoria y `sessionStorage`, valida sesión restaurada con `/auth/me`, e informa rol, permisos y página inicial. |
| `frontend/src/services/api.js` | Instancia Axios con base `/api`, adjunta el token y borra la sesión/redirige si recibe HTTP 401. |
| `frontend/src/services/productosService.js` | Funciones Axios para catálogo, categorías, CRUD, vencimientos y NFC. |
| `frontend/src/services/ventasService.js` | Funciones Axios para registrar ventas, consultar métricas e historial. |
| `frontend/src/components/ProtectedRoute.jsx` | Espera la carga de sesión y restringe una ruta por autenticación, rol de administrador opcional o permiso. |
| `frontend/src/components/Layout.jsx` | Distribuye la navegación lateral y el contenido de cada pantalla autenticada. |
| `frontend/src/components/Sidebar.jsx` | Muestra la marca, persona y rol, filtra enlaces según permisos y permite cerrar sesión. |
| `frontend/src/components/ProductoModal.jsx` | Formulario modal compartido para crear/editar productos, categorías, precio, existencias, NFC y vencimiento. |
| `frontend/src/components/AlertaVencimiento.jsx` | Indicador visual de fecha: sin fecha, vencido, vence hoy, próximo (30 días o menos) o vigente. |
| `frontend/src/components/CarritoItem.jsx` | Fila de carrito con precio unitario, subtotal, control de cantidad y eliminación. |
| `frontend/src/components/ReciboModal.jsx` | Recibo de la venta recién confirmada, con identificador, artículos y total. |
| `frontend/src/pages/Login.jsx` | Formulario de acceso y redirección basada en la página inicial/permisos del usuario. |
| `frontend/src/pages/Dashboard.jsx` | Indicadores del negocio, filtros de fecha, listas de atención y reporte administrativo imprimible/Excel. |
| `frontend/src/pages/Inventario.jsx` | Catálogo, filtros, gestión de categorías y operaciones de producto. |
| `frontend/src/pages/Scanner.jsx` | Conecta el Arduino por Web Serial, captura UID y lo asocia a un producto. |
| `frontend/src/pages/PuntoDeVenta.jsx` | Catálogo vendible, búsqueda, lector NFC, carrito y finalización de compra. |
| `frontend/src/pages/Ventas.jsx` | Historial filtrable por fecha, persona y rol. |
| `frontend/src/pages/Vencimientos.jsx` | Listado de productos vencidos o que vencen en los siguientes 30 días. |
| `frontend/src/pages/Usuarios.jsx` | Alta, edición, activación, desactivación, eliminación y asignación individual de permisos/rol. |
| `frontend/src/components/*.module.css` | Estilos aislados por componente (alerta, carrito, layout, modal de producto, recibo y barra lateral). |
| `frontend/src/pages/*.module.css` | Estilos aislados de cada pantalla. `Vencimientos.module.css` contiene la presentación de esa página; `index.css` aporta los valores globales. |
| `frontend/public/favicon.svg`, `frontend/public/icons.svg` | Recursos SVG estáticos. `icons.svg` contiene símbolos SVG reutilizables. |
| `frontend/public/IMG/1.png` y `2.jpeg`–`8.jpeg` | Recursos gráficos. El código de login/reporte utiliza `/IMG/1.png`; los demás son recursos visuales del proyecto. |

Los estilos `.module.css` corresponden a su componente/página homónimo. En conjunto establecen disposición, color, espaciado, tipografía, formularios, tablas, estados, diálogos y presentación de impresión. Los valores comunes (colores, fuentes, radios y sombras) se centralizan en `index.css`.

### Arduino y SQL

| Archivo | Función |
|---|---|
| `arduino/osi_market_nfc/osi_market_nfc.ino/osi_market_nfc.ino.ino` | Programa Arduino: inicializa SPI y MFRC522, anuncia el estado por serial, lee UID y lo imprime en hexadecimal. |
| `Querys SQLSERVER/CONSULTAS.sql` | Ejemplos de creación/selección de base de datos, inserción de usuario de prueba y consultas de usuarios. |
| `Querys SQLSERVER/tarjetas_nfc_ejemplo.sql` | Inserta o actualiza cinco productos de ejemplo asociados a códigos NFC; puede usarse repetidamente para mantener esos datos de muestra. |
| `Querys SQLSERVER/usuarios_permisos.sql` | Script de compatibilidad: agrega `permisos` si no existe y establece permisos predeterminados por rol para usuarios sin permisos. |

## 4. Interfaz y navegación

### Rutas

| Ruta | Pantalla | Permiso requerido |
|---|---|---|
| `/login` | Inicio de sesión | Pública; una sesión ya activa se redirige a su inicio. |
| `/dashboard` | Indicadores y reportes | `dashboard` |
| `/inventario` | Productos y categorías | `inventario` |
| `/scanner` | Asociación de tarjetas | `scanner` |
| `/punto-de-venta` | Caja/venta | `punto_de_venta` |
| `/ventas` | Historial | `ventas` |
| `/vencimientos` | Alertas de vencimiento | `vencimientos` |
| `/usuarios` | Administración | `usuarios` |
| Cualquier otra ruta | Redirección a inicio permitido o `/login` | Depende de la sesión |

El `ProtectedRoute` evita el acceso a personas no autenticadas. Si alguien autenticado carece del permiso necesario, muestra “Acceso denegado” y un botón para ir a su página inicial. La navegación lateral solo presenta los enlaces incluidos en `permisos`.

### Pantallas de negocio

- **Login:** valida que usuario y contraseña estén completos, muestra el error enviado por el servidor y navega al inicio configurado. `AuthContext` guarda el objeto de usuario y el token en `sessionStorage`, no en almacenamiento persistente entre sesiones del navegador.
- **Dashboard:** calcula y muestra ventas e ingresos para un rango aplicado; presenta hasta cinco productos próximos/vencidos y hasta cinco con stock de cinco unidades o menos. El reporte administrativo incluye resumen, detalle de ventas, inventario actual, vencimientos y ranking de más vendidos. “Vista previa / PDF” construye una vista HTML imprimible y utiliza la impresión del navegador para guardar como PDF; la API no genera un PDF. “Descargar Excel” recibe un `.xlsx`.
- **Inventario:** permite buscar por nombre, filtrar por categoría, por intervalo inclusivo de fechas de vencimiento y por alertas (30 días o menos, incluidos los ya vencidos). Sin fecha registrada, un producto no aparece cuando se aplica el filtro de fechas. Permite alta/edición, borrado con confirmación y renombrado/eliminación de categorías. Eliminar una categoría deja sus productos sin categoría, no los elimina.
- **Modal de producto:** nombre, precio y stock son obligatorios en el formulario. Categoría puede ser nueva o vacía; el NFC es opcional. “Sin fecha de caducidad” envía `null`; si se registra fecha, se muestra su alerta. La UI valida nombre, precio positivo y stock no negativo antes del envío.
- **Escáner NFC:** enumera puertos ya autorizados o solicita uno; lee texto serial, reconoce una línea `UID:`/`UID=`, quita espacios y convierte hexadecimales a mayúsculas. Tras escoger producto, envía la asociación al backend y recarga los productos. Lista los productos que ya tienen tarjeta asociada.
- **Punto de venta:** solo ofrece productos con stock, código NFC y no vencidos; permite filtrar por nombre, añadir desde catálogo o lector, cambiar cantidad sin exceder stock disponible, quitar artículos y finalizar. Tras confirmación, muestra el recibo y actualiza el stock local. La verificación final de existencias y vencimiento también ocurre en backend.
- **Ventas:** filtra el historial por fechas, rol, usuario seleccionado y búsqueda textual de nombre. La lista muestra número, fecha, usuario, rol, unidades y total. El selector de usuarios depende de la respuesta de `/api/usuarios`.
- **Vencimientos:** obtiene desde servidor productos vencidos y aquellos cuya fecha llega dentro de 30 días, y permite filtrar por estado/categoría. Muestra contadores generales para vencidos, hoy, próximos y total seguido.
- **Usuarios:** crea cuentas, confirma contraseñas y permite asignar rol, permisos individuales y página inicial. Al editar permite cambiar nombre y/o contraseña, rol, permisos, página inicial y estado. La pantalla filtra por nombre/rol. El backend impide que un administrador se quite a sí mismo el rol, se desactive o se elimine.

## 5. Roles y autorización

Los identificadores de permiso aceptados son `dashboard`, `inventario`, `scanner`, `punto_de_venta`, `ventas`, `vencimientos` y `usuarios`.

| Rol predeterminado | Permisos | Página inicial |
|---|---|---|
| Administrador (`admin`) | Todos | Dashboard |
| Cajero (`cajero`) | Punto de venta, vencimientos | Punto de venta |
| Bodeguero (`bodeguero`) | Escáner | Escáner |

Los permisos predeterminados se definen en `auth.py`. SQL guarda permisos como JSON en una columna de texto. Los administradores siempre reciben el conjunto completo: el backend exige que el permiso administrativo se conserve íntegro. El backend contiene endpoints para leer/actualizar configuración global de roles; cambiar esa configuración actualiza además los permisos y página inicial de las cuentas existentes con ese rol. La pantalla `Usuarios.jsx` consulta la configuración para mostrar valores por defecto, pero no contiene una llamada para editar la configuración global de roles.

`require_permission` permite el acceso a administradores y, para otros usuarios, exige el permiso solicitado. `require_any_permission` exige al menos uno de varios permisos. `require_admin` limita operaciones exclusivamente a `admin`.

## 6. API REST

Todas las rutas de negocio están bajo `/api`. Las protegidas esperan un token Bearer. FastAPI genera además su documentación interactiva estándar, aunque el proyecto no añade una pantalla de API propia.

| Método y ruta | Acceso | Uso |
|---|---|---|
| `POST /api/auth/login` | Público | Recibe `username` y `password`; valida credenciales y devuelve identidad, rol, permisos, página inicial y JWT. |
| `GET /api/auth/me` | Usuario autenticado | Valida el token y devuelve el usuario vigente, estado y permisos actuales. |
| `POST /api/usuarios` | Administrador | Crea usuario con rol válido, al menos seis caracteres de contraseña, permisos permitidos y página inicial incluida entre sus permisos. |
| `GET /api/usuarios` | Administrador | Lista datos de usuarios, estado, fecha de creación, permisos y página inicial; no devuelve contraseña. |
| `PUT /api/usuarios/{usuario_id}` | Administrador | Actualiza campos enviados (nombre, rol, activo, permisos, contraseña y página inicial). |
| `DELETE /api/usuarios/{usuario_id}` | Administrador | Elimina solo si existe y no tiene ventas; si hay ventas, la respuesta solicita desactivar en lugar de borrar. |
| `GET /api/roles-config` | Administrador | Lista permisos y página inicial configurados por rol. |
| `PUT /api/roles-config/{rol}` | Administrador | Valida rol/permisos/página inicial, guarda la configuración global y la aplica a los usuarios del rol. |
| `GET /api/productos/` | Dashboard, inventario, scanner o punto de venta | Lista productos y calcula `dias_restantes` usando SQL Server; ordena por vencimiento y nombre. |
| `GET /api/productos/categorias` | Inventario | Lista nombres de categoría. |
| `GET /api/productos/vencimientos` | Dashboard o vencimientos | Devuelve productos con fecha dentro de los siguientes 30 días o vencidos. |
| `GET /api/productos/nfc/{codigo_nfc}` | Scanner o punto de venta | Busca por UID NFC y devuelve información necesaria del producto. |
| `PUT /api/productos/asociar-nfc/{producto_id}` | Scanner | Normaliza y asocia el UID; comprueba producto existente y evita duplicarlo en otro producto. |
| `PUT /api/productos/categorias/{categoria}` | Inventario | Renombra categoría en la tabla de categorías y en los productos asociados. |
| `DELETE /api/productos/categorias/{categoria}` | Inventario | Elimina la categoría y establece a `NULL` la categoría de sus productos. |
| `POST /api/productos/` | Inventario | Crea producto y registra categoría si se proporcionó. |
| `PUT /api/productos/{producto_id}` | Inventario | Actualiza únicamente campos enviados no nulos; devuelve error si no se envió ningún cambio. |
| `DELETE /api/productos/{producto_id}` | Inventario | Elimina las referencias de detalle de venta del producto y luego el producto. |
| `GET /api/ventas/resumen` | Dashboard | Devuelve total de ventas, ingresos del rango, ingresos/ventas de hoy, productos registrados, stock bajo (≤5) y vencimientos (≤30 días). |
| `GET /api/ventas/` | Ventas | Historial filtrable por fecha inicial/final, usuario y rol; agrega unidades por transacción. |
| `POST /api/ventas/` | Punto de venta | Recibe `{ "items": [{ "producto_id": n, "cantidad": n }] }`; retorna ID, total e ítems del recibo. |
| `GET /api/reportes/` | Administrador | Devuelve JSON de resumen, ventas, inventario, vencimientos y ranking; admite `fecha_desde`/`fecha_hasta`. |
| `GET /api/reportes/excel` | Administrador | Descarga libro XLSX con hojas Resumen, Ventas, Inventario, Vencimientos y Más vendidos. |

Los extremos de fecha del historial/reporte se interpretan como fechas incluidas. Para el filtro superior SQL se usa el día siguiente como límite exclusivo cuando se trabaja con fechas y horas.

### Validaciones importantes en venta

Pydantic exige al menos un artículo y cantidad mayor que cero. El backend impide repetir un producto en la misma venta, verifica que todos existan, rechaza productos vencidos y cantidades superiores al stock. Lee productos con bloqueos de actualización (`UPDLOCK`, `ROWLOCK`), crea cabecera y detalle, descuenta existencias y confirma todo en una transacción. Si ocurre un error HTTP o de persistencia, revierte la transacción.

El total utiliza `Decimal` para calcular subtotales a partir del precio almacenado; el historial conserva el precio unitario que se guardó en el detalle, lo que permite reflejar el precio usado en esa venta aunque el precio actual del catálogo cambie.

## 7. Esquema de datos

`backend/database.py:init_db()` crea las siguientes tablas si no existen:

| Tabla | Columnas principales | Relación y propósito |
|---|---|---|
| `usuarios` | `id`, `username`, `nombre`, `password`, `rol`, `activo`, `creado_en`, `permisos`, `pagina_inicial` | Cuenta de acceso. `username` es único; `password` guarda el hash bcrypt, no la contraseña legible. |
| `roles_config` | `rol`, `permisos`, `pagina_inicial` | Configuración predeterminada compartida por rol. |
| `productos` | `id`, `nombre`, `codigo_nfc`, `categoria`, `precio`, `stock`, `fecha_vencimiento`, `creado_en` | Catálogo e inventario. NFC es único; categoría y fecha pueden ser nulas. |
| `ventas` | `id`, `usuario_id`, `total`, `fecha` | Cabecera de transacción; `usuario_id` referencia `usuarios`. |
| `detalle_ventas` | `id`, `venta_id`, `producto_id`, `cantidad`, `precio_unit` | Líneas de una venta; referencias a `ventas` y `productos`. |

`id` es entero autoincremental. Los importes SQL se guardan como `DECIMAL(10,2)`, las existencias como enteros y las fechas de vencimiento como `DATE`. Las tablas de venta usan fecha/hora `DATETIME` con `GETDATE()` como valor inicial. La base requiere Microsoft SQL Server y el controlador ODBC Driver 17.

### Nota operativa sobre categorías

El código consulta y modifica una tabla SQL llamada `categorias` (al menos `id` y `nombre`), pero `init_db()` no crea esa tabla y los scripts SQL incluidos no contienen una sentencia `CREATE TABLE categorias`. Por ello, para que las funciones de categorías y la carga del inventario puedan trabajar, esa tabla debe existir previamente o debe incorporarse a la inicialización de esquema. Esto es una dependencia del estado de la base, no una tabla que el repositorio cree hoy de forma automática.

### Nota operativa sobre cuentas iniciales

La inicialización de FastAPI crea tablas, pero no crea un usuario administrador automáticamente. `backend/create_admin.py` solicita el usuario, nombre y contraseña de forma interactiva; la contraseña no se almacena en el código ni se muestra en la consola. `Querys SQLSERVER/CONSULTAS.sql` también es un script manual de preparación/consulta.

## 8. Configuración y ejecución local

### Requisitos

- Windows, Python y npm/Node.js instalados.
- Microsoft SQL Server accesible desde la máquina.
- ODBC Driver 17 for SQL Server instalado.
- Entorno Python en `.venv` en la raíz, con las dependencias de `backend/requirements.txt`.
- Dependencias npm instaladas en `frontend/`.
- Variables privadas de entorno del backend configuradas en `backend/.env` a partir de `backend/.env.example`. El código utiliza `DB_SERVER`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `SECRET_KEY`, `ALGORITHM` y `ACCESS_TOKEN_EXPIRE_MINUTES`; `SECRET_KEY` es obligatoria y no tiene un valor predeterminado.
- Base de datos seleccionada y esquema requerido ya disponible, incluida la tabla `categorias` mencionada anteriormente.

### Arranque rápido previsto

1. Copiar `backend/.env.example` a `backend/.env`, configurar los datos de conexión y generar una clave JWT aleatoria (por ejemplo, con `python -c "import secrets; print(secrets.token_urlsafe(32))"`). No compartir ni subir el archivo `.env`.
2. Crear/activar `.venv` en la raíz e instalar las dependencias de `backend/requirements.txt`.
3. Instalar dependencias de npm en `frontend/`.
4. Ejecutar `run.bat`. La primera consola inicia `uvicorn main:app --reload` en `backend`; la segunda inicia `npm run dev` en `frontend`.
5. Abrir la URL local que informe Vite, normalmente `http://localhost:5173`. El proxy de desarrollo dirige llamadas `/api` a `http://127.0.0.1:8000`.
6. Para el lector, conectar el Arduino y abrir el sistema desde `localhost` en Chrome o Edge, navegadores compatibles con Web Serial.

La API permite orígenes locales 5173 y 5174 en CORS. `run.bat` presupone que el entorno virtual ya existe en `..\\.venv` respecto de `backend` y que las dependencias de frontend ya están instaladas; no instala dependencias por sí solo.

### Compilación del frontend

Desde `frontend/`, `npm run build` compila los recursos de producción en `frontend/dist`. `npm run preview` sirve esa compilación localmente. `npm run dev` es el modo de desarrollo con recarga en caliente.

## 9. Lector NFC: hardware y protocolo

El firmware incluye `SPI.h` y `MFRC522.h`; define `RST_PIN` como 9 y `SS_PIN` como 10. En `setup()` inicia el serial a 9600 baudios, SPI y el lector, configura ganancia de antena y verifica el registro de versión del RC522. Informa error si el dispositivo no responde y, en caso contrario, anuncia disponibilidad.

En cada iteración, el Arduino espera una tarjeta nueva, lee su UID, lo imprime como bytes hexadecimales en mayúsculas separados por espacios con cero inicial cuando aplica, termina con salto de línea, detiene la comunicación con la tarjeta y espera a que se retire antes de leer otra.

Ejemplo conceptual de línea: `UID: 0D 11 76 E3`. El frontend elimina prefijo/espacios, lo transforma en `0D1176E3` y comprueba que tenga entre 8 y 20 caracteres hexadecimales. La tabla de productos almacena el UID normalizado sin espacios. El archivo `.ino` fija pines de señal, pero el repositorio no documenta un diagrama de cableado completo; se debe respetar la alimentación especificada por el módulo RC522.

La conexión serial se cierra/cancela al desconectar o desmontar la página. Mensajes de inicialización del Arduino no se consideran UID; el cliente traduce errores comunes de navegador/puerto en mensajes para la persona usuaria.

## 10. Reportes y cálculos

- **Resumen del Dashboard:** el rango de fechas filtra las ventas e ingresos; la cantidad de productos, el stock bajo y los vencimientos representan el estado actual del inventario.
- **Productos por revisar:** condición de vencimiento `fecha_vencimiento <= hoy + 30 días`, incluyendo vencidos.
- **Stock bajo:** cinco unidades o menos. Dashboard presenta solo cinco filas cuando hay más.
- **Valor estimado del inventario:** precio de venta actual multiplicado por stock. Es una estimación basada en precio actual; no es costo de compra ni ganancia.
- **Ranking de más vendidos:** suma unidades y subtotales por producto para el periodo elegido, ordenado por unidades descendentes y nombre como desempate.
- **Excel:** encabezados y formato visual, filtros y fila superior congelada en hojas de datos; los textos que empiezan con `=`, `+`, `-` o `@` se protegen como texto para evitar que Excel los interprete como fórmulas. La hoja Resumen incluye métricas y una nota sobre valor estimado.
- **Vista imprimible:** el cliente solicita el reporte JSON y muestra una vista previa HTML; `window.print()` permite imprimirla o guardarla como PDF desde el navegador.

## 11. Configuración técnica y convenciones

- **FastAPI/Pydantic:** define endpoints sin una capa ORM. Las consultas se ejecutan con `pyodbc` y parámetros `?` para valores SQL; algunas cláusulas `SET` se construyen desde campos permitidos por modelos.
- **Autenticación:** bcrypt para contraseñas, JWT firmado con algoritmo configurable (por defecto HS256) y vencimiento configurable (por defecto 480 minutos). El frontend conserva la sesión en `sessionStorage`.
- **React:** componentes funcionales y hooks (`useState`, `useEffect`, `useMemo`, `useRef`). React Router gestiona URLs; CSS Modules acotan clases por archivo.
- **Importes:** UI y API muestran quetzales (`Q`) y reportes de Excel usan formato monetario con prefijo Q.
- **Fechas:** interfaz y reportes locales usan `es-GT`; SQL Server calcula intervalos de vencimiento.
- **Vite:** proxy del frontend usado en desarrollo, no es en sí una configuración de despliegue de producción.

## 12. Límites y aspectos a confirmar antes de operar

1. La tabla `categorias` no está en la rutina de inicialización incluida, pero el código la requiere para listar y gestionar categorías.
2. Crear el esquema no crea automáticamente cuentas. El procedimiento seguro de alta inicial debe definirse antes de una instalación nueva.
3. `create_admin.py` realiza una inserción directa y pide la contraseña al ejecutarse; no ejecutar repetidamente con un usuario ya existente.
4. `auth.py` requiere que `SECRET_KEY` esté definida antes de iniciar la API; guardar una clave aleatoria privada en `backend/.env` y rotarla según la política del entorno.
5. La pantalla permite que el navegador use Web Serial; por compatibilidad y seguridad se requiere un navegador compatible y un origen seguro (localhost suele estar permitido). El puerto no debe estar abierto simultáneamente en otra aplicación como el Monitor Serial del IDE.
6. El borrado de producto elimina sus filas de `detalle_ventas` antes de borrar el producto. Por tanto, puede borrar líneas históricas vinculadas a ese producto, aunque la cabecera de venta permanezca; valorar la política de conservación de auditoría antes de usarlo con datos importantes.
7. Los scripts SQL de ejemplo modifican datos reales si se ejecutan contra una base de producción. Revisar base y contenido antes de ejecutarlos.
8. El README de frontend es el README genérico de Vite y no sustituye esta guía ni detalla el procedimiento de instalación del backend.
9. La carpeta `frontend/dist` puede contener compilados locales; el `.gitignore` excluye `dist`, `node_modules` y `.vite`.

## 13. Glosario

- **API REST:** interfaz HTTP que usan el navegador y el backend para intercambiar JSON/archivos.
- **JWT:** token firmado que identifica la sesión; el cliente lo envía como Bearer.
- **UID:** identificador hexadecimal único que el lector RC522 obtiene de una tarjeta NFC.
- **RC522 / MFRC522:** módulo lector RFID/NFC utilizado con Arduino por SPI.
- **Web Serial API:** capacidad del navegador para comunicarse con puertos seriales desde una página web.
- **Router:** agrupación de endpoints FastAPI con una ruta y etiquetas comunes.
- **CSS Module:** hoja de estilos cuyo nombre de clase queda encapsulado por archivo.
- **Stock bajo:** definición aplicada por el proyecto a existencias de cinco unidades o menos.
- **Vencimiento próximo:** fecha dentro de los siguientes 30 días; incluye productos vencidos en los contadores/listas de seguimiento.
