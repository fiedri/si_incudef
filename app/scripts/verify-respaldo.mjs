import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import Database from "better-sqlite3";

const root = process.cwd();
const entry = path.join(root, "scripts", "respaldo-checks.ts");
const outDir = path.join(tmpdir(), "opencode");
const outfile = path.join(outDir, `respaldo-checks-${process.pid}.mjs`);
const dbPath = path.join(outDir, `respaldo-${process.pid}-${Date.now()}.db`);
const migrationsDir = path.join(root, "drizzle");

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

  for (const sufijo of ["", "-shm", "-wal"]) {
    fs.rmSync(`${dbPath}${sufijo}`, { force: true });
  }

  const sqlite = new Database(dbPath);
  sqlite.pragma("foreign_keys = ON");
  aplicarMigraciones(sqlite);

  sqlite
    .prepare(
      "INSERT INTO usuarios (id, username, password_hash, rol, intentos_fallidos, bloqueado_hasta, must_change_password, estado) VALUES (1, 'admin', 'hash', 'administrador', 0, NULL, 0, 1)",
    )
    .run();
  sqlite.prepare("INSERT INTO estado (id, nombre) VALUES (1, 'Lara')").run();
  sqlite
    .prepare("INSERT INTO municipio (id, nombre, estado_id) VALUES (1, 'Iribarren', 1)")
    .run();
  sqlite
    .prepare("INSERT INTO parroquia (id, nombre, municipio_id) VALUES (1, 'Catedral', 1)")
    .run();

  const insertCultor = sqlite.prepare(`
    INSERT INTO cultor (
      id, tipo_cedula, cedula, nombres, apellidos, sexo, fecha_nacimiento,
      lugar_nacimiento, direccion, parroquia_id, telefono, email, carnet_patria,
      trayectoria, created_at, updated_at, created_by, estado_cultor, observaciones
    ) VALUES (
      @id, 'V', @cedula, @nombres, @apellidos, 'F', '1990-01-01',
      'Barquisimeto', @direccion, 1, @telefono, NULL, NULL,
      'Trayectoria', 1700000000, 1700000000, 1, 'activo', NULL
    )
  `);

  for (let i = 1; i <= 3; i++) {
    insertCultor.run({
      id: i,
      cedula: String(10000000 + i),
      nombres: `Nombre${i}`,
      apellidos: `Apellido${i}`,
      direccion: `Calle ${i}`,
      telefono: `0414000000${i}`,
    });
  }

  sqlite.prepare("INSERT INTO agrupaciones (id, nombre, descripcion) VALUES (1, 'Raíces', 'Danza')").run();
  sqlite.prepare("INSERT INTO cultor_agrupacion (id_cultor, id_agrupacion, rol) VALUES (1, 1, 'lider')").run();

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
  const headers = new Map(Object.entries({ "content-type": "application/json", ...(init.headers ?? {}) }).map(([k, v]) => [String(k).toLowerCase(), String(v)]));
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
    globalThis.Response = class Response {
      constructor(body, init = {}) {
        this.status = init.status ?? 200;
        const headers = new Map(
          Object.entries(init.headers ?? {}).map(([k, v]) => [
            String(k).toLowerCase(),
            String(v),
          ]),
        );
        this.headers = {
          get(name) {
            return headers.get(String(name).toLowerCase()) ?? null;
          },
        };
        this._body = body;
      }
      async arrayBuffer() {
        if (this._body instanceof ArrayBuffer) return this._body;
        if (ArrayBuffer.isView(this._body)) {
          return this._body.buffer.slice(
            this._body.byteOffset,
            this._body.byteOffset + this._body.byteLength,
          );
        }
        if (typeof this._body === "string") {
          return new TextEncoder().encode(this._body).buffer;
        }
        if (this._body == null) return new ArrayBuffer(0);
        return new TextEncoder().encode(String(this._body)).buffer;
      }
      async text() {
        return new TextDecoder().decode(await this.arrayBuffer());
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

  for (const sufijo of ["", "-shm", "-wal"]) {
    fs.rmSync(`${dbPath}${sufijo}`, { force: true });
  }

  console.log("OK: respaldo de la base de datos verificado (servicio, endpoint y bitácora).");
}

main().catch((error) => {
  console.error("FALLÓ la verificación del respaldo:");
  console.error(error instanceof Error ? error.stack ?? error.message : error);
  process.exitCode = 1;
});
