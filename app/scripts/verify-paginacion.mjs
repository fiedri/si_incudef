import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import Database from "better-sqlite3";

const root = process.cwd();
const entry = path.join(root, "scripts", "verify-paginacion-checks.ts");
const outDir = path.join(tmpdir(), "opencode");
const outfile = path.join(outDir, `verify-paginacion-checks-${process.pid}.mjs`);
const dbPath = path.join(outDir, `paginacion-${process.pid}-${Date.now()}.db`);
const migrationsDir = path.join(root, "drizzle");

const EXPECTED_INDEXES = [
  "agrupacion_disciplina_disciplina_agrupacion_idx",
  "bitacora_resultado_fecha_idx",
  "cultor_agrupacion_agrupacion_idx",
  "cultor_agrupacion_cultor_idx",
  "cultor_apellidos_nombres_idx",
  "cultor_cedula_idx",
  "cultor_created_at_idx",
  "cultor_disciplina_disciplina_cultor_idx",
  "cultor_estado_cultor_idx",
  "cultor_parroquia_id_idx",
  "usuarios_rol_estado_idx",
];

function aplicarMigraciones(sqlite) {
  const files = fs
    .readdirSync(migrationsDir)
    .filter((name) => name.endsWith(".sql"))
    .sort();

  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), "utf-8");
    const statements = sql
      .split("--> statement-breakpoint")
      .map((statement) => statement.trim())
      .filter(Boolean);
    for (const statement of statements) sqlite.exec(statement);
  }
}

function prepararBase() {
  fs.mkdirSync(outDir, { recursive: true });

  const sqlite = new Database(dbPath);
  sqlite.pragma("foreign_keys = ON");
  aplicarMigraciones(sqlite);

  const indices = sqlite
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='index' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '__drizzle%' ORDER BY name",
    )
    .all()
    .map((row) => row.name);

  for (const name of EXPECTED_INDEXES) {
    if (!indices.includes(name)) {
      throw new Error(`Falta el índice esperado: ${name}`);
    }
  }

  // Catálogo mínimo.
  sqlite.prepare("INSERT INTO usuarios (id, username, password_hash, rol, intentos_fallidos, bloqueado_hasta, must_change_password, estado) VALUES (1, 'admin', 'hash', 'administrador', 0, NULL, 0, 1)").run();
  sqlite.prepare("INSERT INTO usuarios (id, username, password_hash, rol, intentos_fallidos, bloqueado_hasta, must_change_password, estado) VALUES (2, 'operador', 'hash', 'operador', 0, NULL, 0, 1)").run();
  sqlite.prepare("INSERT INTO estado (id, nombre) VALUES (1, 'Lara')").run();
  sqlite.prepare("INSERT INTO municipio (id, nombre, estado_id) VALUES (1, 'Iribarren', 1)").run();
  sqlite.prepare("INSERT INTO municipio (id, nombre, estado_id) VALUES (2, 'Palavecino', 1)").run();
  sqlite.prepare("INSERT INTO parroquia (id, nombre, municipio_id) VALUES (1, 'Catedral', 1)").run();
  sqlite.prepare("INSERT INTO parroquia (id, nombre, municipio_id) VALUES (2, 'Concepción', 1)").run();
  sqlite.prepare("INSERT INTO parroquia (id, nombre, municipio_id) VALUES (3, 'Cabudare', 2)").run();
  sqlite.prepare("INSERT INTO disciplina (id, nombre) VALUES (1, 'Música')").run();
  sqlite.prepare("INSERT INTO disciplina (id, nombre) VALUES (2, 'Danza')").run();
  sqlite.prepare("INSERT INTO disciplina (id, nombre) VALUES (3, 'Teatro')").run();

  const nowSec = Math.floor(Date.now() / 1000);
  const insertCultor = sqlite.prepare(`
    INSERT INTO cultor (
      id, tipo_cedula, cedula, nombres, apellidos, sexo, fecha_nacimiento,
      lugar_nacimiento, direccion, parroquia_id, telefono, email, carnet_patria,
      trayectoria, created_at, updated_at, created_by, estado_cultor, observaciones
    ) VALUES (
      @id, 'V', @cedula, @nombres, @apellidos, @sexo, @fechaNacimiento,
      'Barquisimeto', @direccion, @parroquiaId, @telefono, @email, NULL,
      'Trayectoria', @createdAt, @createdAt, 1, @estadoCultor, NULL
    )
  `);
  const insertCultorDisciplina = sqlite.prepare(
    "INSERT INTO cultor_disciplina (id_cultor, id_disciplina) VALUES (?, ?)",
  );
  const insertAgrupacion = sqlite.prepare(
    "INSERT INTO agrupaciones (id, nombre, descripcion) VALUES (?, ?, ?)",
  );
  const insertAgrupacionMiembro = sqlite.prepare(
    "INSERT INTO cultor_agrupacion (id_cultor, id_agrupacion, rol) VALUES (?, ?, ?)",
  );
  const insertAgrupacionDisciplina = sqlite.prepare(
    "INSERT INTO agrupacion_disciplina (id_agrupacion, id_disciplina) VALUES (?, ?)",
  );
  const insertBitacora = sqlite.prepare(`
    INSERT INTO bitacora (id, fecha_hora, usuario_id, modulo, accion, descripcion, entidad, entidad_id, resultado, metadata)
    VALUES (@id, @fechaHora, 1, @modulo, @accion, @descripcion, 'cultor', @entidadId, @resultado, NULL)
  `);

  const seed = sqlite.transaction(() => {
    for (let i = 1; i <= 5000; i++) {
      const estadoCultor = i % 10 === 0 ? "inactivo" : i % 100 === 0 ? "fallecido" : "activo";
      // Asegurar distribución real: 500 inactivos por %10, 50 fallecidos por %100; fallecido gana cuando aplica.
      const estadoReal = i % 100 === 0 ? "fallecido" : i % 10 === 0 ? "inactivo" : "activo";
      const parroquiaId = i % 3 === 0 ? 3 : i % 2 === 0 ? 2 : 1;
      // Semilla de fechas para el dashboard: ids 1..4 dentro de la ventana de 3
      // meses (1..4 días atrás, para que el orden sea determinista), id 5 fuera
      // de la ventana y el resto en una fecha fija antigua.
      const createdAt =
        i <= 4 ? nowSec - i * 86400 : i === 5 ? nowSec - 200 * 86400 : 1700000000;
      insertCultor.run({
        id: i,
        cedula: String(10000000 + i),
        nombres: `Nombre${String(i).padStart(4, "0")}`,
        apellidos: `Apellido${String(i).padStart(4, "0")}`,
        sexo: i % 2 === 0 ? "F" : "M",
        fechaNacimiento: `19${String(50 + (i % 50)).padStart(2, "0")}-01-01`,
        direccion: `Calle ${i}`,
        parroquiaId,
        telefono: `0414${String(1000000 + i).slice(-7)}`,
        email: `cultor${i}@example.com`,
        estadoCultor: estadoReal,
        createdAt,
      });

      const disciplinaId = (i % 3) + 1;
      insertCultorDisciplina.run(i, disciplinaId);
      if (i % 5 === 0) {
        insertCultorDisciplina.run(i, ((i + 1) % 3) + 1);
      }
    }

    for (let a = 1; a <= 500; a++) {
      insertAgrupacion.run(a, `Agrupación ${String(a).padStart(3, "0")}`, `Descripción ${a}`);
      insertAgrupacionDisciplina.run(a, (a % 3) + 1);
      // 2 miembros por agrupación (ids determinísticos dentro del rango sembrado).
      const m1 = a;
      const m2 = a + 500;
      insertAgrupacionMiembro.run(m1, a, "lider");
      insertAgrupacionMiembro.run(m2, a, "miembro");
    }

    for (let b = 1; b <= 10000; b++) {
      insertBitacora.run({
        id: b,
        fechaHora: 1700000000 + b,
        modulo: b % 2 === 0 ? "cultores" : "auth",
        accion: b % 2 === 0 ? "crear" : "login",
        descripcion: `Evento ${b}`,
        entidadId: b,
        resultado: b % 100 === 0 ? "fallo" : "exito",
      });
    }
  });

  seed();
  sqlite.close();
}

async function compilar() {
  const link = path.join(outDir, "node_modules");
  if (!fs.existsSync(link)) {
    fs.symlinkSync(path.join(root, "node_modules"), link, "dir");
  }

  await build({
    entryPoints: [entry],
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node16",
    outfile,
    external: ["better-sqlite3"],
    alias: {
      $lib: path.join(root, "src", "lib"),
    },
    logLevel: "silent",
    plugins: [
      {
        name: "stubs",
        setup(pluginBuild) {
          pluginBuild.onResolve({ filter: /^\$env\/dynamic\/private$/ }, () => ({
            path: "env-private",
            namespace: "env",
          }));
          pluginBuild.onLoad({ filter: /.*/, namespace: "env" }, () => ({
            contents: "export const env = process.env;",
            loader: "js",
          }));
          pluginBuild.onResolve({ filter: /^@sveltejs\/kit$/ }, () => ({
            path: "sveltekit",
            namespace: "stub",
          }));
          pluginBuild.onLoad({ filter: /.*/, namespace: "stub" }, () => ({
            contents: `export function json(body, init = {}) {
  const headers = new Map(Object.entries({ 'content-type': 'application/json', ...(init.headers ?? {}) }).map(([k,v]) => [String(k).toLowerCase(), String(v)]));
  return {
    status: init.status ?? 200,
    headers: { get(name) { return headers.get(String(name).toLowerCase()) ?? null; } },
    async json() { return body; },
    async text() { return JSON.stringify(body); },
  };
}`,
            loader: "js",
          }));
        },
      },
    ],
  });
}

async function main() {
  prepararBase();
  await compilar();

  process.env.DATABASE_PATH = dbPath;
  if (typeof globalThis.Response === "undefined") {
    const { Readable } = await import("node:stream");
    globalThis.Response = class Response {
      constructor(body, init = {}) {
        this.status = init.status ?? 200;
        const headers = new Map(
          Object.entries(init.headers ?? {}).map(([k, v]) => [String(k).toLowerCase(), String(v)]),
        );
        this.headers = { get(name) { return headers.get(String(name).toLowerCase()) ?? null; } };
        this._body = body;
      }
      async arrayBuffer() {
        if (this._body instanceof ArrayBuffer) return this._body;
        if (ArrayBuffer.isView(this._body)) {
          return this._body.buffer.slice(this._body.byteOffset, this._body.byteOffset + this._body.byteLength);
        }
        if (typeof this._body === "string") return new TextEncoder().encode(this._body).buffer;
        if (this._body == null) return new ArrayBuffer(0);
        // Node Buffer
        if (typeof Buffer !== "undefined" && Buffer.isBuffer(this._body)) {
          return this._body.buffer.slice(this._body.byteOffset, this._body.byteOffset + this._body.byteLength);
        }
        const text = String(this._body);
        return new TextEncoder().encode(text).buffer;
      }
      async text() {
        const ab = await this.arrayBuffer();
        return new TextDecoder().decode(ab);
      }
      async json() {
        return JSON.parse(await this.text());
      }
    };
  }
  const mod = await import(pathToFileURL(outfile).href);
  await mod.run();

  if (dbPath === path.join(root, "data", "sistema.db")) {
    throw new Error("La verificación no debe usar la base real");
  }

  console.log(`OK: paginación verificada con BD temporal ${dbPath}.`);
}

main().catch((error) => {
  console.error("FALLÓ la verificación de paginación:");
  console.error(error instanceof Error ? error.stack ?? error.message : error);
  process.exitCode = 1;
});
