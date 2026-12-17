(() => {
  let lastSelection = null;
  let host = null;
  let shadow = null;
  let requestNumber = 0;

  document.addEventListener("selectionchange", rememberSelection, { passive: true });
  document.addEventListener("keydown", onKeyDown, true);
  document.addEventListener("mousedown", (event) => {
    if (host && !event.composedPath().includes(host)) closeCard();
  }, true);

  function rememberSelection() {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) return;
    const text = selection.toString().trim().replace(/\s+/g, " ");
    if (!text || text.length > 500) return;
    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (!rect.width && !rect.height) return;
    lastSelection = { text, rect: copyRect(rect) };
  }

  function onKeyDown(event) {
    if (event.code === "Escape" && host) {
      closeCard();
      return;
    }
    if (event.code !== "Space" || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    if (isEditable(event.target)) return;

    const selection = window.getSelection();
    const currentText = selection?.toString().trim().replace(/\s+/g, " ");
    if (!currentText || !lastSelection || currentText !== lastSelection.text) return;
    if (!/[A-Za-z]/.test(currentText)) return;

    event.preventDefault();
    event.stopPropagation();
    showLoading(lastSelection);
    requestTranslation(currentText);
  }

  function isEditable(element) {
    if (!(element instanceof Element)) return false;
    return Boolean(element.closest("input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox']"));
  }

  async function requestTranslation(text) {
    const id = ++requestNumber;
    try {
      const response = await chrome.runtime.sendMessage({ type: "TRANSLATE", text });
      if (id !== requestNumber || !host) return;
      if (!response?.ok) throw new Error(response?.error || "翻译失败");
      renderResult(text, response.translations);
    } catch (error) {
      if (id !== requestNumber || !host) return;
      renderError(error?.message || "翻译失败，请稍后再试");
    }
  }

  function ensureCard(rect) {
    closeCard();
    host = document.createElement("div");
    host.id = "word-bridge-root";
    shadow = host.attachShadow({ mode: "closed" });
    const style = document.createElement("style");
    style.textContent = `
      :host { all: initial; }
      .card { box-sizing:border-box; width:320px; max-width:calc(100vw - 24px); padding:14px 15px 12px; color:#172033; background:rgba(255,255,255,.98); border:1px solid rgba(66,82,110,.16); border-radius:14px; box-shadow:0 12px 36px rgba(29,42,68,.22); font:14px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans SC","Noto Sans JP",sans-serif; }
      .top { display:flex; align-items:flex-start; gap:8px; margin-bottom:10px; }
      .source { flex:1; color:#647089; font-size:12px; overflow-wrap:anywhere; }
      button { appearance:none; border:0; background:transparent; color:#7a8498; cursor:pointer; font:inherit; padding:0; }
      .close { width:22px; height:22px; border-radius:50%; font-size:18px; line-height:20px; }
      .close:hover { background:#eef1f7; color:#273047; }
      .row { display:grid; grid-template-columns:28px 1fr; gap:8px; padding:7px 0; }
      .label { color:#69758d; font-size:12px; font-weight:700; padding-top:2px; }
      .value { color:#172033; font-size:15px; overflow-wrap:anywhere; white-space:pre-wrap; }
      .footer { display:flex; justify-content:space-between; align-items:center; border-top:1px solid #edf0f5; margin-top:7px; padding-top:9px; color:#8992a3; font-size:11px; }
      .copy { color:#4969d8; font-size:12px; }
      .copy:hover { color:#284abf; }
      .loading { display:flex; gap:5px; padding:12px 0 10px; }
      .loading i { width:7px; height:7px; border-radius:50%; background:#5574df; animation:pulse 1s infinite ease-in-out; }
      .loading i:nth-child(2) { animation-delay:.15s; }.loading i:nth-child(3) { animation-delay:.3s; }
      .error { color:#b42318; background:#fff2f0; border-radius:8px; padding:9px 10px; }
      @keyframes pulse { 0%,100%{opacity:.25;transform:translateY(0)} 50%{opacity:1;transform:translateY(-3px)} }
    `;
    shadow.append(style);
    document.documentElement.appendChild(host);
    positionCard(rect);
  }

  function positionCard(rect) {
    const width = Math.min(320, window.innerWidth - 24);
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    let top = rect.bottom + 10;
    if (top + 230 > window.innerHeight && rect.top > 240) top = Math.max(12, rect.top - 220);
    Object.assign(host.style, {
      all: "initial",
      position: "fixed",
      zIndex: "2147483647",
      left: `${left}px`,
      top: `${top}px`,
      width: `${width}px`
    });
  }

  function showLoading(selection) {
    ensureCard(selection.rect);
    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `<div class="top"><div class="source"></div><button class="close" title="关闭">×</button></div><div class="loading" aria-label="正在翻译"><i></i><i></i><i></i></div>`;
    card.querySelector(".source").textContent = selection.text;
    card.querySelector(".close").addEventListener("click", closeCard);
    shadow.append(card);
  }

  function renderResult(text, translations) {
    const card = shadow.querySelector(".card");
    card.replaceChildren();

    const top = element("div", "top");
    top.append(element("div", "source", text));
    const close = element("button", "close", "×");
    close.title = "关闭";
    close.addEventListener("click", closeCard);
    top.append(close);

    card.append(top, translationRow("中", translations.zh), translationRow("日", translations.ja));
    const footer = element("div", "footer");
    footer.append(element("span", "", translations.provider));
    const copy = element("button", "copy", "复制双语");
    copy.addEventListener("click", async () => {
      await navigator.clipboard.writeText(`中文：${translations.zh}\n日本語：${translations.ja}`);
      copy.textContent = "已复制";
      setTimeout(() => { if (copy.isConnected) copy.textContent = "复制双语"; }, 1200);
    });
    footer.append(copy);
    card.append(footer);
  }

  function renderError(message) {
    const card = shadow.querySelector(".card");
    const loading = card.querySelector(".loading");
    if (loading) loading.replaceWith(element("div", "error", message));
  }

  function translationRow(label, value) {
    const row = element("div", "row");
    row.append(element("div", "label", label), element("div", "value", value));
    return row;
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function copyRect(rect) {
    return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height };
  }

  function closeCard() {
    requestNumber++;
    host?.remove();
    host = null;
    shadow = null;
  }
})();
