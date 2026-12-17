const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeProductCode } = require("../utils/assistantProductCode");

const categories = [
  { code: "AD", description: "Áo dài" },
  { code: "AL", description: "Áo lụa" },
  { code: "CB", description: "Chấm bi" },
  { code: "G", description: "Giày" },
  { code: "H", description: "Hoa" },
  { code: "HN", description: "Hoa nhí" },
  { code: "M", description: "Mũ" },
  { code: "N", description: "Nón" },
  { code: "Q", description: "Quần" },
  { code: "SX", description: "Sườn xám" },
  { code: "T", description: "Túi" },
  { code: "VD", description: "Váy dài" },
  { code: "VN", description: "Váy ngắn" },
  { code: "ĐN", description: "Váy đen ngắn" }
];

test("nhận tên đầy đủ của mọi danh mục hiện có", () => {
  for (const { code, description } of categories) {
    assert.deepEqual(normalizeProductCode({ productCode: `${description} 3` }, categories), {
      code: `${code}03`, categoryCode: code
    });
  }
});

test("nhận tên rút gọn, không dấu và cách đọc mã", () => {
  for (const productCode of ["đen ngắn 3", "den ngan 3", "váy đen 3", "đê en 3", "ĐN03"]) {
    assert.deepEqual(normalizeProductCode({ productCode }, categories), {
      code: "ĐN03", categoryCode: "ĐN"
    });
  }
  assert.deepEqual(normalizeProductCode({ categoryCode: "đen ngắn", productNumber: 3 }, categories), {
    code: "ĐN03", categoryCode: "ĐN"
  });
});

test("không tự chọn khi tên rút gọn khớp nhiều danh mục", () => {
  const overlapping = [...categories, { code: "TN", description: "Túi đen ngắn" }];
  assert.deepEqual(normalizeProductCode({ categoryCode: "đen ngắn", productNumber: 3 }, overlapping), {
    code: "", categoryCode: ""
  });
  assert.deepEqual(normalizeProductCode({ productCode: "ngắn 3" }, categories), {
    code: "", categoryCode: ""
  });
});

test("báo mơ hồ khi hai trường mã chỉ hai sản phẩm khác nhau", () => {
  assert.deepEqual(normalizeProductCode({ categoryCode: "Váy ngắn", productNumber: 3, productCode: "đen ngắn 3" }, categories), {
    code: "", ambiguous: true
  });
});
