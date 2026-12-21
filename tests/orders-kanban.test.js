const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const ejs = require("ejs");
const Order = require("../models/Order");
const SaleEvent = require("../models/SaleEvent");
const { getKanbanData } = require("../services/orderKanbanService");
const { getDashboardData } = require("../services/dashboardService");
const { getRentalBoardDates } = require("../utils/rentalBoardDates");

const now = new Date("2026-12-31T10:00:00+07:00");
const makeOrder = (id, start, end, extra = {}) => ({
  _id: id, customerName: "Nguyễn An", phone: "0901234567",
  generalStartTime: new Date(start), generalEndTime: new Date(end),
  returned: false, alreadyPickup: false, products: [], accessories: [], ...extra
});

// Evaluate the database filters against boundary fixtures without connecting to live data.
const mockOrders = (t, orders) => {
  const matches = (order, filter) => Object.entries(filter).every(([key, condition]) => {
    if (typeof condition === "boolean") return order[key] === condition;
    return (condition.$gte === undefined || order[key] >= condition.$gte) &&
      (condition.$lt === undefined || order[key] < condition.$lt);
  });
  t.mock.method(Order, "countDocuments", async (filter) => orders.filter((order) => matches(order, filter)).length);
  t.mock.method(Order, "find", (filter) => {
    let result = orders.filter((order) => matches(order, filter));
    return {
      select() { return this; }, populate() { return this; },
      sort(fields) {
        const dateField = Object.keys(fields)[0];
        result.sort((a, b) => a[dateField] - b[dateField] || a._id.localeCompare(b._id));
        return this;
      },
      skip(value) { result = result.slice(value); return this; },
      limit(value) { result = result.slice(0, value); return this; },
      async lean() { return result; }
    };
  });
};

test("Vietnam day boundaries work across UTC midnight, month and year rollover", () => {
  const before = getRentalBoardDates(new Date("2026-12-31T16:59:59.999Z"));
  const after = getRentalBoardDates(new Date("2026-12-31T17:00:00.000Z"));
  assert.equal(before.today.toISOString(), "2026-12-30T17:00:00.000Z");
  assert.equal(before.tomorrow.toISOString(), "2026-12-31T17:00:00.000Z");
  assert.equal(after.today.toISOString(), before.tomorrow.toISOString());
  assert.equal(after.dayAfterTomorrow.toISOString(), "2027-01-02T17:00:00.000Z");
});

test("columns classify by rental dates and exclude returned orders only from return queues", async (t) => {
  mockOrders(t, [
    makeOrder("today-start", "2026-12-31T00:00:00+07:00", "2027-01-02T00:00:00+07:00"),
    makeOrder("today-end", "2026-12-31T23:59:59.999+07:00", "2027-01-02T00:00:00+07:00"),
    makeOrder("tomorrow", "2027-01-01T00:00:00+07:00", "2027-01-02T00:00:00+07:00"),
    makeOrder("later", "2027-01-02T00:00:00+07:00", "2027-01-03T00:00:00+07:00"),
    makeOrder("due-now", "2026-12-30T09:00:00+07:00", now),
    makeOrder("due-late", "2026-12-30T09:00:00+07:00", "2026-12-31T09:59:59.999+07:00"),
    makeOrder("old-overdue", "2025-01-01T09:00:00+07:00", "2025-01-02T09:00:00+07:00"),
    makeOrder("returned", "2026-12-31T08:00:00+07:00", "2026-12-31T09:00:00+07:00", { returned: true })
  ]);
  const data = await getKanbanData({}, now);
  const ids = (key) => data.columns.find((column) => column.key === key).orders.map((order) => order._id);
  assert.deepEqual(ids("today"), ["today-start", "returned", "today-end"]);
  assert.deepEqual(ids("tomorrow"), ["tomorrow"]);
  assert.deepEqual(ids("due"), ["due-late", "due-now"]);
  assert.deepEqual(ids("overdue"), ["old-overdue", "due-late"]);
  assert.equal(data.columns[2].orders[1].isOverdue, false);
});

test("each column paginates independently, clamps invalid pages and preserves other column pages", async (t) => {
  const orders = Array.from({ length: 23 }, (_, index) => makeOrder(
    String(index).padStart(2, "0"), "2026-12-31T08:00:00+07:00", "2026-12-31T09:00:00+07:00"
  ));
  mockOrders(t, orders);
  const data = await getKanbanData({ todayPage: "2", duePage: "999", overduePage: "-1", tomorrowPage: { $gt: 0 } }, now);
  assert.equal(data.columns[0].orders.length, 10);
  assert.equal(data.columns[0].orders[0]._id, "10");
  assert.equal(data.columns[2].pagination.page, 3);
  assert.equal(data.columns[2].orders.length, 3);
  assert.equal(data.columns[3].pagination.page, 1);
  assert.equal(data.columns[1].pagination.page, 1);
  assert.equal(data.columns[0].nextUrl, "/dashboard?todayPage=3&duePage=3#column-today");
  assert.equal(data.columns[2].nextUrl, null);
  assert.equal(data.columns[3].pagination.totalItems, 23);
});

test("board renders empty states, escaped customer content and missing catalog references", async (t) => {
  mockOrders(t, [makeOrder("sample", now, now, {
    customerName: "<script>alert(1)</script>", note: "<img src=x onerror=alert(1)>",
    products: [{ product: null }], accessories: [{ accessory: null, amount: 2 }]
  })]);
  const html = await ejs.renderFile(path.join(__dirname, "../views/pages/dashboard/index.ejs"), {
    board: await getKanbanData({}, now), createdTodayOrders: 3, activeSaleEvents: []
  });
  assert.match(html, /Đơn tạo hôm nay/);
  assert.match(html, /Ưu đãi đang diễn ra/);
  assert.doesNotMatch(html, /Xin chào/);
  assert.match(html, /Đơn hôm nay/);
  assert.match(html, /Đơn ngày mai/);
  assert.match(html, /Cần trả hôm nay/);
  assert.match(html, /Quá hạn chưa trả/);
  assert.match(html, /Không có đơn hàng trong nhóm này/);
  assert.match(html, /Sản phẩm đã xóa/);
  assert.match(html, /Phụ kiện đã xóa/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>|<img/);
  assert.match(html, /href="\/orders\/sample"/);
});

test("dashboard renders active sale events in a dialog with an accessible launcher", async () => {
  const html = await ejs.renderFile(path.join(__dirname, "../views/pages/dashboard/index.ejs"), {
    board: null, createdTodayOrders: 0,
    activeSaleEvents: [{ title: "<Ưu đãi>", description: "Giảm giá\n<script>alert(1)</script>" }]
  });
  assert.match(html, /data-sale-event-open[^>]*aria-controls="sale-event-dialog"/);
  assert.match(html, /<dialog id="sale-event-dialog"[^>]*aria-labelledby="sale-event-title"/);
  assert.match(html, /1 sự kiện đang hoạt động/);
  assert.match(html, /&lt;Ưu đãi&gt;/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
});

test("sale event dialog shows an empty state when no events are active", async () => {
  const html = await ejs.renderFile(path.join(__dirname, "../views/pages/dashboard/index.ejs"), {
    board: null, createdTodayOrders: 0, activeSaleEvents: []
  });
  assert.match(html, /data-sale-event-open/);
  assert.match(html, /Hiện chưa có sự kiện sale nào đang hoạt động\./);
  assert.doesNotMatch(html, /class="sale-event-count"/);
});

test("dashboard shows today's order count beside the kanban heading", async () => {
  const html = await ejs.renderFile(path.join(__dirname, "../views/pages/dashboard/index.ejs"), {
    board: { columns: [], updatedAtLabel: "hôm nay" }, createdTodayOrders: 3, activeSaleEvents: []
  });
  assert.match(html, /id="kanban-heading"[^>]*>Xem nhanh đơn hàng<\/h2>\s*<a href="\/orders\?createdTodayOrders=on"/);
  assert.match(html, /Đơn tạo hôm nay<\/span><strong[^>]*>3<\/strong>/);
  assert.doesNotMatch(html, /text-5xl/);
});

test("dashboard loads board for staff and admin, keeping guest orders hidden", async (t) => {
  mockOrders(t, []);
  t.mock.method(SaleEvent, "find", () => ({ select() { return this; }, async sort() { return []; } }));
  const guest = await getDashboardData({ role: "guest" });
  assert.equal(guest.board, null);
  for (const role of ["admin", "staff"]) {
    const data = await getDashboardData({ role });
    assert.equal(data.board.columns.length, 4);
    assert.equal(data.createdTodayOrders, 0);
  }
});
