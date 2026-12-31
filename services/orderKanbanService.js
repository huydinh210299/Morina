const Order = require("../models/Order");
const { getRentalBoardDates, formatBoardDate, formatBoardDateTime } = require("../utils/rentalBoardDates");

const PAGE_SIZE = 10;
const parsePage = (value) => {
  const page = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : 1;
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
};

const getKanbanData = async (query = {}, now = new Date()) => {
  const { today, tomorrow, dayAfterTomorrow } = getRentalBoardDates(now);
  const definitions = [
    {
      key: "today", title: "Đơn hôm nay", description: "Bắt đầu thuê hôm nay", tone: "blue",
      filter: { generalStartTime: { $gte: today, $lt: tomorrow } }, dateField: "generalStartTime"
    },
    {
      key: "tomorrow", title: "Đơn ngày mai", description: "Chuẩn bị cho ngày mai", tone: "violet",
      filter: { generalStartTime: { $gte: tomorrow, $lt: dayAfterTomorrow } }, dateField: "generalStartTime"
    },
    {
      key: "due", title: "Cần trả hàng", description: "Hẹn trả hôm nay hoặc đã quá hạn, chưa trả hàng", tone: "amber",
      filter: { generalEndTime: { $lt: tomorrow }, returned: false }, dateField: "generalEndTime"
    },
    {
      key: "returnedNotRefunded", title: "Đã trả hàng, chưa hoàn tiền", description: "Đã trả hàng nhưng chưa hoàn cọc", tone: "amber",
      filter: { returned: true, returnDeposit: false }, dateField: "generalEndTime"
    }
  ];

  const columns = await Promise.all(definitions.map(async (definition) => {
    const totalItems = await Order.countDocuments(definition.filter);
    const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
    const page = Math.min(parsePage(query[`${definition.key}Page`]), totalPages);
    const orders = await Order.find(definition.filter)
      .select("customerName phone generalStartTime generalEndTime products accessories payments orderAmount surcharge deposit alreadyPickup returned returnDeposit important bookship note")
      .populate("products.product", "code size")
      .populate("accessories.accessory", "code name")
      .sort({ [definition.dateField]: 1, _id: 1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean();

    return {
      key: definition.key, title: definition.title, description: definition.description, tone: definition.tone,
      pagination: { page, totalItems, totalPages },
      orders: orders.map((order) => {
        const totalPaid = (order.payments || []).reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
        const paymentDifference = totalPaid - Number(order.orderAmount || 0) - Number(order.surcharge || 0) - Number(order.deposit || 0);
        const isOverdue = !order.returned && new Date(order.generalEndTime) < now;
        const cardTone = definition.key === "due"
          ? (isOverdue ? "red" : "green")
          : ["today", "tomorrow"].includes(definition.key)
            ? (order.alreadyPickup ? "green" : "yellow")
            : "";
        return {
          ...order,
          totalPaid,
          paymentDifference,
          cardTone,
          startLabel: formatBoardDateTime(order.generalStartTime),
          endLabel: formatBoardDateTime(order.generalEndTime),
          statusLabel: order.returned ? "Đã trả hàng" : order.alreadyPickup ? "Đã nhận hàng" : "Chưa nhận hàng",
          isOverdue,
          items: [
            ...(order.products || []).map((line) => ({
              label: [line.product?.code || "Sản phẩm đã xóa", line.product?.size].filter(Boolean).join(" · "),
              amount: line.amount || 1
            })),
            ...(order.accessories || []).map((line) => ({
              label: line.accessory?.name || line.accessory?.code || "Phụ kiện đã xóa", amount: line.amount || 1
            }))
          ]
        };
      })
    };
  }));

  const pageUrl = (key, page) => {
    const params = new URLSearchParams();
    for (const column of columns) {
      const value = column.key === key ? page : column.pagination.page;
      if (value > 1) params.set(`${column.key}Page`, value);
    }
    return `/dashboard${params.size ? `?${params}` : ""}#column-${key}`;
  };
  for (const column of columns) {
    column.prevUrl = column.pagination.page > 1 ? pageUrl(column.key, column.pagination.page - 1) : null;
    column.nextUrl = column.pagination.page < column.pagination.totalPages ? pageUrl(column.key, column.pagination.page + 1) : null;
  }

  return {
    title: "Bảng Kanban", columns,
    todayLabel: formatBoardDate(now), updatedAtLabel: formatBoardDateTime(now)
  };
};

module.exports = { getKanbanData };
