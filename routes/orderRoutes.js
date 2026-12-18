const express = require("express");
const orderController = require("../controllers/orderController");
const orderImageUpload = require("../middleware/orderImageUpload");
const { requireAuth, allowRoles } = require("../middleware/authMiddleware");
const { USER_ROLES } = require("../utils/constants");

const router = express.Router();

router.use(requireAuth, allowRoles(USER_ROLES.ADMIN, USER_ROLES.STAFF));
router.get("/", orderController.renderIndex);
router.get("/new", orderController.renderCreate);
router.post("/conflicts", orderController.checkConflicts);
router.post("/", orderImageUpload, orderController.create);
router.post("/:id/payments", orderController.addPayment);
router.put("/:id/payments/:paymentIndex", orderController.updatePayment);
router.post("/:id/products", orderController.addProduct);
router.post("/:id/accessories", orderController.addAccessory);
router.put("/:id/deposit", orderController.updateDeposit);
router.put("/:id/rental-dates", orderController.updateRentalDates);
router.post("/:id/status", orderController.updateStatus);
router.post("/:id/note", orderController.updateNote);
router.post("/:id/images", orderImageUpload, orderController.addImages);
router.get("/:id", orderController.renderShow);
router.get("/:id/edit", orderController.renderEdit);
router.get("/:id/image", orderController.showImage);
router.put("/:id", orderImageUpload, orderController.update);
router.delete("/:id", allowRoles(USER_ROLES.ADMIN), orderController.remove);

module.exports = router;
