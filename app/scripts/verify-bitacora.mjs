import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import Database from "better-sqlite3";

const root = process.cwd();
const entry = path.join(root, "scripts", "verify-bitacora-checks.ts");
const outDir = path.join(tmpdir(), "opencode");
const outfile = path.join(outDir, `verify-bitacora-checks-${process.pid}.mjs`);
const dbPath = path.join(outDir, `bitacora-${process.pid}-${Date.now()}.db`);
const migrationPath = path.join(root, "drizzle", "0003_bitacora.sql");

function prepararBase() {
  fs.mkdirSync(outDir, { recursive: true });

  const sqlite = new Database(dbPath);
  sqlite.pragma("foreign_keys = ON");

  // Tabla mínima de usuarios: la bitácora resuelve nombre y rol con LEFT JOIN.
  sqlite.exec(`
    CREATE TABLE usuarios (
      id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      username text NOT NULL UNIQUE,
      rol text NOT NULL
    );
  `);

  const insertar = sqlite.prepare(
    "INSERT INTO usuarios (id, username, rol) VALUES (?, ?, ?)",
  );
  insertar.run(1, "admin", "administrador");
  insertar.run(2, "operador01", "operador");

  const sql = fs.readFileSync(migrationPath, "utf-8");
  const statements = sql
    .split("--> statement-breakpoint")
    .map((statement) => statement.trim())
    .filter(Boolean);

  for (const statement of statements) sqlite.exec(statement);

  const tabla = sqlite
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='bitacora'")
    .get();
  if (!tabla) {
    throw new Error("La migración no creó la tabla bitacora");
  }

  const indices = sqlite
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='bitacora' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    )
    .all()
    .map((row) => row.name);

  const columnas = sqlite
    .prepare("PRAGMA table_info(bitacora)")
    .all()
    .map((row) => row.name);

  sqlite.close();

  return { indices, columnas };
}

async function compilar() {
  // Node 16 no resuelve módulos desde /tmp; el symlink permite encontrar la
  // dependencia nativa `better-sqlite3` sin tocar la app.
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
        name: "env-private",
        setup(pluginBuild) {
          pluginBuild.onResolve(
            { filter: /^\$env\/dynamic\/private$/ },
            () => ({ path: "env-private", namespace: "env" }),
          );
          pluginBuild.onLoad(
            { filter: /.*/, namespace: "env" },
            () => ({ contents: "export const env = process.env;", loader: "js" }),
          );
        },
      },
    ],
  });
}

async function main() {
  const { indices } = prepararBase();

  const esperados = [
    "bitacora_entidad_idx",
    "bitacora_fecha_hora_idx",
    "bitacora_modulo_accion_idx",
    "bitacora_usuario_id_idx",
  ];
  if (JSON.stringify(indices) !== JSON.stringify(esperados)) {
    throw new Error(
      `Índices inesperados: ${JSON.stringify(indices)} (esperados ${JSON.stringify(esperados)})`,
    );
  }

  await compilar();

  // Importante: la ruta de la BD debe fijarse ANTES de importar el bundle,
  // porque `$lib/server/db/index` abre la base al cargarse.
  process.env.DATABASE_PATH = dbPath;

  const mod = await import(pathToFileURL(outfile).href);
  await mod.run();

  if (dbPath === path.join(root, "data", "sistema.db")) {
    throw new Error("La verificación no debe usar la base real");
  }

  console.log(`OK: bitácora verificada con BD temporal ${dbPath}.`);
}

main().catch((error) => {
  console.error("FALLÓ la verificación de la bitácora:");
  console.error(error instanceof Error ? error.stack ?? error.message : error);
  process.exitCode = 1;
});
