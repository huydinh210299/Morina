const multer = require("multer");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 4, fileSize: 5_000_000, fields: 1000, fieldSize: 16_384, parts: 1005, fieldNestingDepth: 0 }
}).array("orderImages", 4);

module.exports = (req, res, next) => {
  upload(req, res, (error) => {
    if (!error) return next();
    const message = error.code === "LIMIT_FILE_SIZE"
      ? "Mỗi ảnh chỉ được tối đa 5 MB."
      : "Không thể đọc biểu mẫu. Mỗi lần lưu có thể thêm tối đa 4 ảnh.";
    next(Object.assign(new Error(message), { statusCode: 400 }));
  });
};
