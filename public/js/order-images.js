(() => {
  const section = document.querySelector("[data-order-images]");
  const input = section.querySelector("[data-image-files]");
  const previews = section.querySelector("[data-image-previews]");
  const error = section.querySelector("[data-image-error]");
  const selected = [];
  if (typeof DataTransfer !== "function") return;
  input.disabled = false;

  const syncFiles = () => {
    const transfer = new DataTransfer();
    selected.forEach((file) => transfer.items.add(file));
    input.files = transfer.files;
  };

  const addPreview = (file) => {
    const card = document.createElement("div");
    const img = document.createElement("img");
    img.src = URL.createObjectURL(file);
    img.alt = file.name;
    img.className = "h-28 w-28 rounded-2xl bg-slate-50 object-cover";
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Bỏ ảnh";
    remove.className = "mt-2 text-sm font-semibold text-rose-700";
    remove.setAttribute("aria-label", `Bỏ ảnh ${file.name}`);
    remove.addEventListener("click", () => {
      selected.splice(selected.indexOf(file), 1);
      URL.revokeObjectURL(img.src);
      card.remove();
      syncFiles();
      error.textContent = "";
    });
    card.append(img, remove);
    previews.append(card);
  };

  section.querySelectorAll("[data-image-picker]").forEach((picker) => {
    picker.removeAttribute("name");
    picker.addEventListener("change", () => {
      const files = Array.from(picker.files);
      picker.value = "";
      error.textContent = "";
      if (files.length + selected.length > 4) {
        error.textContent = "Mỗi lần lưu chỉ có thể thêm tối đa 4 ảnh.";
        return;
      }
      if (files.some((file) => file.size > 5_000_000 || !["image/jpeg", "image/png", "image/webp"].includes(file.type))) {
        error.textContent = "Vui lòng chọn ảnh JPEG, PNG hoặc WebP, mỗi ảnh tối đa 5 MB.";
        return;
      }
      selected.push(...files);
      files.forEach(addPreview);
      syncFiles();
    });
  });
})();
