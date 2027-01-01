import { calculateBaZi } from "./bazi.js?v=5";
import { exportCardImage, renderCardToCanvas } from "./card.js?v=5";
import { ensureCorpusLoaded } from "./corpus.js?v=5";
import { generateNames, getDeepSeekSettings, saveDeepSeekSettings } from "./deepseek.js?v=5";
import {
  formatBaZiReply,
  formatPost,
  formatReply,
  formatSingleNameReply
} from "./xhs.js?v=5";

const state = {
  surname: "蒋",
  gender: "不限",
  hasBirthDate: false,
  birthDateStr: formatLocalDateTime(new Date()),
  customPoem: "",
  outputMode: 0, // 0: 图+文, 1: 仅文字
  isGenerating: false,
  candidates: [],
  baziInfo: null,
  selectedIndex: 0
};

// DOM 引用
const els = {
  installBanner: document.getElementById("install-banner"),
  btnCloseBanner: document.getElementById("btn-close-banner"),
  btnOpenSettings: document.getElementById("btn-open-settings"),
  apiKeyDot: document.getElementById("api-key-dot"),
  inputSurname: document.getElementById("input-surname"),
  segGender: document.getElementById("seg-gender"),
  birthUnsetLabel: document.getElementById("birth-unset-label"),
  inputBirthdate: document.getElementById("input-birthdate"),
  btnToggleBirth: document.getElementById("btn-toggle-birth"),
  inputPoem: document.getElementById("input-poem"),
  btnClearPoem: document.getElementById("btn-clear-poem"),
  segMode: document.getElementById("seg-mode"),
  btnGenerate: document.getElementById("btn-generate"),
  loadingSection: document.getElementById("loading-section"),
  loadingLabel: document.getElementById("loading-label"),
  resultsSection: document.getElementById("results-section"),
  baziSummaryBox: document.getElementById("bazi-summary-box"),
  baziPillarsText: document.getElementById("bazi-pillars-text"),
  baziSummaryText: document.getElementById("bazi-summary-text"),
  btnCopyBaziTop: document.getElementById("btn-copy-bazi-top"),
  postModeView: document.getElementById("post-mode-view"),
  replyModeView: document.getElementById("reply-mode-view"),
  segCandidates: document.getElementById("seg-candidates"),
  cardCanvas: document.getElementById("card-canvas"),
  detailMeta: document.getElementById("detail-meta"),
  detailConception: document.getElementById("detail-conception"),
  btnSaveCard: document.getElementById("btn-save-card"),
  btnCopyPost: document.getElementById("btn-copy-post"),
  btnPreviewModal: document.getElementById("btn-preview-modal"),
  replyBaziCard: document.getElementById("reply-bazi-card"),
  replyBaziCount: document.getElementById("reply-bazi-count"),
  btnCopyBaziReply: document.getElementById("btn-copy-bazi-reply"),
  replyBaziBox: document.getElementById("reply-bazi-box"),
  replyItemsList: document.getElementById("reply-items-list"),
  btnCopyReply: document.getElementById("btn-copy-reply"),
  settingsModal: document.getElementById("settings-modal"),
  btnSaveSettings: document.getElementById("btn-save-settings"),
  inputApiKey: document.getElementById("input-api-key"),
  btnToggleKeyVis: document.getElementById("btn-toggle-key-vis"),
  segModel: document.getElementById("seg-model"),
  imageModal: document.getElementById("image-modal"),
  btnCloseImageModal: document.getElementById("btn-close-image-modal"),
  modalCardImg: document.getElementById("modal-card-img"),
  toast: document.getElementById("toast")
};

let toastTimer = null;

function formatLocalDateTime(d) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.add("hidden");
  }, 2600);
}

async function copyToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  document.execCommand("copy");
  ta.remove();
}

function bindSegmented(container, onChange) {
  container.addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    for (const child of container.querySelectorAll(".seg-btn")) {
      child.classList.toggle("active", child === btn);
    }
    onChange(btn.dataset.value);
  });
}

function setSegmentedValue(container, value) {
  for (const child of container.querySelectorAll(".seg-btn")) {
    child.classList.toggle("active", child.dataset.value === String(value));
  }
}

function refreshApiKeyDot() {
  const { apiKey } = getDeepSeekSettings();
  els.apiKeyDot.classList.toggle("missing", !apiKey.trim());
}

function checkInstallBanner() {
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;
  const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const dismissed = localStorage.getItem("pipiname_banner_dismissed") === "1";
  if (isIOS && !isStandalone && !dismissed) {
    els.installBanner.classList.remove("hidden");
  }
}

function updateGenerateBtnState() {
  els.btnGenerate.disabled = !state.surname.trim() || state.isGenerating;
}

async function renderResults() {
  if (state.candidates.length === 0) {
    els.resultsSection.classList.add("hidden");
    return;
  }

  els.resultsSection.classList.remove("hidden");

  // 八字信息栏
  if (state.baziInfo) {
    els.baziSummaryBox.classList.remove("hidden");
    els.baziPillarsText.textContent = `四柱八字：${state.baziInfo.bazi.join("  ")}（属${state.baziInfo.shengxiao}）`;
    els.baziSummaryText.textContent = state.baziInfo.summary;
  } else {
    els.baziSummaryBox.classList.add("hidden");
  }

  if (state.outputMode === 0) {
    els.postModeView.classList.remove("hidden");
    els.replyModeView.classList.add("hidden");
    renderCandidateTabs();
    await renderSelectedCandidateCard();
  } else {
    els.postModeView.classList.add("hidden");
    els.replyModeView.classList.remove("hidden");
    renderReplyMode();
  }
}

function renderReplyMode() {
  if (state.baziInfo) {
    const baziText = formatBaZiReply(state.baziInfo);
    els.replyBaziCard.classList.remove("hidden");
    els.replyBaziBox.textContent = baziText;
    els.replyBaziCount.textContent = `${Array.from(baziText).length} 字`;
  } else {
    els.replyBaziCard.classList.add("hidden");
  }

  els.replyItemsList.innerHTML = "";
  state.candidates.forEach((cand, idx) => {
    const singleText = formatSingleNameReply(cand, state.baziInfo);
    const charLen = Array.from(singleText).length;

    const card = document.createElement("div");
    card.className = "reply-item-card";

    const header = document.createElement("div");
    header.className = "reply-item-header";

    const label = document.createElement("span");
    label.className = "reply-item-label";
    const wxTag = cand.charWuxing?.length ? ` · ${cand.charWuxing.join("/")}` : "";
    label.textContent = `佳名 ${idx + 1}：${cand.fullName}${wxTag}`;

    const actions = document.createElement("div");
    actions.className = "reply-item-actions";

    const badge = document.createElement("span");
    badge.className = "char-count-badge";
    badge.textContent = `${charLen} 字`;

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "mini-copy-btn";
    copyBtn.textContent = "复制此名";
    copyBtn.addEventListener("click", async () => {
      await copyToClipboard(singleText);
      showToast(`📋 已复制「${cand.fullName}」单条回复（${charLen}字）`);
    });

    actions.append(badge, copyBtn);
    header.append(label, actions);

    const body = document.createElement("div");
    body.className = "reply-box compact";
    body.textContent = singleText;

    card.append(header, body);
    els.replyItemsList.appendChild(card);
  });
}

function renderCandidateTabs() {
  els.segCandidates.innerHTML = "";
  state.candidates.forEach((cand, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `seg-btn${idx === state.selectedIndex ? " active" : ""}`;
    btn.textContent = cand.fullName;
    btn.addEventListener("click", async () => {
      state.selectedIndex = idx;
      renderCandidateTabs();
      await renderSelectedCandidateCard();
    });
    els.segCandidates.appendChild(btn);
  });
}

async function renderSelectedCandidateCard() {
  const cand = state.candidates[state.selectedIndex];
  if (!cand) return;

  await renderCardToCanvas(els.cardCanvas, cand, state.baziInfo);

  const tags = [
    `拼音：${cand.pinyin}（${cand.tonePattern}）`,
    `字义五行：${(cand.charWuxing || []).join(" + ") || "祥和"}`,
    `三才配置：${cand.sancaiConfig || "大吉"}`
  ];
  els.detailMeta.innerHTML = tags
    .map((t) => `<span class="meta-tag">${escapeHTML(t)}</span>`)
    .join("");
  els.detailConception.textContent = cand.conception || "";
}

function escapeHTML(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

async function handleGenerate() {
  const trimmedSurname = state.surname.trim();
  if (!trimmedSurname || state.isGenerating) return;

  state.isGenerating = true;
  updateGenerateBtnState();
  els.loadingSection.classList.remove("hidden");
  const { apiKey } = getDeepSeekSettings();
  els.loadingLabel.textContent = apiKey.trim()
    ? "正在通过 DeepSeek 构思诗境佳名与八字推算..."
    : "正在检索 3.28 万句古典名篇与康熙三才五格...";

  try {
    let bazi = null;
    if (state.hasBirthDate && state.birthDateStr) {
      const parsedDate = new Date(state.birthDateStr);
      if (!Number.isNaN(parsedDate.getTime())) {
        bazi = calculateBaZi(parsedDate);
      }
    }
    state.baziInfo = bazi;

    const { candidates, usedLLM, reason } = await generateNames({
      surname: trimmedSurname,
      gender: state.gender,
      bazi,
      customPoem: state.customPoem,
      count: 3
    });

    state.candidates = candidates;
    state.selectedIndex = 0;
    els.loadingSection.classList.add("hidden");

    if (candidates.length === 0) {
      showToast("未找到满足条件的候选名，请调整条件重试");
    } else if (usedLLM) {
      showToast("✨ 诗意好名构思完成！");
    } else if (reason === "no_key") {
      showToast("✨ 已用本地古籍精选（右上角设置填 Key 可开启 AI 赏析）");
    } else {
      showToast(`⚠️ AI 请求未通(${reason})，已自动切换本地古籍精选`);
    }

    await renderResults();
  } catch (err) {
    els.loadingSection.classList.add("hidden");
    showToast(`生成失败: ${err.message || err}`);
  } finally {
    state.isGenerating = false;
    updateGenerateBtnState();
  }
}

function initEvents() {
  els.inputBirthdate.value = state.birthDateStr;

  els.btnCloseBanner.addEventListener("click", () => {
    els.installBanner.classList.add("hidden");
    localStorage.setItem("pipiname_banner_dismissed", "1");
  });

  els.inputSurname.addEventListener("input", (e) => {
    state.surname = e.target.value;
    updateGenerateBtnState();
  });

  bindSegmented(els.segGender, (val) => {
    state.gender = val;
  });

  els.btnToggleBirth.addEventListener("click", () => {
    state.hasBirthDate = !state.hasBirthDate;
    els.birthUnsetLabel.classList.toggle("hidden", state.hasBirthDate);
    els.inputBirthdate.classList.toggle("hidden", !state.hasBirthDate);
    els.btnToggleBirth.textContent = state.hasBirthDate ? "清除" : "设置生辰";
    els.btnToggleBirth.classList.toggle("danger", state.hasBirthDate);
  });

  els.inputBirthdate.addEventListener("change", (e) => {
    state.birthDateStr = e.target.value;
  });

  els.inputPoem.addEventListener("input", (e) => {
    state.customPoem = e.target.value;
    els.btnClearPoem.classList.toggle("hidden", !state.customPoem);
  });

  els.btnClearPoem.addEventListener("click", () => {
    state.customPoem = "";
    els.inputPoem.value = "";
    els.btnClearPoem.classList.add("hidden");
  });

  bindSegmented(els.segMode, async (val) => {
    state.outputMode = Number(val);
    if (state.candidates.length > 0) {
      await renderResults();
    }
  });

  els.btnGenerate.addEventListener("click", handleGenerate);

  els.btnSaveCard.addEventListener("click", async () => {
    const cand = state.candidates[state.selectedIndex];
    if (!cand) return;
    try {
      const res = await exportCardImage(els.cardCanvas, cand);
      if (res.mode === "share") {
        showToast("📸 请在弹出的菜单中点「存储图像」即可保存相册");
      } else if (res.mode === "download") {
        showToast(`📸 已导出「${cand.fullName}」高清卡片！`);
      }
    } catch (err) {
      showToast(`导出失败: ${err.message || err}`);
    }
  });

  els.btnPreviewModal.addEventListener("click", () => {
    els.modalCardImg.src = els.cardCanvas.toDataURL("image/png");
    els.imageModal.classList.remove("hidden");
  });

  els.btnCloseImageModal.addEventListener("click", () => {
    els.imageModal.classList.add("hidden");
  });

  els.imageModal.addEventListener("click", (e) => {
    if (e.target === els.imageModal) els.imageModal.classList.add("hidden");
  });

  els.btnCopyPost.addEventListener("click", async () => {
    const cand = state.candidates[state.selectedIndex];
    if (!cand) return;
    const text = formatPost({
      surname: state.surname,
      gender: state.gender,
      bazi: state.baziInfo,
      candidates: [cand]
    });
    await copyToClipboard(text);
    showToast(`📋 已复制「${cand.fullName}」的小红书推文文案！`);
  });

  const handleCopyBazi = async () => {
    if (!state.baziInfo) return;
    const text = formatBaZiReply(state.baziInfo);
    await copyToClipboard(text);
    showToast(`📋 已复制生辰八字简析（${Array.from(text).length}字）`);
  };

  els.btnCopyBaziTop.addEventListener("click", handleCopyBazi);
  els.btnCopyBaziReply.addEventListener("click", handleCopyBazi);

  els.btnCopyReply.addEventListener("click", async () => {
    const text = formatReply({
      surname: state.surname,
      gender: state.gender,
      bazi: state.baziInfo,
      candidates: state.candidates
    });
    await copyToClipboard(text);
    showToast("📋 已复制全部合并回复文案！");
  });

  // 设置面板交互
  let selectedModelDraft = getDeepSeekSettings().model;
  bindSegmented(els.segModel, (val) => {
    selectedModelDraft = val;
  });

  els.btnOpenSettings.addEventListener("click", () => {
    const current = getDeepSeekSettings();
    els.inputApiKey.value = current.apiKey;
    els.inputApiKey.type = "password";
    els.btnToggleKeyVis.textContent = "显示";
    selectedModelDraft = current.model;
    setSegmentedValue(els.segModel, selectedModelDraft);
    els.settingsModal.classList.remove("hidden");
  });

  els.btnToggleKeyVis.addEventListener("click", () => {
    const isPwd = els.inputApiKey.type === "password";
    els.inputApiKey.type = isPwd ? "text" : "password";
    els.btnToggleKeyVis.textContent = isPwd ? "隐藏" : "显示";
  });

  els.btnSaveSettings.addEventListener("click", () => {
    saveDeepSeekSettings({
      apiKey: els.inputApiKey.value,
      model: selectedModelDraft
    });
    refreshApiKeyDot();
    els.settingsModal.classList.add("hidden");
    showToast("偏好设置已保存");
  });

  els.settingsModal.addEventListener("click", (e) => {
    if (e.target === els.settingsModal) {
      els.btnSaveSettings.click();
    }
  });
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator) || !window.isSecureContext) return;

  const hadController = Boolean(navigator.serviceWorker.controller);
  let refreshing = false;

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  navigator.serviceWorker
    .register("./sw.js", { updateViaCache: "none" })
    .then((reg) => {
      reg.update().catch(() => {});
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") {
          reg.update().catch(() => {});
        }
      });
    })
    .catch(() => {
      // ignore local non-https registration failure
    });
}

// 启动初始化并后台预热古籍词库
initEvents();
refreshApiKeyDot();
checkInstallBanner();
registerServiceWorker();
ensureCorpusLoaded().catch(() => {});
