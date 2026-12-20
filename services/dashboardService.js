const Order = require("../models/Order");
const SaleEvent = require("../models/SaleEvent");
const orderKanbanService = require("./orderKanbanService");
const { getRentalBoardDates } = require("../utils/rentalBoardDates");
const { USER_ROLES } = require("../utils/constants");

const getDashboardData = async (user, query = {}) => {
  const now = new Date();
  const { today, tomorrow } = getRentalBoardDates(now);
  const canViewOrders = [USER_ROLES.ADMIN, USER_ROLES.STAFF].includes(user.role);
  const [createdTodayOrders, activeSaleEvents, board] = await Promise.all([
    Order.countDocuments({ createdAt: { $gte: today, $lt: tomorrow } }),
    SaleEvent.find({ status: "active" }).select("title description updatedAt").sort({ updatedAt: -1, createdAt: -1 }),
    canViewOrders ? orderKanbanService.getKanbanData(query, now) : Promise.resolve(null)
  ]);

  return { title: "Tổng quan", currentUser: user, activeSaleEvents, createdTodayOrders, board };
};

module.exports = { getDashboardData };
