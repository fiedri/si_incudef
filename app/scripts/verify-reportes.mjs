import { build } from "esbuild";
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Blob as NodeBlob } from "node:buffer";

const root = process.cwd();
const entry = path.join(root, "scripts", "reportes-checks.ts");
const outDir = path.join(tmpdir(), "opencode");
const outfile = path.join(outDir, `reportes-checks-${process.pid}.mjs`);

async function main() {
  // Node 16 no expone Blob global; write-excel-file/universal lo requiere para toBlob().
  if (typeof globalThis.Blob === "undefined") {
    globalThis.Blob = NodeBlob;
  }

  mkdirSync(outDir, { recursive: true });

  await build({
    entryPoints: [entry],
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node16",
    outfile,
    alias: {
      $lib: path.join(root, "src", "lib"),
    },
    logLevel: "silent",
  });

  const mod = await import(pathToFileURL(outfile).href);
  await mod.run();
  console.log("OK: helpers de reportes y generación de PDF/XLSX verificados.");
}

main().catch((error) => {
  console.error("FALLÓ la verificación de reportes:");
  console.error(error instanceof Error ? error.stack ?? error.message : error);
  process.exitCode = 1;
});
