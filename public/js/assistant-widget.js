(() => {
  const launcher = document.getElementById("assistant-launcher");
  const dialog = document.getElementById("assistant-dialog");
  const status = document.getElementById("assistant-status");
  const transcript = document.getElementById("assistant-transcript");
  const answer = document.getElementById("assistant-answer");
  const repeat = document.getElementById("assistant-repeat");
  const textForm = document.getElementById("assistant-text-form");
  const textInput = document.getElementById("assistant-text");
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const recognition = Recognition ? new Recognition() : null;
  let listening = false;
  let requestNumber = 0;
  let pendingRequest = null;

  if (recognition) {
    recognition.lang = "vi-VN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
  }

  const setStatus = (message) => { status.textContent = message; };
  const showTextForm = () => {
    textForm.classList.remove("hidden");
    textForm.classList.add("flex", "flex-col");
  };

  const showAnswer = (data) => {
    answer.replaceChildren();
    const message = document.createElement("p");
    message.className = "font-semibold";
    message.textContent = data.message || "Không có câu trả lời.";
    answer.append(message);
    if (!Array.isArray(data.rows) || !data.rows.length) return;
    const list = document.createElement("ul");
    list.className = "mt-3 max-h-64 space-y-2 overflow-y-auto";
    for (const row of data.rows) {
      if (typeof row.href !== "string" || !row.href.startsWith("/orders/")) continue;
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = row.href;
      link.textContent = row.label;
      link.className = "block rounded-xl bg-brand-50 p-3 text-sm text-brand-700 hover:bg-brand-100";
      item.append(link);
      list.append(item);
    }
    answer.append(list);
  };

  const submitQuestion = async (question, spoken = true) => {
    const currentRequest = ++requestNumber;
    if (pendingRequest) pendingRequest.abort();
    pendingRequest = new AbortController();
    transcript.textContent = `${spoken ? "Bạn đã nói" : "Câu hỏi"}: ${question}`;
    transcript.classList.remove("hidden");
    answer.replaceChildren();
    setStatus("Đang tra cứu...");
    try {
      const response = await fetch("/assistant/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ question }),
        signal: pendingRequest.signal
      });
      if (!response.headers.get("content-type")?.includes("application/json")) {
        throw new Error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
      }
      const data = await response.json();
      if (currentRequest !== requestNumber || !dialog.open) return;
      setStatus("");
      showAnswer(data);
    } catch (error) {
      if (currentRequest !== requestNumber || !dialog.open || error.name === "AbortError") return;
      setStatus("");
      showAnswer({ message: error.message || "Không tra cứu được lúc này." });
    }
  };

  const startListening = () => {
    if (!dialog.open) dialog.showModal();
    if (!recognition) {
      setStatus("Trình duyệt này chưa hỗ trợ nhận dạng giọng nói. Vui lòng nhập câu hỏi.");
      showTextForm();
      repeat.disabled = true;
      return;
    }
    if (listening) return;
    requestNumber += 1;
    if (pendingRequest) pendingRequest.abort();
    answer.replaceChildren();
    transcript.classList.add("hidden");
    setStatus("Đang nghe câu hỏi tiếng Việt...");
    try {
      listening = true;
      recognition.start();
    } catch (error) {
      listening = false;
      setStatus("Không bật được micro. Vui lòng nhập câu hỏi.");
      showTextForm();
    }
  };

  const closeDialog = () => dialog.close();
  launcher.addEventListener("click", startListening);
  repeat.addEventListener("click", startListening);
  document.getElementById("assistant-close").addEventListener("click", closeDialog);
  document.getElementById("assistant-close-bottom").addEventListener("click", closeDialog);
  dialog.addEventListener("click", (event) => { if (event.target === dialog) closeDialog(); });
  dialog.addEventListener("close", () => {
    requestNumber += 1;
    if (pendingRequest) pendingRequest.abort();
    if (listening && recognition) recognition.abort();
    listening = false;
  });
  textForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const question = textInput.value.trim();
    if (question) submitQuestion(question, false);
  });

  if (!recognition) return;
  recognition.onresult = (event) => {
    if (!dialog.open) return;
    const question = event.results?.[0]?.[0]?.transcript?.trim();
    if (question) submitQuestion(question);
    else setStatus("Chưa nghe rõ câu hỏi. Vui lòng nói lại.");
  };
  recognition.onerror = (event) => {
    if (!dialog.open || event.error === "aborted") return;
    setStatus(event.error === "not-allowed" ? "Micro chưa được cấp quyền. Vui lòng cho phép truy cập micro hoặc nhập câu hỏi." : "Không nhận dạng được giọng nói. Vui lòng nói lại hoặc nhập câu hỏi.");
    showTextForm();
  };
  recognition.onend = () => {
    listening = false;
    if (dialog.open && status.textContent === "Đang nghe câu hỏi tiếng Việt...") {
      setStatus("Chưa nghe thấy câu hỏi. Vui lòng nói lại.");
    }
  };
})();
