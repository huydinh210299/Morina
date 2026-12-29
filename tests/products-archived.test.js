const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const express = require("express");
const ejs = require("ejs");
const Product = require("../models/Product");
const Category = require("../models/Category");
const Order = require("../models/Order");
const productService = require("../services/productService");

const id = "507f1f77bcf86cd799439011";
const product = { _id: id, code: "VA01", size: "M", fullDayPrice: 200000, sixHPrice: 100000 };
const chain = (data) => ({
  populate() { return this; }, sort() { return this; }, skip() { return this; },
  limit() { return this; }, lean: async () => data
});

test("archived list filters only archived products and keeps its own pagination and links", async (t) => {
  t.mock.method(Category, "find", () => ({ sort: async () => [] }));
  t.mock.method(Product, "countDocuments", async (conditions) => {
    assert.equal(conditions.isDeleted, true);
    assert.equal(conditions.code.$regex, `VA${String.fromCharCode(92)}.`);
    return 11;
  });
  t.mock.method(Product, "find", (conditions) => {
    assert.equal(conditions.isDeleted, true);
    return chain([product]);
  });
  t.mock.method(Order, "aggregate", async () => []);
  const data = await productService.getArchivedIndexData({ productCode: "VA.", page: "99" });
  assert.equal(data.pagination.currentPage, 2);
  assert.equal(data.archived, true);
  const html = await ejs.renderFile(path.join(__dirname, "../views/pages/products/index.ejs"), {
    ...data, currentUser: { role: "admin" }, formatCurrency: String
  });
  assert.match(html, /action="\/products\/archived"/);
  assert.match(html, /\/products\/archived\?productCode=VA\./);
  assert.match(html, /href="\/products\/archived\/507f1f77bcf86cd799439011"/);
  assert.doesNotMatch(html, /Lưu trữ sản phẩm này|Thêm sản phẩm/);
});

test("archived detail rejects invalid and active products", async (t) => {
  t.mock.method(Product, "findOne", (conditions) => {
    assert.deepEqual(conditions, { _id: id, isDeleted: true });
    return chain(null);
  });
  await assert.rejects(productService.getArchivedShowData("invalid"), { statusCode: 404 });
  await assert.rejects(productService.getArchivedShowData(id), { statusCode: 404 });
});

test("archived routes require authentication and permit staff and admin", async (t) => {
  t.mock.method(productService, "getArchivedIndexData", async (query) => ({ query }));
  t.mock.method(productService, "getArchivedShowData", async (value) => ({ id: value }));
  const app = express();
  app.use((req, res, next) => {
    req.session = {};
    req.user = req.headers["x-role"] ? { role: req.headers["x-role"] } : null;
    res.render = (view, data) => res.json({ view, data });
    next();
  });
  app.use("/products", require("../routes/productRoutes"));
  const server = await new Promise((resolve) => {
    const value = app.listen(0, "127.0.0.1", () => resolve(value));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const request = (suffix, role) => fetch(`http://127.0.0.1:${server.address().port}/products/archived${suffix}`, {
    headers: role ? { "x-role": role } : {}, redirect: "manual"
  });
  assert.equal((await request("")).headers.get("location"), "/auth/login");
  assert.equal((await request("", "guest")).headers.get("location"), "/dashboard");
  for (const role of ["staff", "admin"]) {
    assert.equal((await request("", role)).status, 200);
    assert.deepEqual(await (await request(`/${id}`, role)).json(), {
      view: "pages/products/archived-show", data: { id }
    });
  }
});
