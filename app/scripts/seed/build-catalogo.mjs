#!/usr/bin/env node
/**
 * Genera el bloque `estados` de scripts/seed/catalogo.json a partir del
 * dataset administrativo de Venezuela (ADM1/ADM2/ADM3, 1135 parroquias).
 *
 * Fuente por defecto:
 *   scripts/seed/ven_admin_boundaries.geojson/ven_admin3.geojson
 *
 * El mismo dataset está en ven_admin_boundaries.xlsx. Se usa el GeoJSON porque
 * cada feature ya trae la jerarquía estado/municipio/parroquia y no requiere
 * dependencias externas para leerlo.
 *
 * Uso:
 *   node scripts/seed/build-catalogo.mjs
 *   node scripts/seed/build-catalogo.mjs --check
 *   node scripts/seed/build-catalogo.mjs --input <archivo.geojson> --out <catalogo.json>
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DEFAULT_INPUT = path.join(
  ROOT,
  'scripts',
  'seed',
  'ven_admin_boundaries.geojson',
  'ven_admin3.geojson'
);
const DEFAULT_OUT = path.join(ROOT, 'scripts', 'seed', 'catalogo.json');

const USAGE = `Uso: node scripts/seed/build-catalogo.mjs [opciones]

  --input <ruta>   GeoJSON ADM3 a leer (por defecto ${path.relative(ROOT, DEFAULT_INPUT)})
  --out <ruta>     catalogo.json a escribir (por defecto ${path.relative(ROOT, DEFAULT_OUT)})
  --check          No escribe; falla si catalogo.json no coincide con la fuente
  -h, --help       Muestra esta ayuda`;

function parseArgs(argv) {
  const opts = { input: DEFAULT_INPUT, out: DEFAULT_OUT, check: false };
  for (let i = 2; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--check') {
      opts.check = true;
    } else if (arg === '--input' || arg === '--out') {
      const value = argv[i + 1];
      if (!value) throw new Error(`Falta el valor de ${arg}`);
      opts[arg.slice(2)] = path.resolve(value);
      i += 1;
    } else if (arg === '-h' || arg === '--help') {
      console.log(USAGE);
      process.exit(0);
    } else {
      throw new Error(`Opción desconocida: ${arg}\n\n${USAGE}`);
    }
  }
  return opts;
}

const collator = new Intl.Collator('es');
const sortNames = (values) => [...values].sort((a, b) => collator.compare(a, b));

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function buildEstados(features) {
  const tree = new Map();
  const invalidos = [];

  for (const feature of features) {
    const props = (feature && feature.properties) || {};
    const estado = text(props.adm1_name);
    const municipio = text(props.adm2_name);
    const parroquia = text(props.adm3_name);

    if (!estado || !municipio || !parroquia) {
      invalidos.push(props.adm3_pcode || props.adm2_pcode || '(sin pcode)');
      continue;
    }

    if (!tree.has(estado)) tree.set(estado, new Map());
    const municipios = tree.get(estado);
    if (!municipios.has(municipio)) municipios.set(municipio, new Set());
    municipios.get(municipio).add(parroquia);
  }

  if (invalidos.length > 0) {
    throw new Error(
      `${invalidos.length} feature(s) sin estado, municipio o parroquia: ` +
        invalidos.slice(0, 5).join(', ')
    );
  }

  return sortNames(tree.keys()).map((estado) => {
    const municipios = tree.get(estado);
    return {
      nombre: estado,
      municipios: sortNames(municipios.keys()).map((municipio) => ({
        nombre: municipio,
        parroquias: sortNames(municipios.get(municipio))
      }))
    };
  });
}

function serializeStringArray(values) {
  return `[${values.map((value) => JSON.stringify(value)).join(', ')}]`;
}

function serializePreguntas(preguntas) {
  if (preguntas.length === 0) return '[]';
  const items = preguntas.map(
    (p) =>
      `    { "pregunta": ${JSON.stringify(p.pregunta)}, "placeholder": ${JSON.stringify(p.placeholder)} }`
  );
  return `[\n${items.join(',\n')}\n  ]`;
}

function serializeEstados(estados) {
  if (estados.length === 0) return '[]';
  const items = estados.map((estado) => {
    const municipios = estado.municipios.map(
      (municipio) =>
        `        {\n          "nombre": ${JSON.stringify(municipio.nombre)},\n          "parroquias": ${serializeStringArray(municipio.parroquias)}\n        }`
    );
    return `    {\n      "nombre": ${JSON.stringify(estado.nombre)},\n      "municipios": [\n${municipios.join(',\n')}\n      ]\n    }`;
  });
  return `[\n${items.join(',\n')}\n  ]`;
}

function serializeCatalog(catalog) {
  const entries = Object.keys(catalog).map((key) => {
    if (key === 'estados') return `  "estados": ${serializeEstados(catalog.estados)}`;
    if (key === 'disciplinas') return `  "disciplinas": ${serializeStringArray(catalog[key])}`;
    if (key === 'preguntas') return `  "preguntas": ${serializePreguntas(catalog[key])}`;
    const json = JSON.stringify(catalog[key], null, 2);
    return `  ${JSON.stringify(key)}: ${json.replace(/\n/g, '\n  ')}`;
  });
  return `{\n${entries.join(',\n')}\n}\n`;
}

function main() {
  const opts = parseArgs(process.argv);

  const raw = fs.readFileSync(opts.input, 'utf8');
  const data = JSON.parse(raw);
  if (!data || !Array.isArray(data.features)) {
    throw new Error(`${opts.input} no es un GeoJSON válido: falta features[]`);
  }

  const estados = buildEstados(data.features);
  const summary = {
    estados: estados.length,
    municipios: estados.reduce((total, e) => total + e.municipios.length, 0),
    parroquias: estados.reduce(
      (total, e) =>
        total + e.municipios.reduce((n, m) => n + m.parroquias.length, 0),
      0
    )
  };
  const resumen = `${summary.estados} estados, ${summary.municipios} municipios, ${summary.parroquias} parroquias`;

  const actual = fs.existsSync(opts.out) ? JSON.parse(fs.readFileSync(opts.out, 'utf8')) : {};
  actual.estados = estados;
  const serialized = serializeCatalog(actual);

  const actualText = fs.existsSync(opts.out) ? fs.readFileSync(opts.out, 'utf8') : '';

  if (opts.check) {
    if (actualText !== serialized) {
      console.error(`[seed] desactualizado: ${path.relative(ROOT, opts.out)} (${resumen})`);
      process.exit(1);
    }
    console.log(`[seed] OK: ${path.relative(ROOT, opts.out)} al día (${resumen})`);
    return;
  }

  if (actualText === serialized) {
    console.log(`[seed] sin cambios: ${path.relative(ROOT, opts.out)} (${resumen})`);
    return;
  }

  fs.writeFileSync(opts.out, serialized);
  console.log(`[seed] escrito: ${path.relative(ROOT, opts.out)} (${resumen})`);
}

try {
  main();
} catch (error) {
  console.error(`[seed] ERROR: ${error.message}`);
  process.exitCode = 1;
}
