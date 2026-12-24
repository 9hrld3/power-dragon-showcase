import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { validateCatalog } from "../lib/catalog-validator.mjs";

const root = path.resolve(import.meta.dirname, "../..");
const cli = path.join(root, "pipeline", "validate-catalog.mjs");
const readData = (name) =>
  JSON.parse(readFileSync(path.join(root, "data", name), "utf8"));
const schema = readData("catalog.schema.json");

let publicDir;
before(() => {
  publicDir = mkdtempSync(path.join(tmpdir(), "pd-catalog-"));
  for (const dir of ["models", "posters"]) mkdirSync(path.join(publicDir, dir));
  writeFileSync(path.join(publicDir, "models", "test.glb"), "");
  writeFileSync(path.join(publicDir, "posters", "test.webp"), "");
  mkdirSync(path.join(publicDir, "models", "folder.glb"));
});
after(() => rmSync(publicDir, { recursive: true, force: true }));

// Fictional data: independent from the real catalog, so it can change freely.
const makeProduct = (overrides = {}) => ({
  id: "pd-901",
  slug: "test-one",
  status: "placeholder",
  name: "Test product (por confirmar)",
  category: "Test",
  section: "test-section",
  tier: "hero3d",
  seller: "test-seller",
  hotspot: null,
  price: null,
  sizes: [],
  colors: [],
  specs: [],
  model: null,
  orderEnabled: false,
  ...overrides,
});
const makeConfirmed = (overrides = {}) =>
  makeProduct({
    status: "confirmed",
    name: "Test product",
    price: 1,
    orderEnabled: true,
    ...overrides,
  });
const makeCatalog = (...products) => ({
  version: 1,
  currency: "USD",
  sections: [{ id: "test-section", name: "Test", order: 1 }],
  sellers: [{ id: "test-seller", name: "Test" }],
  products,
});
const without = (object, key) => {
  const copy = { ...object };
  delete copy[key];
  return copy;
};
const model = (overrides = {}) => ({
  glb: "/models/test.glb",
  posterWebp: "/posters/test.webp",
  ...overrides,
});
const validate = (catalog) => validateCatalog(catalog, { schema, publicDir });

test("the real catalog is valid", () => {
  const result = spawnSync(process.execPath, [cli], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
});

const validCases = {
  "placeholder without price": makeProduct(),
  "coming-soon without price": makeProduct({ status: "coming-soon" }),
  "confirmed with price and existing files": makeConfirmed({ model: model() }),
  "confirmed without price (shown as Consultar)": makeConfirmed({ price: null }),
};
for (const [name, product] of Object.entries(validCases)) {
  test(`valid: ${name}`, () => {
    assert.deepEqual(validate(makeCatalog(product)), []);
  });
}

// Each case must produce exactly one error, on the expected field.
const invalidProducts = {
  "missing required field": [without(makeProduct(), "name"), "name", /obligatorio/],
  "unknown field": [makeProduct({ stock: 3 }), "stock", /no permitido/],
  "unknown status": [makeProduct({ status: "draft" }), "status", /opciones/],
  "price as text": [makeConfirmed({ price: "10" }), "price", /número o null/],
  "negative price": [makeConfirmed({ price: -1 }), "price", /mayor o igual a 0/],
  "bad slug format": [makeProduct({ slug: "Test One" }), "slug", /formato/],
  "bad color hex": [
    makeProduct({ colors: [{ name: "Test", hex: "red" }] }),
    "colors.0.hex",
    /formato/,
  ],
  "unknown section": [makeProduct({ section: "nope" }), "section", /no existe en sections/],
  "unknown seller": [makeProduct({ seller: "nope" }), "seller", /no existe en sellers/],
  "placeholder with price": [makeProduct({ price: 1 }), "price", /placeholder/],
  "placeholder with price zero": [makeProduct({ price: 0 }), "price", /placeholder/],
  "coming-soon with price": [
    makeProduct({ status: "coming-soon", price: 1 }),
    "price",
    /coming-soon/,
  ],
  "placeholder with orders": [
    makeProduct({ orderEnabled: true }),
    "orderEnabled",
    /placeholder/,
  ],
  "coming-soon with orders": [
    makeProduct({ status: "coming-soon", orderEnabled: true }),
    "orderEnabled",
    /coming-soon/,
  ],
  "confirmed with a provisional name": [
    makeConfirmed({ name: "Test (nombre exacto por confirmar)" }),
    "name",
    /por confirmar/,
  ],
  "missing model file": [
    makeProduct({ model: model({ glb: "/models/nope.glb" }) }),
    "model.glb",
    /no existe/,
  ],
  "missing poster file": [
    makeProduct({ model: model({ posterWebp: "/posters/nope.webp" }) }),
    "model.posterWebp",
    /no existe/,
  ],
  "wrong letter case in a path": [
    makeProduct({ model: model({ glb: "/models/Test.glb" }) }),
    "model.glb",
    /mayúsculas/,
  ],
  "directory instead of a file": [
    makeProduct({ model: model({ glb: "/models/folder.glb" }) }),
    "model.glb",
    /no existe/,
  ],
  "path outside the models folder": [
    makeProduct({ model: model({ glb: "/models/../models/test.glb" }) }),
    "model.glb",
    /no existe/,
  ],
  "path without the public prefix": [
    makeProduct({ model: model({ glb: "test.glb" }) }),
    "model.glb",
    /debe tener la forma/,
  ],
};
for (const [name, [product, field, message]] of Object.entries(invalidProducts)) {
  test(`invalid: ${name}`, () => {
    const errors = validate(makeCatalog(product));
    assert.equal(errors.length, 1, JSON.stringify(errors));
    assert.match(errors[0].where, /pd-901/);
    assert.equal(errors[0].field, field);
    assert.match(errors[0].message, message);
  });
}

for (const field of ["id", "slug"]) {
  test(`invalid: repeated product ${field}`, () => {
    const second = makeProduct({ id: "pd-902", slug: "test-two" });
    second[field] = makeProduct()[field];
    const errors = validate(makeCatalog(makeProduct(), second));
    assert.equal(errors.length, 1);
    assert.equal(errors[0].field, field);
    assert.match(errors[0].where, /products\[1\]/);
    assert.match(errors[0].message, /repetido.*products\[0\]/);
  });
}

for (const collection of ["sections", "sellers"]) {
  test(`invalid: repeated id in ${collection}`, () => {
    const catalog = makeCatalog(makeProduct());
    catalog[collection].push({ ...catalog[collection][0] });
    const errors = validate(catalog);
    assert.equal(errors.length, 1);
    assert.match(errors[0].where, new RegExp(`${collection}\\[1\\]`));
    assert.equal(errors[0].field, "id");
  });
}

test("reports every error at once", () => {
  const errors = validate(
    makeCatalog(makeProduct({ price: 1, orderEnabled: true, section: "nope" })),
  );
  assert.deepEqual(errors.map(({ field }) => field).sort(), [
    "orderEnabled",
    "price",
    "section",
  ]);
});

test("malformed structures are reported without crashing", () => {
  for (const catalog of [null, [], "text", {}, makeCatalog(null, 3), { products: {} }]) {
    assert.ok(validate(catalog).length > 0);
  }
});

test("the CLI fails and names the product and field", () => {
  const file = path.join(publicDir, "invalid.json");
  writeFileSync(file, JSON.stringify(makeCatalog(makeProduct({ price: 1 }))));
  const result = spawnSync(process.execPath, [cli, file, publicDir], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /pd-901 \(test-one\).*price/);
});

test("the CLI fails on broken JSON and on a missing file", () => {
  const file = path.join(publicDir, "broken.json");
  writeFileSync(file, "{");
  for (const target of [file, path.join(publicDir, "absent.json")]) {
    const result = spawnSync(process.execPath, [cli, target], { encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /No se pudo leer/);
  }
});
