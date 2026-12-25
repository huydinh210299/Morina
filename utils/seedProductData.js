const fs = require("fs");
const path = require("path");
const Product = require("../models/Product");

const PRICE_MULTIPLIER = 1000;
const DEFAULT_G_PRICE = 35;
const EXTENDED_G_PRICE = 35;
const IMAGE_LINK_CSV_PATH = path.join(__dirname, "..", "data", "image_link.csv");
const SIZE_CSV_PATH = path.join(__dirname, "..", "data", "size.csv");

const parseCsvLine = (line) => {
  const values = [];
  let current = "";
  let insideQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const nextChar = line[index + 1];

    if (char === "\"" && insideQuotes && nextChar === "\"") {
      current += "\"";
      index += 1;
      continue;
    }

    if (char === "\"") {
      insideQuotes = !insideQuotes;
      continue;
    }

    if (char === "," && !insideQuotes) {
      values.push(current);
      current = "";
      continue;
    }

    current += char;
  }

  values.push(current);
  return values;
};

const parseCsv = (content) => {
  const lines = content.replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean);

  if (!lines.length) {
    return [];
  }

  const headers = parseCsvLine(lines.shift()).map((header) => header.trim());

  return lines.map((line) => {
    const values = parseCsvLine(line);
    return headers.reduce((row, header, index) => {
      row[header] = values[index]?.trim() || "";
      return row;
    }, {});
  });
};

const getDriveFileId = (row) => {
  const directLink = row["Direct Image Link"] || "";
  const viewLink = row["View Link"] || "";
  const idFromQuery = directLink.match(/[?&]id=([^&]+)/)?.[1];
  const idFromPath = viewLink.match(/\/d\/([^/]+)/)?.[1] || directLink.match(/\/d\/([^/]+)/)?.[1];

  return idFromQuery || idFromPath || "";
};

const getDirectImageUrl = (row) => {
  const fileId = getDriveFileId(row);

  if (fileId) {
    const version = (row["Direct Image Link"] || "").match(/[?&]v=([A-Za-z0-9_-]{1,64})(?:&|$)/)?.[1];
    return `https://drive.google.com/thumbnail?id=${fileId}&sz=w1000${version ? `&v=${version}` : ""}`;
  }

  return row["Direct Image Link"] || "";
};

const getProductCodeFromImageRow = (row) => {
  const folderPath = row["Folder Path"] || "";
  const originalName = row["Original Name"] || "";
  const categoryCode = folderPath.split("/").pop()?.trim().toUpperCase();
  const ordinal = originalName.match(/^(\d+)/)?.[1];

  if (!categoryCode || !ordinal) {
    return "";
  }

  return `${categoryCode}${String(Number(ordinal)).padStart(2, "0")}`;
};

const getProductImageUrls = () => {
  if (!fs.existsSync(IMAGE_LINK_CSV_PATH)) {
    return new Map();
  }

  const rows = parseCsv(fs.readFileSync(IMAGE_LINK_CSV_PATH, "utf8"));
  const imageUrlByProductCode = new Map();

  for (const row of rows) {
    const productCode = getProductCodeFromImageRow(row);
    const imageUrl = getDirectImageUrl(row);

    if (productCode && imageUrl) {
      imageUrlByProductCode.set(productCode, imageUrl);
    }
  }

  return imageUrlByProductCode;
};

const getSizeByProductCode = () => {
  if (!fs.existsSync(SIZE_CSV_PATH)) {
    return new Map();
  }

  const sizeByProductCode = new Map();

  for (const row of parseCsv(fs.readFileSync(SIZE_CSV_PATH, "utf8"))) {
    const productCode = (row.ma || "").trim().toUpperCase();
    const size = (row.size || "").trim();

    if (productCode && size) {
      sizeByProductCode.set(productCode, size);
    }
  }

  return sizeByProductCode;
};

const buildProducts = (categoryCode, prefix, fullDayPrices, sixHPrices = fullDayPrices, startOrdinal = 1) =>
  fullDayPrices.map((fullDayPrice, index) => ({
    code: `${prefix}${String(index + startOrdinal).padStart(2, "0")}`,
    categoryCode,
    fullDayPrice: fullDayPrice * PRICE_MULTIPLIER,
    sixHPrice: sixHPrices[index] * PRICE_MULTIPLIER,
    note: categoryCode === "G" ? "Thuê cùng váy 25k" : ""
  }));

const DEFAULT_PRODUCTS = [
  ...buildProducts("SX", "SX", [100, 120, 120, 100, 100, 100, 100, 100, 120, 100, 150, 120, 120, 100, 120, 120, 120], [80, 95, 95, 80, 80, 80, 80, 80, 95, 80, 125, 95, 95, 80, 95, 95, 95]),
  ...buildProducts("CB", "CB", [90, 90, 115, 95, 90, 95, 95, 95, 90, 90, 90, 95, 90, 90], [70, 70, 79, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70]),
  ...buildProducts("AL", "AL", [100, 100, 100, 90, 99, 105, 110, 110, 105, 110, 100, 110, 110, 110, 110, 110, 110, 110, 110, 110, 110, 110, 110, 110], [80, 80, 80, 70, 75, 80, 85, 85, 80, 85, 80, 85, 85, 85, 85, 85, 85, 85, 85, 85, 85, 85, 85, 85]),
  ...buildProducts("AD", "AD", [110, 110, 95, 115, 135, 100, 120, 90, 90, 115, 115, 115, 115, 115, 100, 95, 115, 115, 115, 115, 115, 115, 115, 115, 140, 135, 135, 135, 135, 90, 90, 90, 90, 90, 180, 135, 135, 135, 180, 180, 125, 140, 90, 110, 110, 95, 120, 170, 110, 120, 115, 180, 120, 170, 120, 115, 120, 230, 120, 115, 120, 120, 140, 120, 115, 115, 115], [79, 79, 70, 90, 105, 80, 95, 70, 70, 90, 90, 90, 90, 90, 80, 70, 90, 90, 90, 90, 90, 90, 90, 90, 110, 105, 105, 105, 105, 70, 70, 70, 70, 70, 150, 105, 105, 105, 145, 145, 100, 115, 70, 85, 85, 70, 95, 140, 85, 95, 90, 150, 95, 140, 95, 90, 95, 190, 95, 90, 95, 100, 110, 95, 90, 90, 90]),
  ...buildProducts("VD", "VD", [110, 130, 100, 95, 90, 120, 120, 120, 95, 120, 100, 90, 99, 99, 99, 99, 99, 120, 99, 120, 120, 110, 120, 130, 120, 120, 90, 90, 90, 120, 90, 120, 90, 120, 150, 90, 100, 95, 90, 90, 95, 95, 100, 90, 120, 90, 120, 90, 120, 120, 90, 115, 90, 95, 115, 95, 95, 110, 95, 110, 110, 110, 110, 150, 120, 120, 110, 110, 120, 110, 120, 110, 110, 120, 115, 95, 150, 130, 150, 120, 140, 140, 140, 250, 180, 250, 130, 125], [79, 100, 80, 70, 70, 95, 95, 95, 70, 95, 80, 70, 75, 75, 70, 75, 75, 95, 75, 95, 85, 85, 95, 100, 95, 95, 70, 70, 70, 95, 70, 95, 70, 95, 115, 70, 70, 70, 70, 70, 70, 70, 75, 70, 95, 70, 95, 70, 95, 95, 70, 90, 70, 70, 90, 70, 70, 85, 70, 85, 85, 85, 85, 115, 95, 95, 85, 85, 95, 85, 95, 85, 85, 95, 90, 70, 120, 100, 120, 95, 110, 110, 110, 175, 135, 175, 100, 100]),
  ...buildProducts("VN", "VN", [85, 95, 99, 85, 99, 95, 95, 90, 95, 90, 85, 90, 95, 99, 95, 90, 85, 85, 90, 99, 90, 90, 95, 90, 99, 95, 95, 95, 95, 90, 95, 110, 95, 95, 95, 90, 140, 140, 150, 140], [65, 70, 75, 65, 75, 70, 70, 70, 70, 70, 65, 70, 70, 75, 70, 70, 65, 65, 70, 75, 70, 70, 70, 70, 75, 70, 70, 70, 70, 70, 70, 85, 70, 70, 70, 70, 105, 105, 110, 105]),
  ...buildProducts("HN", "HN", [90, 90, 90, 90, 90, 90, 90, 90, 90, 90, 90, 90, 90, 90, 90, 90, 110, 115, 110, 90], [70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 80, 85, 80, 70]),
  ...buildProducts("ĐN", "ĐN", [99, 90, 90, 90, 90, 90, 99, 90, 95, 90, 90], [75, 70, 70, 70, 70, 70, 75, 70, 70, 70, 70]),
  ...buildProducts("T", "T", [20, 30, 25, 30, 30, 30, 20, 30, 25, 20, 25, 15, 15, 15, 10, 10, 25, 25, 25]),
  ...buildProducts("G", "G", Array(35).fill(DEFAULT_G_PRICE)),
  ...buildProducts("M", "M", [25, 30, 25, 25, 25, 25]),
  ...buildProducts("H", "H", [35, 35, 40]),
  ...buildProducts("N", "N", Array(7).fill(30), Array(7).fill(20)),
  ...buildProducts("Q", "Q", Array(38).fill(0)),
  ...buildProducts("Q", "Q", Array(32).fill(0), undefined, 47),
  ...buildProducts("AD", "AD", [140, 150, 135, 135, 135], [110, 130, 105, 105, 105], 68),
  ...buildProducts("AD", "AD", [180, 145, 135, 120, 120, 170], [145, 120, 110, 95, 95, 140], 73)
];

const sizeByProductCode = getSizeByProductCode();

for (const product of DEFAULT_PRODUCTS) {
  product.size = sizeByProductCode.get(product.code) || "";
}

const seedProductData = async (userId, categories) => {
  const categoriesByCode = new Map(categories.map((category) => [category.code, category._id]));
  const imageUrlByProductCode = getProductImageUrls();

  for (const product of DEFAULT_PRODUCTS) {
    const category = categoriesByCode.get(product.categoryCode);

    if (!category) {
      throw new Error(`Không tìm thấy danh mục ${product.categoryCode} cho sản phẩm ${product.code}.`);
    }

    const insertFields = {
      code: product.code,
      category,
      createdBy: userId
    };

    const update = {
      $setOnInsert: insertFields,
      $set: {
        fullDayPrice: product.fullDayPrice,
        sixHPrice: product.sixHPrice,
        updatedBy: userId
      }
    };
    if (product.categoryCode === "G" || product.categoryCode === "N") {
      update.$set = {
        ...update.$set,
        note: product.categoryCode === "N" ? "Thuê lẻ 50k" : product.note
      };
    }

    update.$set = {
      ...update.$set,
      size: product.size
    };

    update.$unset = { eightHPrice: "", fiveHPrice: "" };
    await Product.updateOne({ code: product.code }, update, { upsert: true });
  }

  const imageUpdateOperations = [...imageUrlByProductCode].map(([productCode, imageUrl]) => ({
    updateOne: {
      filter: { code: productCode },
      update: { $set: { imageUrl } }
    }
  }));

  if (imageUpdateOperations.length) {
    await Product.bulkWrite(imageUpdateOperations, { ordered: false });
  }
};

module.exports = {
  DEFAULT_PRODUCTS,
  getSizeByProductCode,
  seedProductData
};
