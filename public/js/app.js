const currencyFormatter = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
  maximumFractionDigits: 0
});

const toNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const normalizeCode = (value) => `${value || ""}`.trim().toUpperCase();

// Blur before the browser steps a focused number input, while allowing page scrolling.
document.addEventListener("wheel", (event) => {
  const input = event.target;

  if (input instanceof HTMLInputElement && input.type === "number" && document.activeElement === input) {
    input.blur();
  }
}, { capture: true, passive: true });

const orderForm = document.querySelector("form[data-conflict-check-url]");
const orderFormDataNode = document.getElementById("order-form-data");
const orderFormData = orderFormDataNode ? JSON.parse(orderFormDataNode.textContent) : { products: [], accessories: [] };

const productByCode = new Map(orderFormData.products.map((product) => [normalizeCode(product.code), product]));
const productById = new Map(orderFormData.products.map((product) => [product.id, product]));
const accessoryById = new Map(orderFormData.accessories.map((accessory) => [accessory.id, accessory]));

const normalizeSearch = (value) => `${value || ""}`.trim().toLowerCase();
const getSearchItems = (type) => (type === "product" ? orderFormData.products : orderFormData.accessories);
const getSearchItemById = (type, id) => (type === "product" ? productById.get(id) : accessoryById.get(id));
const getSearchItemPrice = (type, item) => (type === "product" ? item?.fullDayPrice : item?.price);
const formatSearchItemPrices = (type, item) => {
  if (type !== "product") {
    return currencyFormatter.format(getSearchItemPrice(type, item) || 0);
  }

  return [
    `Cả ngày: ${currencyFormatter.format(item?.fullDayPrice || 0)}`,
    `6h: ${currencyFormatter.format(item?.sixHPrice || 0)}`
  ].join(" | ");
};
const findExactSearchItem = (type, value) => {
  const normalizedValue = normalizeSearch(value);
  return getSearchItems(type).find(
    (item) => normalizeSearch(item.label) === normalizedValue || normalizeSearch(item.code) === normalizedValue
  );
};
const escapeHtml = (value) =>
  `${value || ""}`
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const productImageModal = document.querySelector("[data-product-image-modal]");
const productImageModalImg = productImageModal?.querySelector("[data-product-image-modal-img]");
const productImageModalEmpty = productImageModal?.querySelector("[data-product-image-modal-empty]");
const productImageModalCode = productImageModal?.querySelector("[data-product-image-modal-code]");
const productImageModalCategory = productImageModal?.querySelector("[data-product-image-modal-category]");
const productImageModalSize = productImageModal?.querySelector("[data-product-image-modal-size]");
const productImageModalDetail = productImageModal?.querySelector("[data-product-image-modal-detail]");
const accessoryImageModal = document.querySelector("[data-accessory-image-modal]");
const accessoryImageModalImg = accessoryImageModal?.querySelector("[data-accessory-image-modal-img]");
const accessoryImageModalTitle = accessoryImageModal?.querySelector("[data-accessory-image-modal-title]");
const accessoryImageModalDetail = accessoryImageModal?.querySelector("[data-accessory-image-modal-detail]");
const addOrderProductModal = document.querySelector("[data-add-order-product-modal]");
const addOrderProductForm = document.querySelector("[data-add-order-product-form]");
const addOrderProductsContainer = document.getElementById("add-order-products-container");
const addOrderProductRowTemplate = document.getElementById("add-order-product-row-template");
const addOrderAccessoryModal = document.querySelector("[data-add-order-accessory-modal]");
const addOrderAccessoryForm = document.querySelector("[data-add-order-accessory-form]");
const addOrderAccessoriesContainer = document.getElementById("add-order-accessories-container");
const addOrderAccessoryRowTemplate = document.getElementById("add-order-accessory-row-template");
const openPickupModal = () => {
  const pickupModal = document.querySelector("[data-pickup-modal]");
  const pickupForm = pickupModal?.querySelector("[data-pickup-form]");
  const pickupStartInput = pickupForm?.querySelector('input[name="generalStartTime"]');
  const pickupEndInput = pickupForm?.querySelector('input[name="generalEndTime"]');
  const pickupError = pickupForm?.querySelector("[data-pickup-error]");
  if (!pickupModal || pickupModal.open) {
    return;
  }

  const { originalStart, originalEnd } = pickupModal.dataset;
  const sameDay = originalStart.slice(0, 10) === originalEnd.slice(0, 10);
  const now = new Date();
  const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  pickupStartInput.value = sameDay ? originalStart : `${originalStart.slice(0, 10)}T${currentTime}`;
  pickupEndInput.value = sameDay ? originalEnd : `${originalEnd.slice(0, 10)}T${currentTime}`;
  pickupError.classList.add("hidden");
  pickupModal.showModal();
};

document.addEventListener("submit", (event) => {
  const pickupForm = event.target.closest("[data-pickup-form]");
  if (!pickupForm) return;
  const pickupStartInput = pickupForm.querySelector('input[name="generalStartTime"]');
  const pickupEndInput = pickupForm.querySelector('input[name="generalEndTime"]');
  const pickupError = pickupForm.querySelector("[data-pickup-error]");
  if (pickupEndInput.value >= pickupStartInput.value) {
    return;
  }

  event.preventDefault();
  pickupError.textContent = "Ngày giờ trả hàng phải sau hoặc bằng ngày giờ lấy hàng.";
  pickupError.classList.remove("hidden");
  pickupEndInput.focus();
});

const addOrderProductRow = () => {
  if (!addOrderProductsContainer || !addOrderProductRowTemplate) {
    return;
  }

  addOrderProductsContainer.insertAdjacentHTML("beforeend", addOrderProductRowTemplate.innerHTML.trim());
};

const resetAddOrderProductForm = () => {
  if (!addOrderProductForm) {
    return;
  }

  addOrderProductForm.reset();
  if (addOrderProductsContainer) {
    addOrderProductsContainer.innerHTML = "";
    addOrderProductRow();
  }
  const totalInput = addOrderProductForm.querySelector("[data-add-order-product-total]");

  if (totalInput) {
    totalInput.value = "";
    totalInput.dataset.autoCalculated = "true";
  }
};

const updateAddOrderProductTotal = ({ force = false } = {}) => {
  if (!addOrderProductForm) {
    return;
  }

  const totalInput = addOrderProductForm.querySelector("[data-add-order-product-total]");
  const currentAmount = toNumber(addOrderProductForm.dataset.currentOrderAmount);
  const addedAmount = Array.from(addOrderProductForm.querySelectorAll("[data-add-order-product-price]")).reduce(
    (sum, input) => sum + toNumber(input.value),
    0
  );

  if (!totalInput || (!force && totalInput.dataset.autoCalculated === "false")) {
    return;
  }

  totalInput.value = addedAmount > 0 ? currentAmount + addedAmount : "";
  totalInput.dataset.autoCalculated = "true";
};

const closeAddOrderProductModal = () => {
  if (addOrderProductModal?.open) {
    addOrderProductModal.close();
  }
};

const openAddOrderProductModal = () => {
  if (addOrderProductModal && !addOrderProductModal.open) {
    resetAddOrderProductForm();
    addOrderProductModal.showModal();
    addOrderProductForm?.querySelector("[data-add-order-product-code]")?.focus();
  }
};

addOrderProductModal?.addEventListener("close", resetAddOrderProductForm);

const addOrderAccessoryRow = () => {
  if (!addOrderAccessoriesContainer || !addOrderAccessoryRowTemplate) {
    return;
  }

  addOrderAccessoriesContainer.insertAdjacentHTML("beforeend", addOrderAccessoryRowTemplate.innerHTML.trim());
};

const resetAddOrderAccessoryForm = () => {
  if (!addOrderAccessoryForm) {
    return;
  }

  addOrderAccessoryForm.reset();
  if (addOrderAccessoriesContainer) {
    addOrderAccessoriesContainer.innerHTML = "";
    addOrderAccessoryRow();
  }
  const totalInput = addOrderAccessoryForm.querySelector("[data-add-order-accessory-total]");

  if (totalInput) {
    totalInput.value = "";
    totalInput.dataset.autoCalculated = "true";
  }
};

const updateAddOrderAccessoryTotal = ({ force = false } = {}) => {
  if (!addOrderAccessoryForm) {
    return;
  }

  const totalInput = addOrderAccessoryForm.querySelector("[data-add-order-accessory-total]");
  const currentAmount = toNumber(addOrderAccessoryForm.dataset.currentOrderAmount);
  const addedAmount = Array.from(addOrderAccessoryForm.querySelectorAll("[data-add-order-accessory-price]")).reduce(
    (sum, input) => sum + toNumber(input.value),
    0
  );

  if (!totalInput || (!force && totalInput.dataset.autoCalculated === "false")) {
    return;
  }

  totalInput.value = currentAmount + addedAmount;
};

const closeAddOrderAccessoryModal = () => {
  if (addOrderAccessoryModal?.open) {
    addOrderAccessoryModal.close();
  }
};

const openAddOrderAccessoryModal = () => {
  if (addOrderAccessoryModal && !addOrderAccessoryModal.open) {
    resetAddOrderAccessoryForm();
    addOrderAccessoryModal.showModal();
    addOrderAccessoryForm?.querySelector("[data-add-order-accessory-code]")?.focus();
  }
};

addOrderAccessoryModal?.addEventListener("close", resetAddOrderAccessoryForm);

const closeProductImageModal = () => {
  if (!productImageModal) {
    return;
  }

  productImageModal.classList.add("hidden");
  productImageModal.classList.remove("flex");
  productImageModal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("overflow-hidden");

  if (productImageModalImg) {
    productImageModalImg.src = "";
    productImageModalImg.alt = "";
  }
};

const openProductImageModal = (trigger) => {
  if (!productImageModal || !trigger) {
    return;
  }

  const imageUrl = trigger.dataset.productImageUrl || "";
  const productCode = trigger.dataset.productCode || "";
  const categoryCode = trigger.dataset.productCategory || "";
  const productSize = trigger.dataset.productSize || "";
  const detailUrl = trigger.dataset.productDetailUrl || "#";
  const scheduleContainer = productImageModal.querySelector("[data-product-image-modal-schedule]");
  if (scheduleContainer) {
    const scheduleTemplate = document.getElementById(trigger.dataset.productScheduleTemplate || "");
    scheduleContainer.innerHTML = scheduleTemplate?.innerHTML || "";
    scheduleContainer.hidden = !scheduleContainer.textContent.trim();
    scheduleContainer.parentElement.scrollTop = 0;
  }

  if (productImageModalCode) {
    productImageModalCode.textContent = productCode;
  }

  if (productImageModalCategory) {
    productImageModalCategory.textContent = categoryCode;
  }

  if (productImageModalSize) {
    productImageModalSize.textContent = `Kích thước: ${productSize || "Chưa có"}`;
  }

  if (productImageModalDetail) {
    productImageModalDetail.href = detailUrl;
  }

  if (productImageModalImg && productImageModalEmpty) {
    productImageModalImg.classList.toggle("hidden", !imageUrl);
    productImageModalEmpty.classList.toggle("hidden", Boolean(imageUrl));
    productImageModalImg.src = imageUrl;
    productImageModalImg.alt = productCode;
  }

  productImageModal.classList.remove("hidden");
  productImageModal.classList.add("flex");
  productImageModal.setAttribute("aria-hidden", "false");
  document.body.classList.add("overflow-hidden");
};

const closeAccessoryImageModal = () => {
  if (!accessoryImageModal) {
    return;
  }

  accessoryImageModal.classList.add("hidden");
  accessoryImageModal.classList.remove("flex");
  accessoryImageModal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("overflow-hidden");

  if (accessoryImageModalImg) {
    accessoryImageModalImg.src = "";
    accessoryImageModalImg.alt = "";
  }
};

const openAccessoryImageModal = (trigger) => {
  if (!accessoryImageModal || !trigger) {
    return;
  }

  const imageUrl = trigger.dataset.accessoryImageUrl || "";
  const accessoryCode = trigger.dataset.accessoryCode || "";
  const accessoryName = trigger.dataset.accessoryName || "";
  const detailUrl = trigger.dataset.accessoryDetailUrl || "#";
  const title = [accessoryCode, accessoryName].filter(Boolean).join(" - ");

  if (accessoryImageModalTitle) {
    accessoryImageModalTitle.textContent = title;
  }

  if (accessoryImageModalDetail) {
    accessoryImageModalDetail.href = detailUrl;
  }

  if (accessoryImageModalImg) {
    accessoryImageModalImg.src = imageUrl;
    accessoryImageModalImg.alt = title;
  }

  accessoryImageModal.classList.remove("hidden");
  accessoryImageModal.classList.add("flex");
  accessoryImageModal.setAttribute("aria-hidden", "false");
  document.body.classList.add("overflow-hidden");
};

const closeSearchDropdown = (wrapper) => {
  const dropdown = wrapper?.querySelector("[data-search-dropdown]");
  if (!dropdown) {
    return;
  }

  dropdown.classList.add("hidden");
  dropdown.innerHTML = "";
};

const applySearchSelection = (wrapper, item, { updateInput = true } = {}) => {
  if (!wrapper) {
    return;
  }

  const input = wrapper.querySelector("[data-search-input]");
  const hiddenInput =
    wrapper.querySelector("[data-product-id-input]") ||
    wrapper.querySelector("[data-accessory-id-input]");
  const row = wrapper.closest("[data-line-row]");
  const type = wrapper.dataset.searchSelect;

  if (input && updateInput) {
    input.value = item?.label || "";
  }

  if (hiddenInput) {
    hiddenInput.value = item?.id || "";
  }

  if (!row || !item) {
    return;
  }

  const priceInput = row.querySelector(type === "product" ? 'input[name="productPrices"]' : 'input[name="accessoryPrices"]');
  if (priceInput) {
    priceInput.value = getSearchItemPrice(type, item) ?? priceInput.value;
  }
};

const renderSearchOptions = (wrapper, query = "") => {
  if (!wrapper) {
    return;
  }

  const dropdown = wrapper.querySelector("[data-search-dropdown]");
  const type = wrapper.dataset.searchSelect;
  const items = getSearchItems(type);

  if (!dropdown || !type) {
    return;
  }

  const normalizedQuery = normalizeSearch(query);
  const filteredItems = items.filter((item) =>
    !normalizedQuery || item.searchText.includes(normalizedQuery) || normalizeSearch(item.label).includes(normalizedQuery)
  );

  if (filteredItems.length === 0) {
    dropdown.innerHTML =
      '<div class="rounded-xl px-3 py-2 text-sm text-slate-500">Không tìm thấy kết quả phù hợp.</div>';
  } else {
    dropdown.innerHTML = filteredItems
      .map(
        (item) => `
          <button
            type="button"
            class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition hover:bg-slate-100"
            data-search-option
            data-search-type="${type}"
            data-id="${item.id}"
          >
            <span class="block text-sm font-semibold text-slate-700">${escapeHtml(item.label)}</span>
            <span class="ml-3 shrink-0 text-xs text-slate-400">${formatSearchItemPrices(type, item)}</span>
          </button>
        `
      )
      .join("");
  }

  dropdown.classList.remove("hidden");
};

const addRow = (templateId, containerId) => {
  const template = document.getElementById(templateId);
  const container = document.getElementById(containerId);

  if (!template || !container) {
    return;
  }

  container.insertAdjacentHTML("beforeend", template.innerHTML.trim());
};

const getGeneralTimeInputs = () => ({
  start: document.querySelector('input[name="generalStartTime"]'),
  end: document.querySelector('input[name="generalEndTime"]')
});

const getConflictOverrideInput = () => orderForm?.querySelector("[data-conflict-override]");

const resetConflictOverride = () => {
  const conflictOverrideInput = getConflictOverrideInput();
  if (conflictOverrideInput) {
    conflictOverrideInput.value = "false";
  }
};

const formatConflictDateTime = (value) => {
  if (!value) {
    return "-";
  }

  const parts = new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  })
    .formatToParts(new Date(value));
  const getPart = (type) => parts.find((part) => part.type === type)?.value;

  return `${getPart("day")}/${getPart("month")}/${getPart("year")} ${getPart("hour")}:${getPart("minute")}`;
};

const buildConflictConfirmMessage = (result) => {
  const lines = [
    result.message || "Có sản phẩm trùng lịch với đơn hàng chưa hoàn tất."
  ];

  result.conflicts.slice(0, 6).forEach((conflict, index) => {
    lines.push(
      `${index + 1}. ${conflict.productLabel || "Sản phẩm"} | Đơn ${conflict.orderCode} | ${conflict.customerName || "Khách hàng"} | ${formatConflictDateTime(conflict.startTime)} - ${formatConflictDateTime(conflict.endTime)}`
    );
  });

  if (result.conflicts.length > 6) {
    lines.push(`... còn ${result.conflicts.length - 6} lượt trùng khác.`);
  }

  lines.push("Bạn có muốn tiếp tục lưu đơn hàng không?");
  return lines.join("\n");
};

const updateLineTimeState = (row) => {
  const toggle = row.querySelector("[data-use-general-toggle]");
  const startInput = row.querySelector("[data-line-start]");
  const endInput = row.querySelector("[data-line-end]");
  const hint = row.querySelector("[data-line-time-hint]");
  const timeFields = row.querySelector("[data-line-time-fields]");

  if (!toggle || !startInput || !endInput) {
    return;
  }

  const { start, end } = getGeneralTimeInputs();
  const usesGeneral = toggle.checked;

  if (usesGeneral) {
    if (start) {
      startInput.value = start.value;
    }
    if (end) {
      endInput.value = end.value;
    }
  }

  if (timeFields) {
    timeFields.classList.toggle("opacity-60", usesGeneral);
  }

  if (hint) {
    hint.textContent = usesGeneral
      ? "Dòng này sẽ dùng thời gian thuê chung của đơn hàng."
      : "Dòng này dùng thời gian thuê riêng.";
  }
};

const syncAllLineTimes = () => {
  document.querySelectorAll("[data-line-row]").forEach(updateLineTimeState);
};

const autofillProductRow = (row) => {
  const wrapper = row.querySelector('[data-search-select="product"]');
  const codeInput = row.querySelector("[data-product-code-input]");
  const idInput = row.querySelector("[data-product-id-input]");

  if (!codeInput || !idInput) {
    return;
  }

  const product = productByCode.get(normalizeCode(codeInput.value)) || findExactSearchItem("product", codeInput.value);

  if (!product) {
    idInput.value = "";
    return;
  }

  applySearchSelection(wrapper, product, { updateInput: false });
};

const autofillAccessoryRow = (row) => {
  const wrapper = row.querySelector('[data-search-select="accessory"]');
  const input = row.querySelector("[data-accessory-select]");
  const idInput = row.querySelector("[data-accessory-id-input]");

  if (!input || !idInput) {
    return;
  }

  const accessory = findExactSearchItem("accessory", input.value);

  if (!accessory) {
    idInput.value = "";
    return;
  }

  applySearchSelection(wrapper, accessory, { updateInput: false });
};

const updateOrderAmountState = () => {
  const surchargeInput = document.querySelector('input[name="surcharge"]');
  const depositInput = document.querySelector('input[name="deposit"]');
  const orderAmountInput = document.querySelector("[data-order-amount-input]");
  const totalDisplay = document.querySelector("[data-calculated-total-display]");
  const totalWithDepositDisplay = document.querySelector("[data-total-with-deposit-display]");
  const hint = document.querySelector("[data-order-amount-hint]");

  if (!orderAmountInput || !totalDisplay) {
    return;
  }

  const productTotal = Array.from(document.querySelectorAll('input[name="productPrices"]')).reduce(
    (sum, input) => sum + toNumber(input.value),
    0
  );
  const accessoryTotal = Array.from(document.querySelectorAll('input[name="accessoryPrices"]')).reduce(
    (sum, input) => sum + toNumber(input.value),
    0
  );
  const calculated = productTotal + accessoryTotal;
  const manualOverride = orderAmountInput.dataset.manualOverride === "true";

  totalDisplay.textContent = currencyFormatter.format(calculated);

  if (!manualOverride) {
    orderAmountInput.value = calculated;
  }

  const currentFinal = toNumber(orderAmountInput.value);
  const totalWithDeposit = currentFinal + toNumber(surchargeInput?.value) + toNumber(depositInput?.value);
  const discount = calculated - currentFinal;

  if (totalWithDepositDisplay) {
    totalWithDepositDisplay.textContent = `Tổng cần thu (đơn + phụ thu + cọc): ${currencyFormatter.format(totalWithDeposit)}`;
  }

  hint.textContent =
    Math.abs(discount) < 0.01
      ? "Tổng cuối đang bằng tổng tính tự động."
      : `Chênh lệch so với tổng tự động: ${currencyFormatter.format(discount)}.`;
};

const initializeExistingRows = () => {
  document.querySelectorAll(".product-row").forEach((row) => {
    const idInput = row.querySelector("[data-product-id-input]");
    if (idInput?.value) {
      applySearchSelection(row.querySelector('[data-search-select="product"]'), productById.get(idInput.value));
    } else {
      closeSearchDropdown(row.querySelector('[data-search-select="product"]'));
    }
  });

  document.querySelectorAll(".accessory-row").forEach((row) => {
    const idInput = row.querySelector("[data-accessory-id-input]");
    if (idInput?.value) {
      applySearchSelection(row.querySelector('[data-search-select="accessory"]'), accessoryById.get(idInput.value));
      const priceInput = row.querySelector('input[name="accessoryPrices"]');
      if (priceInput && !priceInput.value) {
        autofillAccessoryRow(row);
      }
    }
  });
};

const initializeOrderAmountOverride = () => {
  const orderAmountInput = document.querySelector("[data-order-amount-input]");
  if (!orderAmountInput) {
    return;
  }

  const surchargeInput = document.querySelector('input[name="surcharge"]');
  const productTotal = Array.from(document.querySelectorAll('input[name="productPrices"]')).reduce(
    (sum, input) => sum + toNumber(input.value),
    0
  );
  const accessoryTotal = Array.from(document.querySelectorAll('input[name="accessoryPrices"]')).reduce(
    (sum, input) => sum + toNumber(input.value),
    0
  );
  const calculated = productTotal + accessoryTotal;
  orderAmountInput.dataset.manualOverride = Math.abs(toNumber(orderAmountInput.value) - calculated) < 0.01 ? "false" : "true";
};

if (orderForm) {
  initializeExistingRows();
  initializeOrderAmountOverride();
  syncAllLineTimes();
  updateOrderAmountState();

  let isOrderSubmitting = false;
  const submitButtons = Array.from(orderForm.querySelectorAll('[type="submit"]'));
  const submitButtonLabels = submitButtons.map((button) => button.textContent);
  const setOrderSubmitting = (submitting) => {
    isOrderSubmitting = submitting;
    orderForm.setAttribute("aria-busy", String(submitting));
    submitButtons.forEach((button, index) => {
      button.disabled = submitting;
      button.textContent = submitting ? "Đang lưu đơn hàng..." : submitButtonLabels[index];
    });
  };

  window.addEventListener("pageshow", () => setOrderSubmitting(false));

  orderForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (isOrderSubmitting) {
      return;
    }

    setOrderSubmitting(true);
    const conflictOverrideInput = getConflictOverrideInput();

    if (conflictOverrideInput?.value === "true") {
      orderForm.submit();
      return;
    }

    try {
      const fields = new FormData(orderForm);
      fields.delete("orderImages");
      fields.delete("removeImages");
      const response = await fetch(orderForm.dataset.conflictCheckUrl || "/orders/conflicts", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"
        },
        body: new URLSearchParams(fields).toString()
      });

      if (!response.ok) {
        orderForm.submit();
        return;
      }

      const result = await response.json();

      if (!result.hasConflicts) {
        orderForm.submit();
        return;
      }

      if (window.confirm(buildConflictConfirmMessage(result))) {
        if (conflictOverrideInput) {
          conflictOverrideInput.value = "true";
        }
        orderForm.submit();
      } else {
        setOrderSubmitting(false);
      }
    } catch (error) {
      orderForm.submit();
    }
  });
}

document.addEventListener("click", (event) => {
  if (event.target.closest("[data-sale-event-open]")) {
    const dialog = document.getElementById("sale-event-dialog");
    if (dialog && !dialog.open) dialog.showModal();
    return;
  }

  if (event.target.closest("[data-sale-event-close]") || event.target.matches("#sale-event-dialog")) {
    document.getElementById("sale-event-dialog")?.close();
    return;
  }

  const kanbanOrderLink = event.target.closest("[data-kanban-order-link]");
  if (kanbanOrderLink) {
    event.preventDefault();
    const modal = document.querySelector("[data-kanban-order-modal]");
    const content = modal?.querySelector("[data-kanban-order-content]");
    if (!modal || !content) return;
    content.innerHTML = '<p class="rounded-2xl bg-white p-6 text-slate-600">Đang tải chi tiết đơn hàng…</p>';
    modal.showModal();
    fetch(`${kanbanOrderLink.href}?modal=1`, { headers: { "X-Requested-With": "XMLHttpRequest" } })
      .then((response) => {
        if (!response.ok) throw new Error("Không thể tải chi tiết đơn hàng.");
        return response.text();
      })
      .then((html) => {
        const parsed = new DOMParser().parseFromString(html, "text/html");
        content.innerHTML = parsed.body.innerHTML;
        window.initializeOrderImages(content);
      })
      .catch((error) => {
        content.innerHTML = `<p class="rounded-2xl bg-white p-6 text-rose-700" role="alert">${escapeHtml(error.message)}</p>`;
      });
    return;
  }

  if (event.target.closest("[data-kanban-order-close]") || event.target.matches("[data-kanban-order-modal]")) {
    document.querySelector("[data-kanban-order-modal]")?.close();
    return;
  }

  const orderImagePreview = event.target.closest("[data-order-image-preview]");
  if (orderImagePreview) {
    const modal = document.querySelector("[data-order-image-modal]");
    const fullImage = modal?.querySelector("[data-order-image-full]");
    if (modal && fullImage) {
      fullImage.src = orderImagePreview.dataset.imageSrc;
      fullImage.alt = orderImagePreview.dataset.imageAlt;
      modal.showModal();
    }
    return;
  }

  if (event.target.closest("[data-order-image-close]")) {
    document.querySelector("[data-order-image-modal]")?.close();
    return;
  }

  const productPreview = event.target.closest("[data-product-image-preview]");
  if (productPreview) {
    openProductImageModal(productPreview);
    return;
  }

  if (event.target.closest("[data-product-image-modal-close]")) {
    closeProductImageModal();
    return;
  }

  if (productImageModal && event.target === productImageModal) {
    closeProductImageModal();
    return;
  }

  const accessoryPreview = event.target.closest("[data-accessory-image-preview]");
  if (accessoryPreview) {
    openAccessoryImageModal(accessoryPreview);
    return;
  }

  if (event.target.closest("[data-accessory-image-modal-close]")) {
    closeAccessoryImageModal();
    return;
  }

  if (accessoryImageModal && event.target === accessoryImageModal) {
    closeAccessoryImageModal();
    return;
  }

  if (event.target.closest("[data-add-order-product-open]")) {
    openAddOrderProductModal();
    return;
  }

  if (event.target.closest("[data-pickup-open]")) {
    openPickupModal();
    return;
  }

  if (event.target.closest("[data-pickup-close]") || event.target.matches("[data-pickup-modal]")) {
    document.querySelector("[data-pickup-modal]")?.close();
    return;
  }

  if (event.target.closest("[data-add-order-accessory-open]")) {
    openAddOrderAccessoryModal();
    return;
  }

  if (event.target.closest("[data-add-order-accessory-close]") || event.target === addOrderAccessoryModal) {
    closeAddOrderAccessoryModal();
    return;
  }

  if (event.target.closest("[data-add-order-product-close]") || event.target === addOrderProductModal) {
    closeAddOrderProductModal();
    return;
  }

  if (event.target.closest("[data-add-order-product-row]")) {
    addOrderProductRow();
    return;
  }

  if (event.target.closest("[data-add-order-accessory-row]")) {
    addOrderAccessoryRow();
    return;
  }

  if (event.target.closest("[data-remove-order-product-row]")) {
    const productRow = event.target.closest("[data-add-order-product-entry]");

    if (productRow && addOrderProductsContainer?.querySelectorAll("[data-add-order-product-entry]").length > 1) {
      productRow.remove();
      updateAddOrderProductTotal();
    }
    return;
  }

  if (event.target.closest("[data-remove-order-accessory-row]")) {
    const accessoryRow = event.target.closest("[data-add-order-accessory-entry]");

    if (accessoryRow && addOrderAccessoriesContainer?.querySelectorAll("[data-add-order-accessory-entry]").length > 1) {
      accessoryRow.remove();
      updateAddOrderAccessoryTotal();
    }
    return;
  }

  const addType = event.target.getAttribute("data-add-row");

  if (addType === "products") {
    addRow("product-row-template", "products-container");
    syncAllLineTimes();
    updateOrderAmountState();
  }

  if (addType === "accessories") {
    addRow("accessory-row-template", "accessories-container");
    syncAllLineTimes();
    updateOrderAmountState();
  }

  if (addType === "payments") {
    addRow("payment-row-template", "payments-container");
  }

  if (event.target.hasAttribute("data-reset-order-amount")) {
    const orderAmountInput = document.querySelector("[data-order-amount-input]");
    if (orderAmountInput) {
      orderAmountInput.dataset.manualOverride = "false";
      updateOrderAmountState();
    }
  }

  if (event.target.hasAttribute("data-remove-row")) {
    const row = event.target.closest(".product-row, .accessory-row, .payment-row");
    if (row) {
      row.remove();
      updateOrderAmountState();
    }
  }

  const option = event.target.closest("[data-search-option]");
  if (option) {
    const wrapper = option.closest("[data-search-select]");
    const item = getSearchItemById(option.dataset.searchType, option.dataset.id);
    applySearchSelection(wrapper, item);
    closeSearchDropdown(wrapper);
    updateOrderAmountState();
    return;
  }

  document.querySelectorAll("[data-search-select]").forEach((wrapper) => {
    if (!wrapper.contains(event.target)) {
      closeSearchDropdown(wrapper);
    }
  });
});

document.addEventListener("input", (event) => {
  if (event.target.matches("[data-greater-than-current-message]")) {
    event.target.setCustomValidity("");
  }

  if (orderForm && orderForm.contains(event.target) && !event.target.matches("[data-conflict-override]")) {
    resetConflictOverride();
  }

  const row = event.target.closest("[data-line-row]");

  if (event.target.matches("[data-add-order-product-code]")) {
    const option = Array.from(document.querySelectorAll("#available-order-products option")).find(
      (item) => item.value === event.target.value.trim()
    );
    const priceInput = event.target.closest("[data-add-order-product-entry]")?.querySelector("[data-add-order-product-price]");

    if (option && priceInput) {
      priceInput.value = option.dataset.fullDayPrice || "";
      updateAddOrderProductTotal({ force: true });
    }
  }

  if (event.target.matches("[data-add-order-product-price]")) {
    updateAddOrderProductTotal();
  }

  if (event.target.matches("[data-add-order-accessory-code]")) {
    const option = Array.from(document.querySelectorAll("#available-order-accessories option")).find(
      (item) => item.value === event.target.value.trim()
    );
    const priceInput = event.target.closest("[data-add-order-accessory-entry]")?.querySelector("[data-add-order-accessory-price]");

    if (option && priceInput) {
      priceInput.value = option.dataset.price || "";
      updateAddOrderAccessoryTotal({ force: true });
    }
  }

  if (event.target.matches("[data-add-order-accessory-price]")) {
    updateAddOrderAccessoryTotal();
  }

  if (event.target.matches("[data-add-order-product-total]")) {
    event.target.dataset.autoCalculated = "false";
  }

  if (event.target.matches("[data-add-order-accessory-total]")) {
    event.target.dataset.autoCalculated = "false";
  }

  if (event.target.matches("[data-product-code-input]") && row) {
    autofillProductRow(row);
    renderSearchOptions(event.target.closest("[data-search-select]"), event.target.value);
    updateOrderAmountState();
  }

  if (event.target.matches("[data-accessory-select]") && row) {
    autofillAccessoryRow(row);
    renderSearchOptions(event.target.closest("[data-search-select]"), event.target.value);
    updateOrderAmountState();
  }

  if (event.target.matches('input[name="productPrices"], input[name="accessoryPrices"], input[name="surcharge"], input[name="deposit"]')) {
    updateOrderAmountState();
  }

  if (event.target.matches("[data-order-amount-input]")) {
    const calculated = Array.from(document.querySelectorAll('input[name="productPrices"]')).reduce(
      (sum, input) => sum + toNumber(input.value),
      0
    ) +
      Array.from(document.querySelectorAll('input[name="accessoryPrices"]')).reduce(
        (sum, input) => sum + toNumber(input.value),
        0
      );

    event.target.dataset.manualOverride = Math.abs(toNumber(event.target.value) - calculated) < 0.01 ? "false" : "true";
    updateOrderAmountState();
  }

  if (event.target.matches('input[name="generalStartTime"], input[name="generalEndTime"]')) {
    syncAllLineTimes();
  }
});

document.addEventListener("change", (event) => {
  if (orderForm && orderForm.contains(event.target) && !event.target.matches("[data-conflict-override]")) {
    resetConflictOverride();
  }

  const row = event.target.closest("[data-line-row]");

  if (event.target.matches("[data-use-general-toggle]") && row) {
    updateLineTimeState(row);
  }

  if (event.target.matches("[data-accessory-select]") && row) {
    autofillAccessoryRow(row);
    updateOrderAmountState();
  }
});

document.addEventListener("focusin", (event) => {
  if (event.target.matches("[data-search-input]")) {
    renderSearchOptions(event.target.closest("[data-search-select]"), event.target.value);
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && productImageModal && !productImageModal.classList.contains("hidden")) {
    closeProductImageModal();
  }

  if (event.key === "Escape" && accessoryImageModal && !accessoryImageModal.classList.contains("hidden")) {
    closeAccessoryImageModal();
  }
});

document.addEventListener(
  "invalid",
  (event) => {
    if (event.target.matches("[data-greater-than-current-message]") && event.target.validity.rangeUnderflow) {
      event.target.setCustomValidity(event.target.dataset.greaterThanCurrentMessage);
    }
  },
  true
);
