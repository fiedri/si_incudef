# Guía de instalación del sistema
El sistema fue concebido bajo una arquitectura **portable y autocontenida (*Zero-Config*)** para operar de forma local y sin dependencias externas. Aunque su desarrollo, compilación y empaquetado se realizan en entornos **Linux (Ubuntu)** mediante scripts de automatización en Bash, el producto final está optimizado para desplegarse de manera nativa en estaciones de trabajo con **Windows 8.1** y hardware limitado. Para garantizar esta portabilidad sin requerir instalaciones previas ni conexión a internet, el paquete de distribución integra de forma **embebida** tanto el entorno de ejecución (Node.js v16) como el motor de base de datos (SQLite), permitiendo que el sistema opere como una aplicación de escritorio lista para usar.
## 1. Entorno de desarrollo (Linux)

### Requisitos de hardware y software

| Componente | Mínimo | Recomendado |
| :--- | :--- | :--- |
| **Sistema operativo** | Distribución Linux (Ubuntu / Debian o similar) | Ubuntu 22.04 LTS o superior |
| **Memoria RAM** | 4 GB | 8 GB |
| **Almacenamiento** | 1 GB libre | 2 GB libres |

**Herramientas necesarias:**
- Node.js v16.20.2 (LTS)
- Yarn Classic 1.22.22
- Git
- Bash (para scripts de automatización y empaquetado)
- Navegador web moderno (Chromium, Chrome o Firefox)

### Pasos de instalación

```bash
# 1. Clonar el repositorio
git clone [https://github.com/fiedri/si-incudef.git](https://github.com/fiedri/si-incudef.git)
cd si-incudef/app

# 2. Instalar Yarn Classic
npm install -g yarn@1.22.22 --engine-strict=false

# 3. Instalar dependencias respetando el lockfile
yarn install --frozen-lockfile --ignore-engines

```

> [!NOTE]
> `--engine-strict=false` e `--ignore-engines` omiten las advertencias `node >=18` de subdependencias secundarias, permitiendo instalar el árbol de paquetes bajo **Node.js v16** (requerido para mantener compatibilidad binaria con Windows 8.1).

### Base de datos y catálogo geográfico

Ejecutar desde `app/`:

```bash
yarn db:init   # aplica migraciones y siembra catálogos + administrador

```

El catálogo de estados, municipios y parroquias reside en `app/scripts/seed/catalogo.json`. Para regenerarlo desde el dataset administrativo (GeoJSON ADM3):

```bash
node scripts/seed/build-catalogo.mjs          # escribe catalogo.json
node scripts/seed/build-catalogo.mjs --check  # falla si el JSON no está sincronizado

```

La fuente por defecto es `scripts/seed/ven_admin_boundaries.geojson/ven_admin3.geojson` (el archivo `.xlsx` contiene el mismo dataset).

### Ejecución del servidor local

Ejecutar desde `app/`:

```bash
yarn dev      # levanta el entorno de desarrollo local

```

### Generación del paquete de producción

Antes de empaquetar, asegúrate de contar en `bin/` con los ejecutables de Node.js v16 y los módulos nativos `better_sqlite3-x64.node` y `better_sqlite3-x86.node` (compilado según `docs/compilar-x86-windows.md`).

Para compilar la aplicación y generar el paquete portable compatible con Windows, ejecutar desde la raíz del repositorio:

```bash
# Obtiene los binarios de Node.js v16 para Windows (quedarán guardados en bin/)
bash scripts/get-node.sh

# Compila la aplicación y genera el paquete de producción
bash scripts/bundle.sh

```

*(El paquete final queda guardado en `dist/SistemaCultores/`).*

---

## 2. Entorno de producción (Windows)

### Requisitos de hardware y software

| Componente | Mínimo |
| :--- | :--- |
| **Sistema operativo** | Windows 8.1 (x86 / x64) o superior |
| **Procesador** | Arquitectura x86 / x64 |
| **Memoria RAM** | 2 GB |
| **Almacenamiento** | 500–700 MB libres |
| **Dependencias externas** | Ninguna (Node.js v16.20.2 y SQLite van embebidos) |
| **Navegador cliente** | Google Chrome 109 (última versión soportada en Windows 8.1) |

### Estructura del paquete portable

El directorio `dist/SistemaCultores/` generado para despliegue contiene los siguientes archivos y directorios:

```text
SistemaCultores/
├── app/              # Aplicación SvelteKit compilada, dependencias y migraciones Drizzle
├── backups/          # Directorio destinado a respaldos de la base de datos
├── bin/              # Runtimes de Node.js y módulos nativos better_sqlite3 (x86 / x64)
├── data/             # Directorio donde se crea la base de datos SQLite (sistema.db)
├── logs/             # Registros de instalación, inicialización y ejecución del servidor
├── backup.bat        # Script de respaldo manual de la base de datos
├── backup.js         # Lógica de respaldo ejecutada por backup.bat
├── init.vbs          # Lanzador principal (inicia el servidor y abre la interfaz)
├── install.bat       # Instalador de arquitectura y configurador inicial de la base de datos
├── LEEME.TXT         # Guía rápida de referencia local
├── run.bat           # Script auxiliar que levanta el servidor Node.js en segundo plano
└── stop.bat          # Detiene el servidor local en ejecución

```

*(Nota: Durante la primera ejecución de `install.bat` e `init.vbs`, se crearán automáticamente las carpetas `runtime/` y `perfil-chrome/` dentro de este directorio).*

### Pasos de instalación y despliegue

1. **Copia del paquete:** Transferir la carpeta `SistemaCultores` a una ruta local con permisos de lectura y escritura (por ejemplo, `C:\SistemaCultores\`) para permitir la creación y escritura de la base de datos SQLite sin bloqueos de control de cuentas de usuario (UAC).
2. **Instalación y configuración inicial (`install.bat`):** Ejecutar `install.bat` haciendo doble clic sobre el archivo. El script realizará automáticamente las siguientes acciones:
* Detecta la arquitectura del sistema operativo (`x64` o `x86`, contemplando entornos `ARCHITEW6432`).
* Copia el ejecutable correspondiente en `runtime\node.exe` y el binario nativo en `app\node_modules\better-sqlite3\build\Release\better_sqlite3.node`, verificando su correcta carga.
* Crea la base de datos local en `data\sistema.db`, ejecuta las migraciones y siembra el catálogo geográfico.
* Muestra en pantalla (y guarda en `logs\inicializacion.log`) la **clave temporal del administrador** generada para esa instalación. Debe anotarse antes de cerrar la ventana.


3. **Arranque del sistema (`init.vbs`):** Ejecutar `init.vbs` (se recomienda crear un acceso directo en el Escritorio). Este lanzador opera en modo silencioso y ejecuta el siguiente ciclo de vida:
* Levanta el servidor local de forma oculta (`run.bat`) escuchando exclusivamente en `http://127.0.0.1:3000` (no requiere permisos de administrador ni reglas de firewall).
* Abre **Google Chrome** en modo aplicación (`--app`) con un perfil aislado (`perfil-chrome\`) apuntando al sistema.
* Al cerrar la ventana principal de la aplicación, detiene automáticamente el servidor local ejecutando `stop.bat` para liberar la memoria del equipo.



### Mantenimiento y respaldos

* **Respaldo de información:** Ejecutar `backup.bat` periódicamente para generar una copia segura de `data\sistema.db` dentro de la carpeta `backups/`.
* **Diagnóstico de fallos:** En caso de errores durante la instalación o el arranque, consultar los archivos de registro almacenados en la carpeta `logs\` (`instalacion.log`, `inicializacion.log` y `servidor.log`).
