const Product = require("../models/Product");
const Category = require("../models/Category");
const Order = require("../models/Order");
const mongoose = require("mongoose");
const { setCreateAuditFields, setUpdateAuditFields } = require("../utils/audit");
const { getCachedImageUrl } = require("../utils/imageProxy");
const { PRODUCT_SIZES } = require("../utils/constants");

const PAGE_SIZE = 10;
const IMAGE_PAGE_SIZE = 24;

const getCategories = () => Category.find().sort({ code: 1 });

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const normalizeFilterValue = (value) => (typeof value === "string" ? value.trim() : "");
const normalizeSizeFilter = (value) => {
  const normalizedSize = normalizeFilterValue(value).toUpperCase();
  return PRODUCT_SIZES.includes(normalizedSize) ? normalizedSize : "";
};

const findProductOrFail = async (id) => {
  const product = await Product.findById(id);

  if (!product) {
    const error = new Error("Không tìm thấy sản phẩm.");
    error.statusCode = 404;
    throw error;
  }

  return product;
};

const getIndexData = async (query = {}, { archived = false } = {}) => {
  const requestedPage = Math.max(parseInt(query.page, 10) || 1, 1);
  const filters = {
    category: normalizeFilterValue(query.category),
    productCode: normalizeFilterValue(query.productCode),
    size: normalizeSizeFilter(query.size),
    rentSort: ["asc", "desc"].includes(query.rentSort) ? query.rentSort : ""
  };
  const conditions = {
    isDeleted: archived
  };

  if (filters.category) {
    if (!mongoose.Types.ObjectId.isValid(filters.category)) {
      return {
        title: archived ? "Sản phẩm lưu trữ" : "Sản phẩm",
        archived,
        products: [],
        categories: await getCategories(),
        sizes: PRODUCT_SIZES,
        filters,
        pagination: {
          currentPage: 1,
          totalPages: 1,
          totalItems: 0,
          pageSize: PAGE_SIZE,
          hasPrev: false,
          hasNext: false,
          prevPage: 0,
          nextPage: 2
        }
      };
    }

    conditions.category = filters.category;
  }

  if (filters.productCode) {
    conditions.code = {
      $regex: escapeRegex(filters.productCode),
      $options: "i"
    };
  }

  if (filters.size) {
    conditions.size = {
      $regex: `^${escapeRegex(filters.size)}$`,
      $options: "i"
    };
  }

  const [categories, totalItems] = await Promise.all([
    getCategories(),
    Product.countDocuments(conditions)
  ]);

  const totalPages = Math.max(Math.ceil(totalItems / PAGE_SIZE), 1);
  const currentPage = Math.min(requestedPage, totalPages);
  let products;

  if (filters.rentSort) {
    const aggregateConditions = { ...conditions };
    if (filters.category) {
      aggregateConditions.category = new mongoose.Types.ObjectId(filters.category);
    }

    products = await Product.aggregate([
      { $match: aggregateConditions },
      {
        $lookup: {
          from: Order.collection.name,
          localField: "_id",
          foreignField: "products.product",
          let: { productId: "$_id" },
          pipeline: [
            { $unwind: "$products" },
            { $match: { $expr: { $eq: ["$products.product", "$$productId"] } } },
            { $count: "count" }
          ],
          as: "rentalStats"
        }
      },
      { $addFields: { rentCount: { $ifNull: [{ $arrayElemAt: ["$rentalStats.count", 0] }, 0] } } },
      { $sort: { rentCount: filters.rentSort === "asc" ? 1 : -1, code: 1, _id: 1 } },
      { $skip: (currentPage - 1) * PAGE_SIZE },
      { $limit: PAGE_SIZE },
      { $project: { rentalStats: 0 } }
    ]);
    await Product.populate(products, { path: "category" });
  } else {
    products = await Product.find(conditions)
      .populate("category")
      .sort({ code: 1 })
      .skip((currentPage - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean();
  }

  const productIds = products.map((product) => product._id);
  const rentCounts = !filters.rentSort && productIds.length
    ? await Order.aggregate([
        { $unwind: "$products" },
        { $match: { "products.product": { $in: productIds } } },
        { $group: { _id: "$products.product", count: { $sum: 1 } } }
      ])
    : [];
  const rentCountByProductId = new Map(
    rentCounts.map((item) => [item._id.toString(), item.count])
  );
  const schedules = archived ? new Map() : await getRentalSchedulesByProduct(products, new Date());
  const productsWithRentCount = products.map((product) => ({
    ...product,
    displayImageUrl: getCachedImageUrl(product.imageUrl),
    rentSchedule: schedules.get(String(product._id)) || [],
    rentCount: product.rentCount ?? rentCountByProductId.get(product._id.toString()) ?? 0
  }));

  return {
    title: archived ? "Sản phẩm lưu trữ" : "Sản phẩm",
    archived,
    products: productsWithRentCount,
    categories,
    sizes: PRODUCT_SIZES,
    filters,
    pagination: {
      currentPage,
      totalPages,
      totalItems,
      pageSize: PAGE_SIZE,
      hasPrev: currentPage > 1,
      hasNext: currentPage < totalPages,
      prevPage: currentPage - 1,
      nextPage: currentPage + 1
    }
  };
};

const getArchivedIndexData = (query = {}) => getIndexData(query, { archived: true });

const getArchivedShowData = async (id) => {
  const product = mongoose.Types.ObjectId.isValid(id)
    ? await Product.findOne({ _id: id, isDeleted: true }).populate("category").lean()
    : null;
  if (!product) {
    const error = new Error("Không tìm thấy sản phẩm lưu trữ.");
    error.statusCode = 404;
    throw error;
  }
  return { title: `Sản phẩm lưu trữ ${product.code}`, product, displayImageUrl: getCachedImageUrl(product.imageUrl) };
};

const getRentalSchedulesByProduct = async (products, now) => {
  const schedules = new Map(products.map((product) => [String(product._id), []]));
  if (!products.length) return schedules;

  const orders = await Order.find({
    returned: false,
    products: { $elemMatch: { product: { $in: products.map((product) => product._id) } } }
  }).select("customerName phone products").lean();

  for (const order of orders) {
    for (const item of order.products) {
      const schedule = schedules.get(String(item.product));
      if (!schedule) continue;

      schedule.push({
        orderId: order._id,
        orderCode: String(order._id).slice(-6).toUpperCase(),
        customerName: order.customerName,
        phone: order.phone,
        startTime: item.startTime,
        endTime: item.endTime,
        isCurrent: new Date(item.startTime) <= now && new Date(item.endTime) >= now,
        isOverdue: new Date(item.endTime) < now
      });
    }
  }

  for (const schedule of schedules.values()) {
    schedule.sort((left, right) => new Date(left.startTime) - new Date(right.startTime));
  }
  return schedules;
};

const getImageIndexData = async (query = {}, { scheduledOnly = false } = {}) => {
  const now = new Date();
  const title = scheduledOnly ? "Mẫu có lịch thuê" : "Hình ảnh sản phẩm";
  const gallery = {
    path: scheduledOnly ? "/products/rental-images" : "/products/images",
    activeTab: scheduledOnly ? "rental-images" : "product-images",
    showRentSchedule: scheduledOnly,
    description: scheduledOnly
      ? "Xem ảnh các mẫu quá hạn trả, đang trong lịch thuê hoặc có lịch thuê sắp tới, kèm đơn hàng chưa trả và khung giờ thuê."
      : "Xem mã sản phẩm và ảnh từ Google Drive.",
    emptyMessage: scheduledOnly
      ? "Không có mẫu nào quá hạn trả, đang trong lịch thuê hoặc có lịch thuê sắp tới phù hợp với bộ lọc."
      : "Không có sản phẩm phù hợp với bộ lọc hiện tại."
  };
  const requestedPage = Math.max(parseInt(query.page, 10) || 1, 1);
  const filters = {
    category: normalizeFilterValue(query.category),
    productCode: normalizeFilterValue(query.productCode),
    size: normalizeSizeFilter(query.size)
  };
  const conditions = {
    isDeleted: false
  };

  if (filters.category) {
    if (!mongoose.Types.ObjectId.isValid(filters.category)) {
      return {
        title,
        gallery,
        products: [],
        categories: await getCategories(),
        sizes: PRODUCT_SIZES,
        filters,
        pagination: {
          currentPage: 1,
          totalPages: 1,
          totalItems: 0,
          pageSize: IMAGE_PAGE_SIZE,
          hasPrev: false,
          hasNext: false,
          prevPage: 0,
          nextPage: 2
        }
      };
    }

    conditions.category = filters.category;
  }

  if (filters.productCode) {
    conditions.code = {
      $regex: escapeRegex(filters.productCode),
      $options: "i"
    };
  }

  if (filters.size) {
    conditions.size = {
      $regex: `^${escapeRegex(filters.size)}$`,
      $options: "i"
    };
  }

  if (scheduledOnly) {
    const scheduledProducts = await Order.aggregate([
      { $match: { returned: false } },
      { $unwind: "$products" },
      { $match: { "products.product": { $ne: null } } },
      { $group: { _id: "$products.product" } }
    ]);
    conditions._id = { $in: scheduledProducts.map((item) => item._id) };
  }

  const [categories, totalItems] = await Promise.all([
    getCategories(),
    Product.countDocuments(conditions)
  ]);

  const totalPages = Math.max(Math.ceil(totalItems / IMAGE_PAGE_SIZE), 1);
  const currentPage = Math.min(requestedPage, totalPages);
  const products = await Product.find(conditions)
    .populate("category")
    .sort({ code: 1 })
    .skip((currentPage - 1) * IMAGE_PAGE_SIZE)
    .limit(IMAGE_PAGE_SIZE)
    .lean();
  const schedules = scheduledOnly ? await getRentalSchedulesByProduct(products, now) : new Map();
  const rentCounts = !scheduledOnly && products.length
    ? await Order.aggregate([
        { $unwind: "$products" },
        { $match: { "products.product": { $in: products.map((product) => product._id) } } },
        { $group: { _id: "$products.product", count: { $sum: 1 } } }
      ])
    : [];
  const rentCountByProductId = new Map(rentCounts.map((item) => [String(item._id), item.count]));
  const productsWithDisplayImages = products.map((product) => ({
    ...product,
    displayImageUrl: getCachedImageUrl(product.imageUrl),
    ...(scheduledOnly ? { rentSchedule: schedules.get(String(product._id)) } : { rentCount: rentCountByProductId.get(String(product._id)) ?? 0 })
  }));

  return {
    title,
    gallery,
    products: productsWithDisplayImages,
    categories,
    sizes: PRODUCT_SIZES,
    filters,
    pagination: {
      currentPage,
      totalPages,
      totalItems,
      pageSize: IMAGE_PAGE_SIZE,
      hasPrev: currentPage > 1,
      hasNext: currentPage < totalPages,
      prevPage: currentPage - 1,
      nextPage: currentPage + 1
    }
  };
};

const getRentalImageIndexData = (query = {}) => getImageIndexData(query, { scheduledOnly: true });

const getCreateData = async () => ({
  title: "Tạo sản phẩm",
  product: null,
  categories: await getCategories(),
  formAction: "/products",
  formMethod: "POST"
});

const createProduct = async ({ validatedBody, user }) => {
  await Product.create(setCreateAuditFields(validatedBody, user));

  return {
    successMessage: "Tạo sản phẩm thành công.",
    redirectTo: "/products"
  };
};

const getEditData = async (id) => {
  const [product, categories] = await Promise.all([findProductOrFail(id), getCategories()]);

  return {
    title: "Chỉnh sửa sản phẩm",
    product,
    categories,
    formAction: `/products/${product._id}?_method=PUT`,
    formMethod: "POST"
  };
};

const getProductRentSchedule = async (product) => {
  const orders = await Order.find({
    returned: false,
    "products.product": product._id
  })
    .sort({ generalStartTime: 1 })
    .select("customerName phone generalStartTime generalEndTime products");

  return orders
    .flatMap((order) =>
      order.products
        .filter((item) => item.product && item.product.toString() === product._id.toString())
        .map((item) => ({
          orderId: order._id,
          orderCode: order._id.toString(),
          customerName: order.customerName,
          phone: order.phone,
          startTime: item.startTime,
          endTime: item.endTime,
          generalStartTime: order.generalStartTime,
          generalEndTime: order.generalEndTime
        }))
    )
    .sort((left, right) => new Date(left.startTime) - new Date(right.startTime));
};

const getRentScheduleStats = (rentSchedule) => {
  const now = new Date();

  return {
    currentRentCount: rentSchedule.filter(
      (item) => new Date(item.startTime) <= now && new Date(item.endTime) >= now
    ).length,
    upcomingRentCount: rentSchedule.filter((item) => new Date(item.startTime) > now).length
  };
};

const getShowData = async (id) => {
  const product = await Product.findById(id).populate("category");

  if (!product || product.isDeleted) {
    const error = new Error("Không tìm thấy sản phẩm.");
    error.statusCode = 404;
    throw error;
  }

  const rentSchedule = await getProductRentSchedule(product);
  const { currentRentCount, upcomingRentCount } = getRentScheduleStats(rentSchedule);

  return {
    title: `Sản phẩm ${product.code}`,
    product,
    rentSchedule,
    currentRentCount,
    upcomingRentCount
  };
};

const getScheduleData = async (id) => {
  const product = await Product.findById(id).populate("category");

  if (!product || product.isDeleted) {
    const error = new Error("Không tìm thấy sản phẩm.");
    error.statusCode = 404;
    throw error;
  }

  const rentSchedule = await getProductRentSchedule(product);
  const { currentRentCount, upcomingRentCount } = getRentScheduleStats(rentSchedule);

  return {
    title: `Lịch thuê ${product.code}`,
    product,
    rentSchedule,
    currentRentCount,
    upcomingRentCount
  };
};

const updateProduct = async ({ id, validatedBody, user }) => {
  await findProductOrFail(id);
  await Product.findByIdAndUpdate(id, setUpdateAuditFields(validatedBody, user), {
    runValidators: true
  });

  return {
    successMessage: "Cập nhật sản phẩm thành công.",
    redirectTo: "/products"
  };
};

const archiveProduct = async ({ id, user }) => {
  await findProductOrFail(id);
  await Product.findByIdAndUpdate(id, setUpdateAuditFields({ isDeleted: true }, user));

  return {
    successMessage: "Lưu trữ sản phẩm thành công.",
    redirectTo: "/products"
  };
};

module.exports = {
  getIndexData,
  getArchivedIndexData,
  getArchivedShowData,
  getImageIndexData,
  getRentalImageIndexData,
  getCreateData,
  createProduct,
  getEditData,
  getShowData,
  getScheduleData,
  updateProduct,
  archiveProduct
};
