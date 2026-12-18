const express = require("express");
const legalController = require("../controllers/legalController");

const router = express.Router();

router.get("/privacy-policy", legalController.renderPrivacyPolicy);
router.get("/terms", legalController.renderTerms);

module.exports = router;
