window.initializeOrderImages = (root = document) => {
  const section = root.querySelector("[data-order-images]");
  if (!section || section.dataset.imagesInitialized === "true") return;
  section.dataset.imagesInitialized = "true";
  const input = section.querySelector("[data-image-files]");
  const previews = section.querySelector("[data-image-previews]");
  const error = section.querySelector("[data-image-error]");
  const status = section.querySelector("[data-image-status]");
  const selected = [];
  let isCompressing = false;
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

  const compressImage = async (file) => {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) {
      bitmap.close();
      throw new Error("Trình duyệt không thể xử lý ảnh này.");
    }
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    const compressedBlob = await new Promise((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Không thể nén ảnh này.")), "image/jpeg", 0.82);
    });
    if (compressedBlob.size > 5_000_000) {
      throw new Error("Ảnh vẫn lớn hơn 5 MB sau khi nén. Hãy chọn ảnh có kích thước nhỏ hơn.");
    }
    if (compressedBlob.size >= file.size && file.size <= 5_000_000) return file;
    const baseName = file.name.replace(/\.[^.]+$/, "") || "anh-bill";
    return new File([compressedBlob], `${baseName}.jpg`, { type: "image/jpeg", lastModified: Date.now() });
  };

  section.querySelectorAll("[data-image-picker]").forEach((picker) => {
    picker.removeAttribute("name");
    picker.addEventListener("change", async () => {
      if (isCompressing) return;
      const files = Array.from(picker.files);
      picker.value = "";
      error.textContent = "";
      if (files.length + selected.length > 4) {
        error.textContent = "Mỗi lần lưu chỉ có thể thêm tối đa 4 ảnh.";
        return;
      }
      if (files.some((file) => file.size > 30_000_000 || !["image/jpeg", "image/png", "image/webp"].includes(file.type))) {
        error.textContent = "Vui lòng chọn ảnh JPEG, PNG hoặc WebP, tối đa 30 MB trước khi nén.";
        return;
      }
      isCompressing = true;
      status.textContent = "Đang giảm dung lượng ảnh…";
      section.querySelectorAll("[data-image-picker]").forEach((input) => { input.disabled = true; });
      const form = section.querySelector("form");
      form?.querySelectorAll('[type="submit"]').forEach((button) => { button.disabled = true; });
      try {
        const compressedFiles = [];
        for (const file of files) compressedFiles.push(await compressImage(file));
        selected.push(...compressedFiles);
        compressedFiles.forEach(addPreview);
        syncFiles();
        const originalSize = files.reduce((total, file) => total + file.size, 0);
        const compressedSize = compressedFiles.reduce((total, file) => total + file.size, 0);
        status.textContent = `Đã tối ưu ảnh còn ${Math.max(1, Math.round(compressedSize / 1024))} KB (ban đầu ${Math.max(1, Math.round(originalSize / 1024))} KB).`;
      } catch (compressionError) {
        error.textContent = compressionError.message || "Không thể nén ảnh. Vui lòng chọn ảnh khác.";
        status.textContent = "";
      } finally {
        isCompressing = false;
        section.querySelectorAll("[data-image-picker]").forEach((input) => { input.disabled = false; });
        form?.querySelectorAll('[type="submit"]').forEach((button) => { button.disabled = false; });
      }
    });
  });

  section.querySelector("form")?.addEventListener("submit", (event) => {
    if (isCompressing) {
      event.preventDefault();
      error.textContent = "Vui lòng chờ nén ảnh xong rồi tải lên.";
    } else if (!selected.length) {
      event.preventDefault();
      error.textContent = "Vui lòng chọn ít nhất một ảnh.";
    }
  });
};

window.initializeOrderImages(document);
