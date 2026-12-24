import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";

/**
 * @typedef {{ where: string, field: string, message: string }} CatalogError
 */

const ASSET_RULES = {
  glb: { prefix: "/models/", extension: ".glb" },
  posterWebp: { prefix: "/posters/", extension: ".webp" },
};

const TYPE_NAMES = {
  string: "texto",
  number: "número",
  integer: "número entero",
  boolean: "true o false",
  array: "lista",
  object: "objeto",
  null: "null",
};

const isObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const objectsIn = (value) =>
  (Array.isArray(value) ? value : [])
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => isObject(item));

function describeItem(collection, index, item) {
  const position = `${collection}[${index}]`;
  if (!isObject(item) || typeof item.id !== "string") return position;
  return typeof item.slug === "string"
    ? `${item.id} (${item.slug}) [${position}]`
    : `${item.id} [${position}]`;
}

function describeSchemaError({ keyword, params, message }) {
  switch (keyword) {
    case "required":
      return "campo obligatorio ausente";
    case "additionalProperties":
      return "campo no permitido por el esquema";
    case "enum":
      return `valor no permitido; opciones: ${params.allowedValues.join(", ")}`;
    case "type":
      return `tipo incorrecto; se esperaba ${[params.type]
        .flat()
        .map((type) => TYPE_NAMES[type] ?? type)
        .join(" o ")}`;
    case "pattern":
      return `formato incorrecto; debe cumplir ${params.pattern}`;
    case "minimum":
      return `debe ser mayor o igual a ${params.limit}`;
    case "minLength":
      return "no puede estar vacío";
    case "minItems":
      return `debe tener al menos ${params.limit} elemento(s)`;
    case "maxItems":
      return `no puede tener más de ${params.limit} elementos`;
    default:
      return message ?? keyword;
  }
}

/** Turns an Ajv error into one that names the product and the field. */
function fromSchemaError(error, catalog) {
  const segments = error.instancePath
    .split("/")
    .slice(1)
    .map((part) => part.replaceAll("~1", "/").replaceAll("~0", "~"));
  const extra =
    error.params.missingProperty ?? error.params.additionalProperty;
  if (extra !== undefined) segments.push(extra);

  let where = "catálogo";
  if (segments.length > 1 && /^\d+$/.test(segments[1])) {
    const [collection, index] = segments.splice(0, 2);
    where = describeItem(collection, index, catalog[collection][index]);
  }
  return {
    where,
    field: segments.join(".") || "(elemento completo)",
    message: describeSchemaError(error),
  };
}

function findDuplicates(collection, items, field) {
  const firstIndex = new Map();
  const errors = [];
  for (const { item, index } of objectsIn(items)) {
    const value = item[field];
    if (typeof value !== "string") continue;
    if (firstIndex.has(value)) {
      errors.push({
        where: describeItem(collection, index, item),
        field,
        message: `"${value}" está repetido; ya se usa en ${collection}[${firstIndex.get(value)}]`,
      });
    } else {
      firstIndex.set(value, index);
    }
  }
  return errors;
}

/**
 * Compares every path segment with the real directory listing, so a wrong
 * letter case fails on Windows just as it would on a Linux server.
 */
function assetExists(publicDir, assetPath) {
  let current = publicDir;
  for (const segment of assetPath.split("/").slice(1)) {
    try {
      if (!readdirSync(current).includes(segment)) return false;
    } catch (error) {
      if (error.code === "ENOENT" || error.code === "ENOTDIR") return false;
      throw error;
    }
    current = path.join(current, segment);
  }
  return statSync(current).isFile();
}

function checkAsset(field, assetPath, publicDir) {
  const { prefix, extension } = ASSET_RULES[field];
  if (!assetPath.startsWith(prefix) || !assetPath.endsWith(extension)) {
    return `debe tener la forma ${prefix}<archivo>${extension}`;
  }
  if (!assetExists(publicDir, assetPath)) {
    return `no existe el archivo "${assetPath}" en la carpeta pública (se distinguen mayúsculas y minúsculas)`;
  }
  return null;
}

function checkProduct(product, sectionIds, sellerIds, publicDir) {
  const errors = [];
  const add = (field, message) => errors.push({ field, message });

  if (typeof product.section === "string" && !sectionIds.has(product.section)) {
    add("section", `"${product.section}" no existe en sections`);
  }
  if (typeof product.seller === "string" && !sellerIds.has(product.seller)) {
    add("seller", `"${product.seller}" no existe en sellers`);
  }

  if (product.status === "confirmed") {
    if (/por\s+confirmar/i.test(product.name)) {
      add("name", 'un producto "confirmed" no puede decir "por confirmar"');
    }
  } else {
    // Any status other than "confirmed", even an invalid one, stays locked.
    const status = JSON.stringify(product.status) ?? "ausente";
    if (product.price !== undefined && product.price !== null) {
      add("price", `debe ser null mientras el estado sea ${status}`);
    }
    if (product.orderEnabled === true) {
      add("orderEnabled", `debe ser false mientras el estado sea ${status}`);
    }
  }

  if (isObject(product.model)) {
    for (const field of Object.keys(ASSET_RULES)) {
      const assetPath = product.model[field];
      if (typeof assetPath !== "string") continue;
      const problem = checkAsset(field, assetPath, publicDir);
      if (problem) add(`model.${field}`, problem);
    }
  }
  return errors;
}

/**
 * Validates a parsed catalog against its JSON Schema and the cross-field rules
 * the schema cannot express. Returns every error found; an empty list is valid.
 *
 * @param {unknown} catalog
 * @param {{ schema: object, publicDir: string }} options
 * @returns {CatalogError[]}
 */
export function validateCatalog(catalog, { schema, publicDir }) {
  const ajv = new Ajv2020({ allErrors: true, allowUnionTypes: true });
  const validateSchema = ajv.compile(schema);
  const errors = validateSchema(catalog)
    ? []
    : validateSchema.errors.map((error) => fromSchemaError(error, catalog));
  if (!isObject(catalog)) return errors;

  const { sections, sellers, products } = catalog;
  errors.push(
    ...findDuplicates("sections", sections, "id"),
    ...findDuplicates("sellers", sellers, "id"),
    ...findDuplicates("products", products, "id"),
    ...findDuplicates("products", products, "slug"),
  );

  const idsOf = (items) => new Set(objectsIn(items).map(({ item }) => item.id));
  const sectionIds = idsOf(sections);
  const sellerIds = idsOf(sellers);
  for (const { item, index } of objectsIn(products)) {
    const where = describeItem("products", index, item);
    for (const error of checkProduct(item, sectionIds, sellerIds, publicDir)) {
      errors.push({ where, ...error });
    }
  }
  return errors;
}

/** @param {CatalogError} error */
export const formatError = ({ where, field, message }) =>
  `${where} · ${field}: ${message}`;
