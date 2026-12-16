import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import Database from "better-sqlite3";
import bcrypt from "bcryptjs";

const root = process.cwd();
const entry = path.join(root, "scripts", "auth-onboarding-checks.ts");
const outDir = path.join(tmpdir(), "opencode");
const outfile = path.join(outDir, `auth-onboarding-checks-${process.pid}.mjs`);
const dbPath = path.join(outDir, `auth-onboarding-${process.pid}-${Date.now()}.db`);
const migrationsDir = path.join(root, "drizzle");
const JWT_SECRET = "test-secret-for-auth-onboarding-checks-0123456789";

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

  const insertarPregunta = sqlite.prepare(
    "INSERT INTO preguntas_recuperacion (id, pregunta, placeholder) VALUES (?, ?, ?)",
  );
  insertarPregunta.run(1, "¿Cuál es tu ciudad natal?", "Ciudad");
  insertarPregunta.run(2, "¿Cuál es el nombre de tu primera mascota?", "Mascota");
  insertarPregunta.run(3, "¿Cuál es tu comida favorita?", "Comida");

  const passwordHash = bcrypt.hashSync("Temporal123", 4);
  sqlite
    .prepare(
      `INSERT INTO usuarios (
        id, username, password_hash, rol, intentos_fallidos, bloqueado_hasta,
        must_change_password, estado
      ) VALUES (?, ?, ?, 'administrador', 0, NULL, 1, 1)`,
    )
    .run(1, "admin", passwordHash);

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
    external: ["better-sqlite3", "bcryptjs"],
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
          pluginBuild.onResolve({ filter: /^\$env\/static\/private$/ }, () => ({
            path: "env-static",
            namespace: "env",
          }));
          pluginBuild.onLoad({ filter: /.*/, namespace: "env" }, (args) => {
            if (args.path === "env-private") {
              return {
                contents: "export const env = process.env;",
                loader: "js",
              };
            }
            return {
              contents: `export const JWT_SECRET = ${JSON.stringify(JWT_SECRET)};`,
              loader: "js",
            };
          });
          pluginBuild.onResolve({ filter: /^@sveltejs\/kit$/ }, () => ({
            path: "sveltekit",
            namespace: "stub",
          }));
          pluginBuild.onLoad({ filter: /.*/, namespace: "stub" }, () => ({
            contents: `export function fail(status, data) {
  return { status, data };
}
export function redirect(status, location) {
  return { type: "redirect", status, location };
}
export function json(body, init = {}) {
  return { status: init.status ?? 200, body, init };
}
export function error(status, message) {
  return { type: "error", status, message };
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

  const mod = await import(pathToFileURL(outfile).href);
  await mod.run();

  for (const sufijo of ["", "-shm", "-wal"]) {
    fs.rmSync(`${dbPath}${sufijo}`, { force: true });
  }

  console.log(
    "OK: onboarding de autenticación verificado (flag, guardia de /app, prueba de contraseña y preguntas).",
  );
}

main().catch((error) => {
  console.error("FALLÓ la verificación del onboarding de autenticación:");
  console.error(error instanceof Error ? error.stack ?? error.message : error);
  process.exitCode = 1;
});
