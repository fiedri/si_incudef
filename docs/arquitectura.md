# Arquitectura, estructura del código y seguridad

SI-INCUDEF es un sistema de información para el registro y consulta de cultores y agrupaciones culturales. Técnicamente se compone de **dos artefactos derivados de un único código fuente**: un repositorio de desarrollo y un paquete portable de producción. Este documento describe cómo está construido, cómo se organiza, cómo se ejecuta en el equipo del cliente y qué garantías de seguridad ofrece.

---

## 1. Visión general: un código, dos artefactos

| Artefacto | Propósito | Dónde vive |
| --- | --- | --- |
| **Repositorio de desarrollo** | Código fuente, migraciones, scripts de siembra, binarios de Windows y utilidades de empaquetado. | `sistema_cultores/` |
| **Paquete portable de producción** | Bundle cerrado que se copia a la máquina Windows 8.1 del cliente y se ejecuta sin instalar nada. | `dist/SistemaCultores/` (generado por `scripts/bundle.sh`) |

Ambos comparten el mismo proyecto SvelteKit. La diferencia no está en el código, sino en **qué se incluye y cómo arranca**: el repositorio necesita Node, Yarn y dependencias de desarrollo; el bundle lleva su propio runtime, sus dependencias de producción y una base de datos que se crea en el destino.

---

## 2. Arquitectura de desarrollo y estructura del código

A nivel de desarrollo y organización del código, SI-INCUDEF adopta una **arquitectura monolítica full-stack organizada por capas** (*Package by Layer*). La lógica se divide en cuatro capas funcionales que convergen en un único proyecto, sin servicios externos ni API separada:

1. **Capa de presentación (Frontend):** Svelte 4 y Tailwind CSS v3. Renderiza la interfaz reactiva, gestiona componentes y define los estilos visuales. Se complementa con `lucide-svelte` (iconografía), `clsx` + `tailwind-merge` (composición de clases) y DataTables para las tablas.
2. **Capa de aplicación y lógica de negocio (Backend):** SvelteKit 1 sobre Node.js v16.20.2. Gestiona el enrutamiento con *Form Actions* y *endpoints* `+server.ts`, la validación con Zod, las sesiones mediante cookie HTTP firmada (JWT), las políticas de acceso por rol y la generación dinámica de reportes PDF/Excel.
3. **Capa de acceso a datos (ORM):** Drizzle ORM 0.29, con esquema tipado en TypeScript y repositorios por dominio. Ejecuta operaciones CRUD, consultas con múltiples `JOIN` (estado → municipio → parroquia → cultor) y controla las migraciones SQL versionadas.
4. **Capa de persistencia:** `better-sqlite3` como controlador nativo síncrono de baja latencia. Expone transacciones ACID, restricciones `CHECK` y llaves foráneas declaradas en el esquema. El build de producción usa `@sveltejs/adapter-node`, que genera un servidor Node autónomo en `app/build/index.js`.



---

## 3. Arquitectura de empaquetado, ejecución y despliegue

A nivel de infraestructura, la aplicación se consolida como una **aplicación web autocontenida y portable** (*Zero-Config / Standalone Bundle*). Esta estrategia elimina la necesidad de instalar o configurar servidores web externos (Apache/Nginx) o gestores de bases de datos independientes (MySQL/PostgreSQL) en los equipos de oficina.

El modelo de ejecución local se desglosa en los siguientes componentes:

1. **Runtime embebido:** el bundle incluye binarios portátiles de **Node.js v16.20.2 LTS** para 32 y 64 bits (`bin/node-x86.exe`, `bin/node-x64.exe`). Al ejecutarse, el sistema arranca sin instalación previa en el host ni permisos de administrador. Node 16 es la última rama con compatibilidad binaria nativa para Windows 8.1.
2. **Base de datos local embebida:** la persistencia se materializa en un único archivo binario (`data/sistema.db`) gestionado por SQLite 3 a través de `better-sqlite3`. Esto aísla los datos, simplifica el respaldo (copia directa del archivo) y elimina dependencias de red o servicios en segundo plano.
3. **Cliente de visualización aislado (modo app nativa):** el sistema lanza Chrome en modo aplicación (`--app=http://127.0.0.1:3000`) con un perfil propio (`perfil-chrome/`). Se ocultan barra de direcciones, pestañas y marcadores, simulando una aplicación de escritorio nativa y manteniendo compatibilidad con Windows 8.1 legacy.

---

## 4. Organización de directorios y módulos funcionales

### 4.1 Repositorio de desarrollo

```text
sistema_cultores/
├── app/                          # Proyecto SvelteKit (todo el código)
│   ├── src/
│   │   ├── routes/
│   │   │   ├── +layout.svelte    # Layout raíz
│   │   │   ├── +error.svelte     # Página de error global
│   │   │   ├── +page.ts          # Redirección raíz → /app
│   │   │   ├── auth/             # login, config, recovery, logout
│   │   │   └── app/
│   │   │       ├── +layout.svelte
│   │   │       ├── +layout.server.ts   # Exige sesión en todo /app
│   │   │       ├── +page.*             # Dashboard
│   │   │       ├── cultores/           # Listado, detalle [id], datatable
│   │   │       ├── agrupaciones/       # CRUD, datatable, integrantes
│   │   │       ├── reportes/           # Vista previa + exportar PDF/Excel
│   │   │       └── (admin)/            # users, bitacora, configuraciones
│   │   ├── lib/
│   │   │   ├── components/       # cultores, disciplinas, dialogs, ui
│   │   │   ├── reportes/         # beneficios, export, resumen
│   │   │   ├── schemas/          # Validación Zod (auth, cultor, etc.)
│   │   │   ├── server/
│   │   │   │   ├── api/datatable.ts        # Contrato DataTables
│   │   │   │   ├── auth/                   # guards, jwt, password
│   │   │   │   ├── db/                     # index, schemas, repositories/
│   │   │   │   ├── reportes/export-server.ts
│   │   │   │   └── bitacora.ts             # Auditoría best-effort
│   │   │   ├── stores/           # alert, ui
│   │   │   ├── types/            # bitacora, cultor, dashboard
│   │   │   └── utils/cn.ts
│   │   ├── app.html
│   │   ├── app.d.ts
│   │   └── hooks.server.ts       # Resolución de sesión en cada request
│   ├── drizzle/                  # Migraciones SQL + snapshots (meta/)
│   ├── scripts/                  # init-db, seed/catalogo, verify-*
│   ├── static/                   # favicon, fuentes, robots.txt
│   ├── package.json
│   ├── svelte.config.js          # adapter-node
│   ├── vite.config.ts
│   ├── tailwind.config.ts
│   └── drizzle.config.ts
├── bin/                          # node.exe x86/x64 + better_sqlite3 .node
├── deploy/                       # install.bat, init.vbs, run/stop/backup
├── scripts/                      # bundle.sh, get-node.sh
├── tests/                        # Pruebas de instalación y seed
├── docs/                         # Requerimientos, stack, arquitectura
└── dist/                         # Bundle generado por bundle.sh
```

### 4.2 Paquete portable de producción

```text
SistemaCultores/
├── app/
│   ├── build/                    # Salida de adapter-node (index.js + assets)
│   ├── node_modules/             # Dependencias de producción
│   ├── scripts/                  # init-db.mjs + seed/catalogo.json
│   ├── drizzle/                  # Migraciones SQL
│   ├── package.json
│   └── yarn.lock
├── bin/
│   ├── node-x64.exe
│   ├── node-x86.exe
│   ├── better_sqlite3-x64.node
│   └── better_sqlite3-x86.node
├── runtime/                      # node.exe copiado por install.bat
├── data/                         # sistema.db (se crea en el destino)
├── backups/                      # Respaldos generados por backup.js
├── logs/                         # instalacion.log, inicializacion.log, servidor.log
├── perfil-chrome/                # Perfil aislado de Chrome (se crea al ejecutar)
├── install.bat
├── init.vbs                      # Lanzador invisible + abre Chrome modo app
├── run.bat                       # Inicia Node con build/index.js
├── stop.bat
├── backup.bat
├── backup.js
└── LEEME.TXT
```

---

## 5. Modelo de datos

El esquema vive en `app/src/lib/server/db/schemas.ts` y se versiona con migraciones SQL en `app/drizzle/`. El diagrama relacional completo está en [`database.dbml`](./database.dbml) y [`diagrama_relacional.pdf`](./diagrama_relacional.pdf).

Dominios principales:

- **Seguridad:** `usuarios`, `preguntas_recuperacion`, `question_answer` (respuestas hasheadas con bcrypt).
- **Catálogo geográfico:** `estado` → `municipio` → `parroquia` (relación jerárquica con `ON DELETE RESTRICT`).
- **Catálogos culturales:** `disciplina`, `agrupaciones`.
- **Núcleo:** `cultor` (único por tipo y número de cédula; estado `activo | inactivo | fallecido`).
- **Relaciones N:M:** `cultor_disciplina`, `agrupacion_disciplina`, `cultor_agrupacion` (con rol `lider | miembro`).
- **Auditoría:** `bitacora` (append-only, con índices por fecha, usuario, módulo/acción y entidad).

Las migraciones se aplican de forma idempotente: `init-db.mjs` registra cada archivo en la tabla `__migrations` y salta las ya aplicadas.

---

## 6. Interfaces y rutas del sistema

### 6.1 Rutas de interfaz (páginas y formularios)

| Método | Ruta | Acceso | Descripción |
| --- | --- | --- | --- |
| GET | `/` | Público | Redirección a `/app`. |
| GET/POST | `/auth/login` | Público | Inicio de sesión (Form Action `default`). |
| GET/POST | `/auth/config` | Autenticado | Cambio obligatorio de contraseña y configuración de preguntas de seguridad. |
| GET/POST | `/auth/recovery` | Público | Recuperación por preguntas: `identify`, `verify`, `reset`. |
| POST | `/auth/logout` | Autenticado | Cierre de sesión y borrado de cookie. |
| GET | `/app` | Autenticado | Dashboard con indicadores. |
| GET/POST | `/app/cultores` | Autenticado | Listado y acciones `crear`, `actualizar`, `eliminar`. |
| GET | `/app/cultores/[id]` | Autenticado | Detalle del cultor. |
| GET | `/app/agrupaciones` | Autenticado | Listado y gestión de agrupaciones e integrantes. |
| GET/POST | `/app/reportes` | Autenticado | Vista previa de reportes. |
| GET/POST | `/app/users` | Administrador | Gestión de usuarios. |
| GET/POST | `/app/bitacora` | Administrador | Consulta de la bitácora de auditoría. |
| GET | `/app/configuraciones` | Administrador | Configuración del sistema. |

### 6.2 Endpoints de datos (JSON y descargas)

| Método | Ruta | Acceso | Descripción |
| --- | --- | --- | --- |
| GET | `/app/cultores/datatable` | Autenticado | Paginación, búsqueda y orden server-side (contrato DataTables). |
| GET | `/app/agrupaciones/datatable` | Autenticado | Idem para agrupaciones. |
| GET | `/app/agrupaciones/cultores` | Autenticado | Cultores de una agrupación. |
| GET | `/app/users/datatable` | Administrador | Idem para usuarios. |
| GET | `/app/bitacora/datatable` | Administrador | Idem para bitácora. |
| GET | `/app/reportes/exportar/pdf` | Autenticado | Descarga de reporte PDF (`application/pdf`). |
| GET | `/app/reportes/exportar/excel` | Autenticado | Descarga de reporte Excel (`.xlsx`). |

El contrato de los endpoints `datatable` acepta `draw`, `start`, `length`, `search[value]` y `order[0][column|dir]`, limita `length` a 100 filas y responde con `Cache-Control: no-store`.

---

## 7. Seguridad

### 7.1 Autenticación

- **Credenciales:** usuario + contraseña validados con Zod; contraseñas almacenadas con **bcrypt** (12 rondas de sal).
- **Sesión:** JWT firmado con **HS256** mediante `jose`, con expiración de **1 día**. Se envía en la cookie `session` con `httpOnly`, `sameSite: strict`, `path: /` y `secure` en producción.
- **Revalidación por request:** `hooks.server.ts` verifica el token, comprueba que pertenezca al propósito de sesión, valida que el usuario exista y esté activo (`estado = true`) y expone `locals.user`. Si algo falla, borra la cookie.
- **Cambio obligatorio:** si `mustChangePassword` está activo, el usuario es redirigido a `/auth/config` antes de entrar a `/app`.
- **Recuperación:** token de propósito `password-recovery` con expiración de **10 minutos**; las respuestas de seguridad se comparan contra su hash bcrypt.

### 7.2 Autorización

- **Roles:** `administrador` (acceso total) y `operador` (registro y consulta).
- **Guardas:** `requireAuth` redirige a `/auth/login`; `requireRole` devuelve `403` si el rol no está permitido.
- **Layouts:** `app/+layout.server.ts` exige sesión para todo `/app`; `app/(admin)/+layout.server.ts` exige rol `administrador` para `users`, `bitacora` y `configuraciones`.

### 7.3 Auditoría

La tabla `bitacora` registra eventos de forma **append-only** (login, login fallido, logout, cambios de contraseña, recuperación, CRUD de cultores/agrupaciones/usuarios). El registro es *best-effort*: un fallo al insertar no interrumpe la operación principal, solo se reporta en consola.

### 7.4 Estado actual y brechas conocidas

Documentar lo que existe también implica documentar lo que falta. Estado verificado del código:

- **Bloqueo por intentos fallidos:** el esquema define `intentos_fallidos` y `bloqueado_hasta`, pero el flujo de login **no los actualiza ni los evalúa**; el bloqueo de cuentas aún no está implementado.
- **Integridad referencial:** las FK están declaradas, pero el runtime no activa `PRAGMA foreign_keys = ON` (solo `init-db.mjs` y los scripts de verificación lo hacen).
- **Secreto JWT:** `JWT_SECRET` se consume con `$env/static/private`, por lo que se **incrusta en el build**, no se lee en runtime. Debe definirse con un valor fuerte en `app/.env` **antes** de ejecutar `bundle.sh`. Si se deja el valor de desarrollo, todas las instalaciones comparten el mismo secreto.
- **`ADMIN_PASSWORD`:** `init-db.mjs` usa una contraseña aleatoria si la variable no está definida; si está definida, se usa esa. En producción conviene no fijarla para que cada instalación genere su propia clave.
- **Node 16:** rama en fin de vida (EOL). Se mantiene por compatibilidad binaria con Windows 8.1; es una restricción consciente del despliegue, no una elección de rendimiento.

---

## 8. Ciclo de vida de ejecución en producción

1. **`install.bat`** — detecta arquitectura (x86/x64), verifica que existan `node.exe` y `better_sqlite3.node`, crea `runtime/`, `data/`, `backups/`, copia el runtime y el módulo nativo, prueba que Node cargue `better-sqlite3` y ejecuta `init-db.mjs` (idempotente). Si genera una clave de administrador temporal, la muestra y la deja en `logs/inicializacion.log`.
2. **`init.vbs`** — lanza `run.bat` de forma invisible con `NODE_ENV=production`, `HOST=127.0.0.1`, `PORT=3000`, `ORIGIN=http://127.0.0.1:3000` y `DATABASE_PATH=<base>\data\sistema.db`. Espera a que el servidor responda y abre Chrome en modo app con `perfil-chrome/`. La instancia maestra, al cerrarse, ejecuta `stop.bat`.
3. **`run.bat`** — `runtime\node.exe app\build\index.js` con salida a `logs/servidor.log`.
4. **`stop.bat`** — detiene el proceso `node.exe` que corresponda al runtime del bundle (vía PowerShell, filtrando por ruta).
5. **`backup.bat` / `backup.js`** — copia la base de datos a `backups/`.

El servidor escucha únicamente en `127.0.0.1`, por lo que no requiere reglas de firewall ni permisos de administrador.

---

## 9. Build y empaquetado (`scripts/bundle.sh`)

El bundle se arma en Linux y se copia tal cual a la máquina destino. Pasos:

1. Verifica que existan los binarios (`node-x86/x64.exe`, `better_sqlite3-x86/x64.node`), `package.json` y `yarn.lock`.
2. Instala dependencias de desarrollo y ejecuta `yarn build` (salvo `--skip-build`).
3. Instala dependencias de producción con `--production --ignore-scripts --modules-folder` directamente en `dist/`, evitando que `better-sqlite3` descargue el prebuild de Linux.
4. Copia `build/`, `package.json`, `yarn.lock`, `scripts/` (incluye `init-db.mjs` y `catalogo.json`) y `drizzle/`.
5. Copia los binarios de Windows y los scripts de `deploy/`, normalizando finales de línea a CRLF.
6. Verifica que el bundle contenga todos los archivos esperados y reporta tamaño y cantidad de archivos.

La base de datos **no** se crea durante el empaquetado: se crea en el destino con `install.bat`, de modo que cada instalación tenga su propia clave de administrador.

---

## 10. Pruebas y verificación

- **Pruebas de instalación y seed:** `tests/install-archives.test.mjs`, `tests/install-db.test.mjs`, `tests/seed-catalogo.test.mjs`.
- **Scripts de verificación funcional** (desde `app/`): `yarn verify:reportes`, `yarn verify:bitacora`, `yarn verify:paginacion`.
- **Verificación de tipos:** `yarn check` (`svelte-check`).

---

## 11. Decisiones de arquitectura y limitaciones

- **Monolito full-stack por capas:** un solo proyecto y un solo proceso simplifican el despliegue y encajan con un entorno monousuario.
- **SQLite embebido:** elimina la operación de un motor cliente-servidor; a cambio, el acceso es local y no admite concurrencia multiusuario distribuida.
- **Bundle portable:** maximiza la autonomía en oficinas con Windows 8.1 y hardware limitado; a cambio, el build se produce fuera del destino y el runtime Node queda fijado en una rama EOL.
- **Sin servidor web externo:** el propio Node sirve la aplicación en `127.0.0.1`; no hay proxy, TLS ni exposición a red.
- **Seguridad de sesión basada en JWT + cookie:** correcta para el modelo local, con las brechas listadas en la sección 7.4 como trabajo pendiente.
