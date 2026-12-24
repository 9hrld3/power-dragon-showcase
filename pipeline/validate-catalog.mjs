// Usage: node pipeline/validate-catalog.mjs [catalog.json] [public-dir]
// Exits with code 1 when the catalog is not safe to publish.
import { readFileSync } from "node:fs";
import path from "node:path";
import { formatError, validateCatalog } from "./lib/catalog-validator.mjs";

const root = path.resolve(import.meta.dirname, "..");
const [
  catalogPath = path.join(root, "data", "catalog.json"),
  publicDir = path.join(root, "web", "public"),
] = process.argv.slice(2);
const schemaPath = path.join(root, "data", "catalog.schema.json");

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    console.error(`✖ No se pudo leer ${file}: ${error.message}`);
    process.exit(1);
  }
}

const catalog = readJson(catalogPath);
const errors = validateCatalog(catalog, {
  schema: readJson(schemaPath),
  publicDir,
});

if (errors.length > 0) {
  console.error(`✖ Catálogo inválido: ${errors.length} error(es) en ${catalogPath}`);
  for (const error of errors) console.error(`  - ${formatError(error)}`);
  process.exitCode = 1;
} else {
  console.log(`✔ Catálogo válido: ${catalog.products.length} productos`);
}
