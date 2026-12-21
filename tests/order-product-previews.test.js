const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const vm = require("node:vm");
const ejs = require("ejs");
const Product = require("../models/Product");
const Category = require("../models/Category");
const Accessory = require("../models/Accessory");
const Order = require("../models/Order");
const productService = require("../services/productService");
const orderService = require("../services/orderService");
const id = "507f1f77bcf86cd799439011";
const chain = (data) => ({
  populate() { return this; }, sort() { return this; }, select() { return this; },
  skip() { return this; }, limit() { return this; }, lean: async () => data,
  then(resolve, reject) { return Promise.resolve(data).then(resolve, reject); }
});
const helpers = {
  formatCurrency: (value) => `${value || 0} đ`,
  formatDateTime: (value) => new Date(value).toISOString(),
  formatDateTimeLocal: () => "2026-12-21T10:00"
};

test("order popup hides status actions and includes product photos and a full-page link", async (t) => {
  const date = new Date();
  const order = {
    _id: id, customerName: "Lan", phone: "0901234567", payments: [], images: [],
    generalStartTime: date, generalEndTime: date,
    products: [{ product: { code: "VA01", imageUrl: "https://drive.google.com/file/d/abcdefghijklm/view" }, startTime: date, endTime: date }, { product: null, startTime: date, endTime: date }],
    accessories: [{ accessory: { code: "PK01", imageUrl: "https://example.com/accessory.jpg" }, startTime: date, endTime: date }]
  };
  t.mock.method(Order, "findById", () => chain(order));
  t.mock.method(Product, "find", () => chain([]));
  t.mock.method(Accessory, "find", () => chain([]));
  const data = await orderService.getShowData(id);
  assert.equal(data.productImages.length, 1);
  assert.match(data.productImages[0].url, /\/img\/abcdefghijklm/);
  const render = (modalMode) => ejs.renderFile(path.join(__dirname, "../views/pages/orders/view.ejs"), { ...data, ...helpers, modalMode });
  const popup = await render(true);
  assert.match(popup, new RegExp(`href="/orders/${id}"[^>]*>Xem chi tiết đơn`));
  assert.doesNotMatch(popup, /Thao tác đơn hàng|data-pickup-open|name="action"/);
  assert.match(popup, /data-image-alt="Sản phẩm VA01"/);
  assert.doesNotMatch(popup, /https:\/\/example.com\/accessory.jpg/);
  assert.match(await render(false), /Thao tác đơn hàng/);
});

test("product list preview includes sorted open rental schedules with escaped customer text", async (t) => {
  const product = { _id: id, code: "VA01", imageUrl: "/sample.jpg" };
  t.mock.method(Product, "countDocuments", async () => 1);
  t.mock.method(Product, "find", () => chain([product]));
  t.mock.method(Category, "find", () => chain([]));
  t.mock.method(Order, "aggregate", async () => []);
  t.mock.method(Order, "find", (filter) => {
    assert.equal(filter.returned, false);
    assert.deepEqual(filter.products.$elemMatch.product.$in, [id]);
    return chain([{ _id: id, customerName: "<script>Lan</script>", phone: "0901234567", products: [
      { product: id, startTime: new Date("2027-01-01"), endTime: new Date("2027-01-02") },
      { product: id, startTime: new Date("2020-01-01"), endTime: new Date("2020-01-02") }
    ] }]);
  });
  const data = await productService.getIndexData();
  assert.equal(data.products[0].rentSchedule.length, 2);
  assert.equal(data.products[0].rentSchedule[0].isOverdue, true);
  const html = await ejs.renderFile(path.join(__dirname, "../views/pages/products/index.ejs"), {
    ...data, ...helpers, currentUser: { role: "staff" }
  });
  assert.match(html, /data-product-schedule-template="product-schedule-/);
  assert.match(html, /data-product-image-modal-schedule/);
  assert.match(html, /&lt;script&gt;Lan&lt;\/script&gt;/);
  assert.match(html, /Quá hạn trả/);
});

test("preview clears the previous product schedule when opening a product without a schedule", () => {
  const source = fs.readFileSync(path.join(__dirname, "../public/js/app.js"), "utf8");
  const start = source.indexOf("const openProductImageModal =");
  const end = source.indexOf("const closeAccessoryImageModal", start);
  const schedule = { innerHTML: "", get textContent() { return this.innerHTML.trim(); }, parentElement: { scrollTop: 100 } };
  const classList = { add() {}, remove() {} };
  const context = {
    productImageModal: { querySelector: () => schedule, classList, setAttribute() {} },
    productImageModalCode: null, productImageModalCategory: null, productImageModalSize: null,
    productImageModalDetail: null, productImageModalImg: null, productImageModalEmpty: null,
    document: { getElementById: (key) => key === "with-schedule" ? { innerHTML: "Lịch thuê" } : { innerHTML: "  " }, body: { classList } }
  };
  vm.createContext(context);
  vm.runInContext(`${source.slice(start, end)}; globalThis.openPreview = openProductImageModal;`, context);
  context.openPreview({ dataset: { productScheduleTemplate: "with-schedule" } });
  assert.equal(schedule.hidden, false);
  assert.equal(schedule.parentElement.scrollTop, 0);
  context.openPreview({ dataset: { productScheduleTemplate: "empty" } });
  assert.equal(schedule.hidden, true);
});
