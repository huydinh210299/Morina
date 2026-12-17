const express = require("express");
const controller = require("../controllers/assistantController");
const { requireAuth, allowRoles } = require("../middleware/authMiddleware");
const { USER_ROLES } = require("../utils/constants");

const router = express.Router();
router.use(requireAuth, allowRoles(USER_ROLES.ADMIN, USER_ROLES.STAFF));
router.get("/", controller.renderIndex);
router.post("/query", controller.query);

module.exports = router;
