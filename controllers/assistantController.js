const assistantService = require("../services/assistantService");

const renderIndex = (req, res) => res.redirect("/dashboard");

const query = async (req, res) => {
  try {
    res.json(await assistantService.run(req.body || {}));
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : "Không tra cứu được lúc này. Vui lòng thử lại." });
  }
};

module.exports = { renderIndex, query };
