'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const ROOT = __dirname;
const DB_PATH = path.resolve(
  process.env.DATABASE_PATH ||
    process.env.DB_PATH ||
    path.join(ROOT, 'data', 'sistema.db')
);
const DATA_DIR = path.dirname(DB_PATH);
const BASE_DIR = path.dirname(DATA_DIR);
const RESTORE_DIR = path.join(DATA_DIR, 'restauracion');
const MANIFEST_PATH = path.join(RESTORE_DIR, 'pendiente.json');
const BACKUP_DIR = path.join(BASE_DIR, 'backups');
const LOG_DIR = path.join(BASE_DIR, 'logs');
const LOG_PATH = path.join(LOG_DIR, 'restauracion.log');

const MAX_BYTES = 128 * 1024 * 1024;
const CABECERA_SQLITE = Buffer.from('SQLite format 3\u0000', 'utf8');
const TABLAS_REQUERIDAS = [
  'usuarios',
  'cultor',
  'agrupaciones',
  'bitacora',
  'preguntas_recuperacion',
  'question_answer',
  '__migrations',
];
const COLUMNAS_USUARIOS = ['password_hash', 'rol', 'estado', 'must_change_password'];

function primerExistente(candidatos) {
  const validos = candidatos.filter(Boolean);
  for (const candidato of validos) {
    if (fs.existsSync(candidato)) return candidato;
  }
  return validos[0] || null;
}

function cargarBetterSqlite() {
  const explicito = process.env.BETTER_SQLITE3_PATH;
  if (explicito && fs.existsSync(explicito)) return require(explicito);
  const candidato = primerExistente([
    path.join(BASE_DIR, 'app', 'node_modules', 'better-sqlite3'),
    path.join(ROOT, 'app', 'node_modules', 'better-sqlite3'),
  ]);
  if (candidato && fs.existsSync(candidato)) return require(candidato);
  return require('better-sqlite3');
}

const Database = cargarBetterSqlite();

const MIGRATIONS_DIR = primerExistente([
  process.env.MIGRATIONS_DIR,
  path.join(BASE_DIR, 'app', 'drizzle'),
  path.join(ROOT, 'app', 'drizzle'),
  path.join(process.cwd(), 'app', 'drizzle'),
  path.join(process.cwd(), 'drizzle'),
]);

const INIT_DB_SCRIPT = primerExistente([
  process.env.INIT_DB_SCRIPT,
  path.join(BASE_DIR, 'app', 'scripts', 'init-db.mjs'),
  path.join(ROOT, 'app', 'scripts', 'init-db.mjs'),
  path.join(process.cwd(), 'app', 'scripts', 'init-db.mjs'),
]);

function log(mensaje) {
  const linea = `[${new Date().toISOString()}] ${mensaje}`;
  console.log(linea);
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    fs.appendFileSync(LOG_PATH, linea + '\n');
  } catch (_) {
    // El log de archivo es best-effort.
  }
}

function marca(fecha) {
  const dos = (valor) => String(valor).padStart(2, '0');
  const tres = (valor) => String(valor).padStart(3, '0');
  return (
    `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}` +
    `_${dos(fecha.getHours())}-${dos(fecha.getMinutes())}-${dos(fecha.getSeconds())}` +
    `-${tres(fecha.getMilliseconds())}`
  );
}

function resolverSeguro(baseDir, relativo) {
  if (typeof relativo !== 'string' || relativo.length === 0) return null;
  if (path.isAbsolute(relativo)) return null;
  const resuelto = path.resolve(baseDir, relativo);
  const relacion = path.relative(baseDir, resuelto);
  if (relacion.startsWith('..') || path.isAbsolute(relacion)) return null;
  return resuelto;
}

function sha256(ruta) {
  return crypto.createHash('sha256').update(fs.readFileSync(ruta)).digest('hex');
}

function leerCabecera(ruta) {
  try {
    const fd = fs.openSync(ruta, 'r');
    try {
      const buffer = Buffer.alloc(CABECERA_SQLITE.length);
      const leidos = fs.readSync(fd, buffer, 0, buffer.length, 0);
      return leidos === buffer.length ? buffer : null;
    } finally {
      fs.closeSync(fd);
    }
  } catch (_) {
    return null;
  }
}

function migracionesLocales() {
  try {
    return fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((nombre) => nombre.endsWith('.sql'))
      .sort();
  } catch (_) {
    return [];
  }
}

function validarDb(ruta, opciones) {
  const errores = [];
  const advertencias = [];
  const esperarHash = opciones && opciones.esperarHash;
  const esperarBytes = opciones && opciones.esperarBytes;

  if (path.extname(ruta).toLowerCase() !== '.db') {
    errores.push('El archivo debe tener extensión .db.');
  }

  let bytes = 0;
  try {
    const estado = fs.statSync(ruta);
    if (!estado.isFile()) {
      return { ok: false, errores: ['El archivo no es un archivo regular.'], advertencias };
    }
    bytes = estado.size;
  } catch (_) {
    return { ok: false, errores: ['El archivo indicado no existe.'], advertencias };
  }

  if (bytes <= 0) errores.push('El archivo está vacío.');
  if (bytes > MAX_BYTES) errores.push('El archivo supera el límite de 128 MB.');
  if (esperarBytes !== undefined && Number(esperarBytes) !== bytes) {
    errores.push('El tamaño del candidato no coincide con el manifiesto.');
  }

  const cabecera = leerCabecera(ruta);
  if (!cabecera || !cabecera.equals(CABECERA_SQLITE)) {
    errores.push('El archivo no es una base de datos SQLite válida.');
  }

  if (errores.length > 0) return { ok: false, errores, advertencias };

  if (esperarHash) {
    const actual = sha256(ruta);
    if (actual !== esperarHash) {
      errores.push('El hash del candidato no coincide con el manifiesto.');
    }
  }

  let db = null;
  try {
    db = new Database(ruta, { readonly: true, fileMustExist: true });

    const integridad = db.pragma('integrity_check', { simple: true });
    if (integridad !== 'ok') {
      errores.push('La base de datos no pasó integrity_check: ' + integridad);
    }

    const tablas = new Set(
      db
        .prepare("SELECT name FROM sqlite_master WHERE type='table'")
        .all()
        .map((fila) => String(fila.name))
    );

    const faltantes = TABLAS_REQUERIDAS.filter((tabla) => !tablas.has(tabla));
    if (faltantes.length > 0) {
      errores.push('Faltan tablas requeridas: ' + faltantes.join(', ') + '.');
    }

    if (tablas.has('usuarios')) {
      const columnas = new Set(
        db.prepare('PRAGMA table_info(usuarios)').all().map((fila) => String(fila.name))
      );
      const columnasFaltantes = COLUMNAS_USUARIOS.filter((columna) => !columnas.has(columna));
      if (columnasFaltantes.length > 0) {
        errores.push('Faltan columnas en usuarios: ' + columnasFaltantes.join(', ') + '.');
      } else {
        const fila = db
          .prepare("SELECT COUNT(*) AS total FROM usuarios WHERE rol = 'administrador' AND estado = 1")
          .get();
        if (Number(fila.total) < 1) {
          errores.push('La base no tiene un administrador activo.');
        }
      }
    }

    if (tablas.has('__migrations')) {
      const locales = new Set(migracionesLocales());
      const aplicadas = db
        .prepare('SELECT nombre FROM __migrations')
        .all()
        .map((fila) => String(fila.nombre));
      const desconocidas = aplicadas.filter((nombre) => !locales.has(nombre));
      if (desconocidas.length > 0) {
        errores.push(
          'La base tiene migraciones desconocidas para esta versión: ' + desconocidas.join(', ') + '.'
        );
      }
    }

    const violaciones = db.pragma('foreign_key_check');
    if (Array.isArray(violaciones) && violaciones.length > 0) {
      advertencias.push(
        'La revisión de llaves foráneas reportó ' + violaciones.length + ' posible(s) inconsistencia(s).'
      );
    }

    return { ok: errores.length === 0, errores, advertencias };
  } catch (error) {
    errores.push('No se pudo validar la base de datos: ' + (error && error.message ? error.message : 'error desconocido'));
    return { ok: false, errores, advertencias };
  } finally {
    if (db) {
      try { db.close(); } catch (_) {}
    }
  }
}

function verificarIntegridad(ruta) {
  const db = new Database(ruta, { readonly: true, fileMustExist: true });
  try {
    const integridad = db.pragma('integrity_check', { simple: true });
    if (integridad !== 'ok') {
      throw new Error('integrity_check falló: ' + integridad);
    }
  } finally {
    db.close();
  }
}

function comprobarServidorDetenido() {
  let db = null;
  try {
    db = new Database(DB_PATH, { fileMustExist: true });
  } catch (error) {
    return { ok: false, mensaje: 'No se pudo abrir la base viva: ' + error.message };
  }
  try {
    db.exec('BEGIN EXCLUSIVE');
    db.exec('ROLLBACK');
    return { ok: true };
  } catch (error) {
    const codigo = error && error.code ? error.code : '';
    return {
      ok: false,
      mensaje:
        'La base de datos está en uso (' +
        (codigo || error.message) +
        '). Detenga el servidor con stop.bat y vuelva a intentar.',
    };
  } finally {
    try { db.close(); } catch (_) {}
  }
}

async function crearRespaldoConsistente(origen, destino) {
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  const db = new Database(origen, { fileMustExist: true });
  try {
    await db.backup(destino);
  } finally {
    db.close();
  }
}

function moverBaseActual(actual) {
  for (const sufijo of ['', '-wal', '-shm']) {
    const origen = DB_PATH + sufijo;
    if (!fs.existsSync(origen)) continue;
    try {
      fs.renameSync(origen, actual + sufijo);
    } catch (error) {
      if (['EBUSY', 'EPERM', 'EACCES'].includes(error.code)) {
        const bloqueado = new Error(
          'La base de datos está en uso. Detenga el servidor (stop.bat) y vuelva a intentar.'
        );
        bloqueado.code = error.code;
        throw bloqueado;
      }
      throw error;
    }
  }
}

function instalarCandidato(work) {
  for (const sufijo of ['-wal', '-shm']) {
    const residuo = DB_PATH + sufijo;
    if (fs.existsSync(residuo)) fs.rmSync(residuo, { force: true });
  }
  try {
    fs.renameSync(work, DB_PATH);
  } catch (error) {
    if (error.code === 'EXDEV') {
      fs.copyFileSync(work, DB_PATH);
      fs.unlinkSync(work);
      return;
    }
    throw error;
  }
}

function ejecutarInitDb() {
  if (!INIT_DB_SCRIPT) {
    return { code: 1, output: 'No se encontró init-db.mjs' };
  }
  const cwd = path.dirname(path.dirname(INIT_DB_SCRIPT));
  const resultado = spawnSync(process.execPath, [INIT_DB_SCRIPT], {
    cwd,
    env: { ...process.env, DATABASE_PATH: DB_PATH },
    encoding: 'utf8',
  });
  return {
    code: resultado.status === null ? 1 : resultado.status,
    output: `${resultado.stdout || ''}${resultado.stderr || ''}`,
  };
}

function normalizarOnboarding() {
  const db = new Database(DB_PATH, { fileMustExist: true });
  try {
    const ids = db
      .prepare(
        `SELECT id FROM usuarios
         WHERE estado = 1
           AND must_change_password = 0
           AND id NOT IN (SELECT DISTINCT id_usuario FROM question_answer)`
      )
      .all()
      .map((fila) => fila.id);

    if (ids.length > 0) {
      const actualizar = db.prepare('UPDATE usuarios SET must_change_password = 1 WHERE id = ?');
      const transaccion = db.transaction((lista) => {
        for (const id of lista) actualizar.run(id);
      });
      transaccion(ids);
    }

    return ids.length;
  } finally {
    db.close();
  }
}

function registrarBitacora(manifiesto, normalizados) {
  const db = new Database(DB_PATH, { fileMustExist: true });
  try {
    db.prepare(
      `INSERT INTO bitacora
        (fecha_hora, usuario_id, modulo, accion, descripcion, entidad, entidad_id, resultado, metadata)
       VALUES (strftime('%s','now'), NULL, 'configuracion', 'restauracion', ?, NULL, NULL, 'exito', ?)`
    ).run(
      `Restauración desde ${manifiesto.nombreOriginal || 'respaldo'}`,
      JSON.stringify({
        hash: manifiesto.hash || null,
        bytes: manifiesto.bytes || null,
        respaldoPrevio: manifiesto.respaldoPrevio || null,
        usuario: manifiesto.usuario || null,
        normalizados,
      })
    );
  } finally {
    db.close();
  }
}

function incrementarEpoca() {
  const epochPath = path.join(DATA_DIR, '.session-epoch');
  let actual = 0;
  try {
    const numero = Number.parseInt(fs.readFileSync(epochPath, 'utf8').trim(), 10);
    if (Number.isFinite(numero) && numero >= 0) actual = numero;
  } catch (_) {
    actual = 0;
  }
  const siguiente = actual + 1;
  fs.writeFileSync(epochPath, String(siguiente));
  return siguiente;
}

function rollback(actual) {
  try {
    for (const sufijo of ['', '-wal', '-shm']) {
      const destino = DB_PATH + sufijo;
      if (fs.existsSync(destino)) fs.rmSync(destino, { force: true });
    }
    for (const sufijo of ['', '-wal', '-shm']) {
      const origen = actual + sufijo;
      if (fs.existsSync(origen)) fs.renameSync(origen, DB_PATH + sufijo);
    }
    verificarIntegridad(DB_PATH);
    log('rollback ok: se restauró la base anterior (' + path.basename(actual) + ').');
    return true;
  } catch (error) {
    log('ERROR CRÍTICO: el rollback falló: ' + error.message);
    return false;
  }
}

async function main() {
  fs.mkdirSync(RESTORE_DIR, { recursive: true });
  fs.mkdirSync(LOG_DIR, { recursive: true });
  log('inicio restauración');

  if (!fs.existsSync(DB_PATH)) {
    log('ERROR: no existe la base viva en ' + DB_PATH);
    return 1;
  }
  if (!fs.existsSync(MANIFEST_PATH)) {
    log('ERROR: no hay restauración pendiente (falta pendiente.json). Prepárela desde la aplicación.');
    return 1;
  }

  let manifiesto;
  try {
    manifiesto = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  } catch (error) {
    log('ERROR: pendiente.json no se pudo leer: ' + error.message);
    return 1;
  }

  const candidato = resolverSeguro(BASE_DIR, manifiesto.candidato);
  if (!candidato) {
    log('ERROR: la ruta del candidato en el manifiesto no es válida.');
    return 1;
  }
  const respaldoPrevio = resolverSeguro(BASE_DIR, manifiesto.respaldoPrevio);

  const validacion = validarDb(candidato, {
    esperarHash: manifiesto.hash,
    esperarBytes: manifiesto.bytes,
  });
  if (!validacion.ok) {
    log('ERROR: candidato inválido: ' + validacion.errores.join(' | '));
    return 1;
  }
  if (validacion.advertencias.length > 0) {
    log('advertencias: ' + validacion.advertencias.join(' | '));
  }

  const bloqueo = comprobarServidorDetenido();
  if (!bloqueo.ok) {
    log('ERROR: ' + bloqueo.mensaje);
    return 1;
  }

  const sello = marca(new Date());
  const previa = path.join(BACKUP_DIR, `restauracion-previa-${sello}.db`);
  try {
    await crearRespaldoConsistente(DB_PATH, previa);
    verificarIntegridad(previa);
    log('respaldo previo verificado: ' + path.basename(previa));
  } catch (error) {
    log('ERROR: no se pudo respaldar la base actual; no se modifica nada: ' + error.message);
    return 1;
  }

  const work = path.join(RESTORE_DIR, `nueva-${sello}.db`);
  try {
    fs.copyFileSync(candidato, work);
  } catch (error) {
    log('ERROR: no se pudo preparar el candidato para instalar: ' + error.message);
    return 1;
  }

  const actual = path.join(RESTORE_DIR, `actual-${sello}.db`);
  try {
    moverBaseActual(actual);
    instalarCandidato(work);
  } catch (error) {
    log('ERROR al intercambiar la base: ' + error.message);
    rollback(actual);
    log('restauración falló; se conservan el candidato y pendiente.json para diagnóstico.');
    return 1;
  }

  const init = ejecutarInitDb();
  if (init.code !== 0) {
    log('ERROR: init-db falló (código ' + init.code + '): ' + init.output);
    rollback(actual);
    log('restauración falló; se conservan el candidato y pendiente.json para reintento.');
    return 1;
  }

  const post = validarDb(DB_PATH, {});
  if (!post.ok) {
    log('ERROR: post-validación falló: ' + post.errores.join(' | '));
    rollback(actual);
    log('restauración falló; se conservan el candidato y pendiente.json para reintento.');
    return 1;
  }

  let normalizados = 0;
  try {
    normalizados = normalizarOnboarding();
  } catch (error) {
    log('ADVERTENCIA: no se pudo normalizar el onboarding: ' + error.message);
  }

  try {
    registrarBitacora(manifiesto, normalizados);
  } catch (error) {
    log('ADVERTENCIA: no se pudo registrar la bitácora: ' + error.message);
  }

  let epoch = null;
  try {
    epoch = incrementarEpoca();
  } catch (error) {
    log('ADVERTENCIA: no se pudo incrementar la época de sesión: ' + error.message);
  }

  try {
    fs.unlinkSync(MANIFEST_PATH);
  } catch (error) {
    log('ADVERTENCIA: no se pudo retirar pendiente.json: ' + error.message);
  }
  try {
    if (fs.existsSync(candidato)) fs.unlinkSync(candidato);
  } catch (_) {
    // Limpieza best-effort del candidato ya aplicado.
  }

  log(
    'restauración ok: nombreOriginal=' +
      (manifiesto.nombreOriginal || '') +
      ' hash=' +
      (manifiesto.hash || '') +
      ' bytes=' +
      (manifiesto.bytes || '') +
      ' respaldoPrevio=' +
      (respaldoPrevio ? path.basename(respaldoPrevio) : '') +
      ' normalizados=' +
      normalizados +
      ' epoch=' +
      epoch
  );
  return 0;
}

main()
  .then((codigo) => process.exit(codigo))
  .catch((error) => {
    log('ERROR: ' + (error && error.message ? error.message : error));
    process.exit(1);
  });
