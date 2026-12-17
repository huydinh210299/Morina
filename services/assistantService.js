const Product = require("../models/Product");
const Order = require("../models/Order");
const Category = require("../models/Category");
const { normalizeProductCode } = require("../utils/assistantProductCode");

const TIME_ZONE = "Asia/Ho_Chi_Minh";
const ACTIONS = new Set([
  "check_size", "check_schedule", "pickup_today", "return_today",
  "returned_not_refunded", "overdue", "unreturned"
]);

const localDate = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(date);
  const value = (type) => parts.find((part) => part.type === type).value;
  return `${value("year")}-${value("month")}-${value("day")}`;
};

const dateBounds = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return null;
  const [year, month, day] = value.split("-").map(Number);
  const midnight = Date.UTC(year, month - 1, day);
  if (new Date(midnight).toISOString().slice(0, 10) !== value) return null;
  const start = new Date(midnight - 7 * 60 * 60 * 1000);
  return { start, end: new Date(start.getTime() + 86400000 - 1) };
};

const error = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const parseQuestion = async (question, categories) => {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw error("Gemini chưa được cấu hình. Hãy dùng các nút tra cứu nhanh hoặc thêm API key.", 503);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: `Bạn phân loại câu hỏi tra cứu của nhân viên tiệm thuê đồ. Hôm nay là ${localDate()}. Hiểu tiếng Việt và tiếng Anh, kể cả văn bản nhận dạng giọng nói có sai chính tả như "sai" thay cho "size". Dịch tên danh mục tiếng Anh sang danh mục tiếng Việt tương ứng. Danh mục thật của tiệm (mã: tên): ${categories.map(({ code, description }) => `${code}: ${description}`).join("; ")}. Tên danh mục và cách đọc từng chữ cái bằng tiếng Việt hoặc tiếng Anh đều chỉ cùng mã: "áo dài 12", "a đê 12", "A D 12", "AD 12" thành AD12. Áp dụng tương tự cho tất cả danh mục trong danh sách; "váy đen ngắn 3" và "đen ngắn 3" đều thành ĐN03. Chỉ suy ra tên rút gọn khi khớp duy nhất một danh mục; nếu mơ hồ thì để trống mã. Số thứ tự 1 chữ số phải thêm số 0 phía trước. Chỉ trả JSON với intent, categoryCode, productNumber, productCode, startDate, endDate. intent thuộc check_size, check_schedule, pickup_today, return_today, unreturned, returned_not_refunded, overdue, clarify. Với câu hỏi về một mã, trả categoryCode đúng theo danh sách, productNumber là chữ số, productCode là mã chuẩn như AD12. Nếu chỉ có tên danh mục mà chưa có số, trả categoryCode và để productNumber, productCode rỗng. Không tự đoán số. Nếu hỏi lịch mà không nêu ngày, bỏ trống startDate và endDate để xem toàn bộ lịch đang mở. "Hôm nay chưa trả" là return_today; "tất cả đơn chưa trả" là unreturned. Nếu "chưa trả" không rõ phạm vi, dùng clarify. Ngày theo YYYY-MM-DD.` }] },
        contents: [{ role: "user", parts: [{ text: question }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0 }
      }),
      signal: controller.signal
    });
    if (!response.ok) {
      const messages = {
        400: "Yêu cầu gửi đến Gemini chưa hợp lệ. Vui lòng kiểm tra cấu hình model.",
        401: "Gemini từ chối API key. Vui lòng kiểm tra key trong cấu hình Morina.",
        402: "Tài khoản Gemini đã hết số dư API. Vui lòng kiểm tra billing trong Google AI Studio.",
        403: "API key chưa có quyền dùng model này. Vui lòng kiểm tra quyền truy cập và billing trong Google AI Studio.",
        404: `Không tìm thấy model ${model}. Vui lòng cập nhật GEMINI_MODEL.`,
        429: "Gemini đã hết hạn mức API hoặc đang giới hạn tốc độ. Vui lòng kiểm tra quota trong Google AI Studio.",
        503: "Gemini đang tạm quá tải. Vui lòng thử lại sau."
      };
      console.error("Gemini API request failed", { status: response.status, model });
      throw error(messages[response.status] || "Gemini chưa xử lý được yêu cầu. Vui lòng thử lại.", response.status === 429 ? 429 : 502);
    }
    const data = await response.json();
    const content = data.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("");
    if (!content) throw error("Gemini chưa hiểu câu hỏi. Vui lòng diễn đạt lại.", 502);
    return JSON.parse(content);
  } catch (cause) {
    if (cause.statusCode) throw cause;
    if (cause.name === "AbortError") throw error("Gemini phản hồi quá lâu. Vui lòng thử lại.", 504);
    if (cause instanceof TypeError) throw error("Máy chủ Morina không kết nối được Gemini. Vui lòng kiểm tra mạng của máy chủ.", 502);
    throw error("Không xử lý được câu hỏi. Vui lòng thử lại.", 502);
  } finally {
    clearTimeout(timeout);
  }
};

const run = async (input) => {
  const question = typeof input.question === "string" ? input.question.trim() : "";
  if (question.length > 300) throw error("Câu hỏi không được dài quá 300 ký tự.");
  const categories = await Category.find().select("code description").lean();
  const parsed = question ? await parseQuestion(question, categories) : input;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw error("Chưa hiểu câu hỏi. Vui lòng diễn đạt lại.");
  const intent = parsed.intent;
  if (intent === "clarify") return { message: "Bạn muốn xem đơn đến hạn trả hôm nay hay tất cả đơn chưa trả?" };
  if (!ACTIONS.has(intent)) throw error("Chưa hiểu yêu cầu. Hãy hỏi về mã, size, lịch thuê hoặc trạng thái đơn.");

  if (intent === "check_size" || intent === "check_schedule") {
    const resolved = normalizeProductCode(parsed, categories);
    const code = resolved.code;
    if (resolved.ambiguous) return { message: "Mình nhận được hai mã khác nhau. Vui lòng nói lại mã sản phẩm hoặc nhập mã đầy đủ." };
    if (!code) return { message: resolved.categoryCode ? `Bạn muốn tra mã ${resolved.categoryCode} số mấy? Ví dụ ${resolved.categoryCode}12.` : "Vui lòng cho biết mã sản phẩm cần tra cứu." };
    const product = await Product.findOne({ code, isDeleted: false }).select("_id code size").lean();
    if (!product) return { message: `Không tìm thấy mã ${code}. Vui lòng kiểm tra lại mã.` };
    if (intent === "check_size") return { message: product.size ? `Mã ${code} có size ${product.size}.` : `Mã ${code} chưa được nhập size.` };

    const hasDates = Boolean(parsed.startDate || parsed.endDate);
    const startDate = parsed.startDate || parsed.endDate;
    const endDate = parsed.endDate || startDate;
    const start = hasDates && typeof startDate === "string" ? dateBounds(startDate) : null;
    const end = hasDates && typeof endDate === "string" ? dateBounds(endDate) : null;
    if (hasDates && (!start || !end || start.start > end.start)) return { message: "Vui lòng cung cấp khoảng ngày thuê hợp lệ." };
    const lineFilter = { product: product._id };
    if (hasDates) Object.assign(lineFilter, { startTime: { $lte: end.end }, endTime: { $gte: start.start } });
    const rentals = await Order.find({
      returned: false,
      products: { $elemMatch: lineFilter }
    }).select("_id products").sort({ generalStartTime: 1 }).limit(30).lean();
    const rows = rentals.flatMap((order) => order.products.filter((line) =>
      String(line.product) === String(product._id) && (!hasDates || (line.startTime <= end.end && line.endTime >= start.start))
    ).map((line) => ({ label: `Lịch thuê từ ${new Date(line.startTime).toLocaleString("vi-VN", { timeZone: TIME_ZONE })} đến ${new Date(line.endTime).toLocaleString("vi-VN", { timeZone: TIME_ZONE })}`, href: `/orders/${order._id}` })));
    const scope = hasDates ? `trùng từ ${startDate} đến ${endDate}` : "đang mở";
    return { message: rows.length ? `Mã ${code} có ${rows.length} lịch thuê ${scope}${rentals.length === 30 ? " (hiển thị tối đa 30 đơn)" : ""}.` : `Mã ${code} không có lịch thuê ${scope}.`, rows };
  }

  const today = dateBounds(localDate());
  const filters = {
    pickup_today: { generalStartTime: { $gte: today.start, $lte: today.end }, alreadyPickup: false },
    return_today: { generalEndTime: { $gte: today.start, $lte: today.end }, returned: false },
    unreturned: { returned: false },
    returned_not_refunded: { returned: true, returnDeposit: false },
    overdue: { generalEndTime: { $lt: new Date() }, returned: false }
  };
  const titles = {
    pickup_today: "Đơn đến lấy hôm nay nhưng chưa lấy",
    return_today: "Đơn đến hạn trả hôm nay nhưng chưa trả",
    unreturned: "Tất cả đơn chưa trả",
    returned_not_refunded: "Đơn đã trả nhưng chưa hoàn cọc",
    overdue: "Đơn quá hạn trả"
  };
  const [count, orders] = await Promise.all([
    Order.countDocuments(filters[intent]),
    Order.find(filters[intent]).select("_id generalStartTime generalEndTime").sort({ generalEndTime: 1 }).limit(30).lean()
  ]);
  return {
    message: `${titles[intent]}: ${count} đơn${count > 30 ? " (hiển thị 30 đơn đầu)" : ""}.`,
    rows: orders.map((order) => ({
      label: `Đơn ${String(order._id).slice(-6).toUpperCase()} · Lấy ${new Date(order.generalStartTime).toLocaleString("vi-VN", { timeZone: TIME_ZONE })} · Trả ${new Date(order.generalEndTime).toLocaleString("vi-VN", { timeZone: TIME_ZONE })}`,
      href: `/orders/${order._id}`
    }))
  };
};

module.exports = { run };
