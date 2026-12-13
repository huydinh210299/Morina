const { test } = require("node:test");
const assert = require("node:assert/strict");
const User = require("../models/User");
const controller = require("../controllers/userController");

for (const action of ["approveTimekeeping", "deleteTimekeeping"]) {
  test(`${action} returns to the selected month after saving`, async (t) => {
    const entry = { date: new Date(2026, 10, 30), approved: false, deleteOne() {} };
    const user = { timekeeping: { id: () => entry }, save: async () => {} };
    const saved = t.mock.method(user, "save");
    t.mock.method(User, "findById", async () => user);
    const req = {
      params: { userId: "staff", timekeepingId: "entry" },
      query: { month: "2026-11" }, session: {}, user: { _id: "admin" }
    };
    let redirect;
    await controller[action](req, { redirect(url) { redirect = url; } });
    assert.equal(redirect, "/users/timekeeping/pending?month=2026-11&tab=timekeeping");
    assert.equal(saved.mock.callCount(), 1);
    assert.equal(user.updatedBy, "admin");
    assert.ok(req.session.success);
    if (action === "approveTimekeeping") assert.equal(entry.approved, true);
  });
}

test("legacy approval links fall back to the entry month and cannot inject redirect parameters", async (t) => {
  t.mock.method(User, "findById", async () => ({
    timekeeping: { id: () => ({ date: new Date(2025, 11, 31) }) },
    save: async () => {}
  }));
  for (const month of [undefined, "2026-11&tab=commission"]) {
    let redirect;
    await controller.approveTimekeeping({
      params: { userId: "staff", timekeepingId: "entry" },
      query: { month }, session: {}, user: { _id: "admin" }
    }, { redirect(url) { redirect = url; } });
    assert.equal(redirect, "/users/timekeeping/pending?month=2025-12&tab=timekeeping");
  }
});
