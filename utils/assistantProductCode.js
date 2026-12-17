const fold = (value) => String(value || "").normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase();

// Các cách đọc mã thường gặp trong bản chép lời giọng nói tiếng Việt và tiếng Anh.
const spokenCodes = {
  AD: ["a đê", "a de", "ây đê", "ây đi", "ay di"],
  AL: ["a eo", "ây eo", "ây el"],
  CB: ["xê bê", "xê bi", "si bi"],
  G: ["giê", "gi"],
  H: ["hát", "ếch"],
  HN: ["hát en", "ếch en"],
  M: ["em"],
  N: ["en", "nờ"],
  Q: ["quy", "kiu"],
  SX: ["ét ích", "sờ ích", "es ex"],
  T: ["tê", "ti"],
  VD: ["vê đê", "vi đi"],
  VN: ["vê en", "vi en"],
  ĐN: ["đê en", "đi en"]
};

const compactText = (value) => fold(value).replace(/[^a-z0-9]/g, "");
const words = (value) => fold(value).match(/[a-z0-9]+/g) || [];

const normalizeProductCode = (parsed, categories) => {
  const categoryList = categories.filter((category) => category.code);
  const knownCode = (value) => {
    const candidate = compactText(value);
    if (!candidate) return "";
    const exact = categoryList.filter((category) =>
      compactText(category.code) === candidate ||
      compactText(category.description) === candidate ||
      spokenCodes[category.code]?.some((alias) => compactText(alias) === candidate));
    if (exact.length) return exact.length === 1 ? exact[0].code : "";

    const inputWords = words(value);
    if (inputWords.length < 2) return "";
    const partial = categoryList.filter((category) => {
      const categoryWords = words(category.description);
      return categoryWords.some((_, index) =>
        inputWords.every((word, offset) => categoryWords[index + offset] === word));
    });
    return partial.length === 1 ? partial[0].code : "";
  };
  const categoryCode = knownCode(parsed.categoryCode);
  const number = String(parsed.productNumber ?? "").trim();
  const structuredCode = categoryCode && /^\d{1,4}$/.test(number) && Number(number) > 0
    ? `${categoryCode}${number.padStart(2, "0")}` : "";

  const raw = typeof parsed.productCode === "string" ? parsed.productCode.trim() : "";
  const match = raw.match(/^(.*?)(\d{1,4})\s*$/);
  if (match && Number(match[2]) > 0) {
    const rawCategoryCode = knownCode(match[1]);
    if (rawCategoryCode) {
      const rawCode = `${rawCategoryCode}${match[2].padStart(2, "0")}`;
      if (structuredCode && structuredCode !== rawCode) return { code: "", ambiguous: true };
      return { code: structuredCode || rawCode, categoryCode: rawCategoryCode };
    }
  }
  if (structuredCode) return { code: structuredCode, categoryCode };
  const namedCategory = knownCode(raw);
  return { code: "", categoryCode: categoryCode || namedCategory || "" };
};

module.exports = { normalizeProductCode };
