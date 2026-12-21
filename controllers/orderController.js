const orderService = require("../services/orderService");
const { wrapControllerHandlers } = require("../middleware/asyncMiddleware");

const renderIndex = async (req, res) => {
  res.render("pages/orders/index", await orderService.getIndexData(req.query));
};

const renderCreate = async (req, res) => {
  res.render("pages/orders/form", await orderService.getCreateData());
};

const renderOrderFormError = async (res, { id, body, message, statusCode }) => {
  const viewData = id
    ? await orderService.getEditDataFromBody(id, body, message)
    : await orderService.getCreateDataFromBody(body, message);

  res.status(statusCode || 400).render("pages/orders/form", viewData);
};

const create = async (req, res) => {
  try {
    const result = await orderService.createOrder(req);
    req.session.success = result.successMessage;
    res.redirect(result.redirectTo);
  } catch (error) {
    if (error.code === 11000) {
      error.statusCode = 400;
      error.message = `Phát hiện giá trị trùng lặp cho ${Object.keys(error.keyPattern).join(", ")}.`;
    }

    await renderOrderFormError(res, {
      body: req.body,
      message: req.files?.length ? `${error.message} Vui lòng chọn lại ảnh trước khi lưu.` : error.message,
      statusCode: error.statusCode
    });
  }
};

const renderEdit = async (req, res) => {
  res.render("pages/orders/form", await orderService.getEditData(req.params.id));
};

const checkConflicts = async (req, res) => {
  res.json(
    await orderService.checkOrderConflicts({
      id: req.body.currentOrderId,
      body: req.body
    })
  );
};

const update = async (req, res) => {
  try {
    const result = await orderService.updateOrder({
      id: req.params.id,
      body: req.body,
      files: req.files,
      user: req.user
    });
    if (result.errorMessage) req.session.error = result.errorMessage;
    else req.session.success = result.successMessage;
    res.redirect(result.redirectTo);
  } catch (error) {
    await renderOrderFormError(res, {
      id: req.params.id,
      body: req.body,
      message: req.files?.length ? `${error.message} Vui lòng chọn lại ảnh trước khi lưu.` : error.message,
      statusCode: error.statusCode
    });
  }
};

const remove = async (req, res) => {
  const result = await orderService.deleteOrder(req.params.id);
  req.session.success = result.successMessage;
  res.redirect(result.redirectTo);
};

const renderShow = async (req, res) => {
  const viewData = await orderService.getShowData(req.params.id);
  res.render("pages/orders/view", { ...viewData, modalMode: req.query.modal === "1", layout: req.query.modal === "1" ? false : undefined });
};

const showImage = async (req, res) => {
  const { data, type } = await orderService.readOrderImage(req.params.id, req.query.url);
  res.set({ "Content-Type": type, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" }).send(data);
};

const addImages = async (req, res) => {
  const redirectTo = req.query.from === "dashboard" ? "/dashboard" : `/orders/${req.params.id}`;
  try {
    await orderService.addOrderImages({ id: req.params.id, files: req.files });
    req.session.success = "Đã thêm ảnh vào đơn hàng.";
  } catch (error) {
    req.session.error = req.files?.length ? `${error.message} Vui lòng chọn lại ảnh để tải lên.` : error.message;
  }
  res.redirect(redirectTo);
};

const addPayment = async (req, res) => {
  const result = await orderService.addOrderPayment({
    id: req.params.id,
    body: req.body,
    user: req.user
  });
  req.session.success = result.successMessage;
  res.redirect(result.redirectTo);
};

const updatePayment = async (req, res) => {
  const result = await orderService.updateOrderPayment({
    id: req.params.id,
    paymentIndex: req.params.paymentIndex,
    body: req.body,
    user: req.user
  });
  req.session.success = result.successMessage;
  res.redirect(result.redirectTo);
};

const addProduct = async (req, res) => {
  try {
    const result = await orderService.addOrderProduct({
      id: req.params.id,
      body: req.body,
      user: req.user
    });
    req.session.success = result.successMessage;
  } catch (error) {
    req.session.error = error.message;
  }

  res.redirect(`/orders/${req.params.id}`);
};

const addAccessory = async (req, res) => {
  try {
    const result = await orderService.addOrderAccessory({
      id: req.params.id,
      body: req.body,
      user: req.user
    });
    req.session.success = result.successMessage;
  } catch (error) {
    req.session.error = error.message;
  }

  res.redirect(`/orders/${req.params.id}`);
};

const updateDeposit = async (req, res) => {
  try {
    const result = await orderService.updateOrderDeposit({
      id: req.params.id,
      body: req.body,
      user: req.user
    });
    req.session.success = result.successMessage;
  } catch (error) {
    req.session.error = error.message;
  }

  res.redirect(`/orders/${req.params.id}`);
};

const updateRentalDates = async (req, res) => {
  try {
    const result = await orderService.updateOrderRentalDates({
      id: req.params.id,
      body: req.body,
      user: req.user
    });
    req.session.success = result.successMessage;
  } catch (error) {
    req.session.error = error.message;
  }

  res.redirect(`/orders/${req.params.id}`);
};

const updateStatus = async (req, res) => {
  const redirectTo = req.query.from === "dashboard" ? "/dashboard" : `/orders/${req.params.id}`;
  try {
    const result = await orderService.updateOrderStatus({
      id: req.params.id,
      body: req.body,
      user: req.user
    });
    req.session.success = result.successMessage;
    res.redirect(redirectTo);
  } catch (error) {
    if (![400, 409].includes(error.statusCode)) {
      throw error;
    }
    req.session.error = error.message;
    res.redirect(redirectTo);
  }
};

const updateNote = async (req, res) => {
  const result = await orderService.updateOrderNote({
    id: req.params.id,
    body: req.body,
    user: req.user
  });
  req.session.success = result.successMessage;
  res.redirect(result.redirectTo);
};

module.exports = wrapControllerHandlers({
  addImages,
  showImage,
  renderIndex,
  renderCreate,
  checkConflicts,
  create,
  renderEdit,
  update,
  remove,
  renderShow,
  addPayment,
  updatePayment,
  addProduct,
  addAccessory,
  updateDeposit,
  updateRentalDates,
  updateStatus,
  updateNote
});
