const { test } = require("node:test");
const assert = require("node:assert/strict");
const Product = require("../models/Product");
const { getCachedImageUrl } = require("../utils/imageProxy");
const { DEFAULT_PRODUCTS, seedProductData } = require("../utils/seedProductData");

const fileId = "1ZAkX5fgkndruUKTGp-AvDuEG5AdKwuuL";

test("image proxy keeps the image revision and existing size in the cache URL", () => {
  const original = getCachedImageUrl(`https://drive.google.com/thumbnail?id=${fileId}&sz=w800`);
  const revised = getCachedImageUrl(`https://drive.google.com/thumbnail?id=${fileId}&sz=w800&v=20261213`);
  assert.equal(revised, `${original}&v=20261213`);
  assert.equal(new URL(revised).searchParams.get("sz"), "w800");
  assert.equal(getCachedImageUrl(`https://drive.google.com/thumbnail?id=${fileId}&sz=w800&v=bad%26param`), original);
  assert.equal(getCachedImageUrl("https://example.com/photo.jpg?v=2"), "https://example.com/photo.jpg?v=2");
});

test("catalog sync preserves the new revisions of AD11 and G22 through the image proxy", async (t) => {
  t.mock.method(Product, "updateOne", async () => {});
  const bulk = t.mock.method(Product, "bulkWrite", async () => {});
  const categories = [...new Set(DEFAULT_PRODUCTS.map((product) => product.categoryCode))]
    .map((code) => ({ code, _id: code }));
  await seedProductData("admin", categories);
  const operations = bulk.mock.calls[0].arguments[0];
  for (const code of ["AD11", "G22"]) {
    const operation = operations.find((item) => item.updateOne.filter.code === code);
    const imageUrl = operation.updateOne.update.$set.imageUrl;
    assert.equal(new URL(imageUrl).searchParams.get("v"), "20261213");
    assert.equal(new URL(getCachedImageUrl(imageUrl)).searchParams.get("v"), "20261213");
  }
  const unchanged = operations.find((item) => item.updateOne.filter.code === "AD01");
  assert.equal(new URL(unchanged.updateOne.update.$set.imageUrl).searchParams.has("v"), false);
});
