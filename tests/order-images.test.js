const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const methodOverride = require("method-override");
const Order = require("../models/Order");
const customerService = require("../services/customerService");
const drive = require("../services/orderImageService");
const orderService = require("../services/orderService");
const routes = require("../routes/orderRoutes");

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jrXkAAAAASUVORK5CYII=", "base64");
const body = { customerName: "An", phone: "0901234567", deposit: 0, surcharge: 0, generalStartTime: "2026-12-19",
  generalEndTime: "2026-12-21", createdAt: "2026-12-08T23:59" };
const user = { _id: "507f1f77bcf86cd799439011", role: "admin" };

test("multipart create, edit, private preview and removal use the bill date and individual Drive files", async (t) => {
  const localFetch = global.fetch;
  const savedFiles = new Map();
  const folderNames = [];
  let nextId = 0;
  for (const key of ["CLIENT_ID", "CLIENT_SECRET", "REFRESH_TOKEN", "FOLDER_ID"]) {
    process.env[`GOOGLE_DRIVE_${key}`] = "test";
  }
  t.mock.method(global, "fetch", async (url, options) => {
    const endpoint = new URL(url);
    if (endpoint.hostname === "oauth2.googleapis.com") return Response.json({ access_token: "test", expires_in: 3600 });
    assert.equal(options.headers.Authorization, "Bearer test");
    if (endpoint.searchParams.has("q")) {
      assert.match(endpoint.searchParams.get("q"), /'test' in parents and name = '08\/12\/2026'/);
      return Response.json({ files: folderNames.length ? [{ id: "folder" }] : [] });
    }
    if (endpoint.pathname.endsWith("/generateIds")) {
      return Response.json({ ids: Array.from({ length: +endpoint.searchParams.get("count") }, () => `file-${++nextId}`) });
    }
    if (endpoint.pathname.startsWith("/upload/")) {
      const [metadata] = options.body.toString().split("\r\n").filter((line) => line.startsWith("{"));
      const { id, parents, name } = JSON.parse(metadata);
      assert.deepEqual(parents, ["folder"]);
      assert.match(name, /^[a-f0-9]{24}$/);
      assert.ok(options.body.includes(png));
      savedFiles.set(id, name);
      return Response.json({ id });
    }
    if (options.method === "POST") {
      const folder = JSON.parse(options.body);
      assert.deepEqual(folder.parents, ["test"]);
      folderNames.push(folder.name);
      return Response.json({ id: "folder" });
    }
    const id = endpoint.pathname.split("/").pop();
    if (options.method === "DELETE") {
      savedFiles.delete(id);
      return new Response(null, { status: 204 });
    }
    assert.ok(savedFiles.has(id));
    return new Response(png);
  });

  let order;
  t.mock.method(customerService, "recordOrder", async () => {});
  t.mock.method(Order, "create", async (value) => (order = { ...value, _id: user._id }));
  t.mock.method(Order, "findById", async () => order);
  t.mock.method(Order, "findByIdAndUpdate", async (id, update) => {
    order.images.push(...(update.$push?.images.$each || []));
    return order;
  });
  t.mock.method(Order, "updateOne", async (filter, update) => {
    order.images = order.images.filter((url) => url !== update.$pull.images);
  });
  const app = express();
  app.use(methodOverride("_method"));
  app.use((req, res, next) => { req.user = user; req.session = {}; next(); });
  app.use("/orders", routes);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await new Promise((resolve) => server.once("listening", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const save = async (path, removeUrl) => {
    const form = new FormData();
    for (const [key, value] of Object.entries(body)) form.append(key, value);
    if (removeUrl) form.append("removeImages", removeUrl);
    form.append("orderImages", new Blob([png], { type: "image/png" }), "photo.png");
    const response = await localFetch(origin + path, { method: "POST", body: form, redirect: "manual" });
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), "/orders");
  };
  await save("/orders");
  const original = "https://drive.google.com/file/d/file-1/view";
  assert.deepEqual(order.images, [original]);
  const preview = await localFetch(`${origin}/orders/${order._id}/image?url=${encodeURIComponent(original)}`);
  assert.equal(preview.headers.get("content-type"), "image/png");
  assert.deepEqual(Buffer.from(await preview.arrayBuffer()), png);
  await save(`/orders/${order._id}?_method=PUT`, original);
  assert.deepEqual(folderNames, ["08/12/2026"]);
  assert.deepEqual(order.images, ["https://drive.google.com/file/d/file-2/view"]);
  assert.deepEqual([...savedFiles.keys()], ["file-2"]);

  await assert.rejects(drive.withUploads([{ buffer: png }], new Date(body.createdAt), () => {
    throw new Error("database unavailable");
  }), /database unavailable/);
  assert.deepEqual([...savedFiles.keys()], ["file-2"]);
});

test("invalid files and images from another bill cannot change Drive or the order", async (t) => {
  const remote = t.mock.method(global, "fetch", () => { throw new Error("unexpected request"); });
  const write = t.mock.method(Order, "findByIdAndUpdate", () => { throw new Error("unexpected update"); });
  t.mock.method(Order, "findById", async () => ({ images: [] }));
  const foreign = "https://drive.google.com/file/d/another-file/view";
  await assert.rejects(orderService.readOrderImage(user._id, foreign), { statusCode: 404 });
  await assert.rejects(orderService.updateOrder({ id: user._id, user, body: { ...body, removeImages: foreign } }), { statusCode: 409 });
  await assert.rejects(orderService.createOrder({ user, body, files: [{ buffer: Buffer.from("text") }] }), { statusCode: 400 });
  assert.equal(remote.mock.callCount(), 0);
  assert.equal(write.mock.callCount(), 0);
});
