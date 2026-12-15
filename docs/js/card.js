const CARD_WIDTH = 1079;
const CARD_HEIGHT = 1344;

const COLOR_SEAL_RED = "#BA342A";
const COLOR_INK_MAIN = "#202226";
const COLOR_INK_SUB = "#5A5E66";
const COLOR_INK_LIGHT = "#787D85";
const COLOR_DIVIDER = "#AA9682";

const SERIF_STACK =
  '"Songti SC", "STSong", "Noto Serif SC", "Source Han Serif SC", "Hiragino Mincho ProN", Georgia, serif';

let bgImagePromise = null;
let sealImagePromise = null;

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`图片加载失败: ${src}`));
    img.src = src;
  });
}

function getAssets() {
  if (!bgImagePromise) bgImagePromise = loadImage("./assets/canva_bg.png");
  if (!sealImagePromise) sealImagePromise = loadImage("./assets/seal_youxianzeming.png");
  return Promise.all([bgImagePromise, sealImagePromise]);
}

function wrapText(ctx, text, maxWidth) {
  const lines = [];
  let current = "";
  for (const ch of Array.from(text)) {
    const test = current + ch;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = ch;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function formatSourceTitle(rawTitle) {
  const trimmed = (rawTitle || "").trim();
  if (trimmed.includes("《") && trimmed.includes("》")) {
    return `——  ${trimmed}`;
  }
  return `——  《${trimmed || "古典名篇"}》`;
}

function extractShortConception(raw) {
  const clean = (raw || "").trim();
  if (!clean) return "";
  const parts = clean
    .split(/[。！!？?]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) return clean;
  return `${parts.slice(0, 2).join("。")}。`;
}

export async function renderCardToCanvas(canvas, candidate, bazi) {
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext("2d");

  // 1. 绘制水墨宣纸底图
  try {
    const [bgImg, sealImg] = await getAssets();
    ctx.drawImage(bgImg, 0, 0, CARD_WIDTH, CARD_HEIGHT);
    drawTypography(ctx, candidate, bazi);
    // 右下角压角“有仙则名”篆刻大印
    const targetW = 96;
    const targetH = Math.round((targetW * sealImg.naturalHeight) / sealImg.naturalWidth);
    ctx.drawImage(sealImg, CARD_WIDTH - 165, CARD_HEIGHT - 270, targetW, targetH);
  } catch {
    ctx.fillStyle = "#F7F5EE";
    ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
    drawTypography(ctx, candidate, bazi);
  }
}

function drawTypography(ctx, candidate, bazi) {
  const centerX = Math.floor(CARD_WIDTH / 2) + 10;
  let currY = 260;

  ctx.textBaseline = "top";

  // 1. 顶部徽标
  const badgeText =
    bazi && bazi.favorableWuxing?.length
      ? `✦   五 行 喜 补【${bazi.favorableWuxing.join("、")}】   ·   三 才 祥 和   ✦`
      : "✦   国 学 典 藏   ·   吉 祥 嘉 名   ✦";

  ctx.font = `400 22px ${SERIF_STACK}`;
  ctx.fillStyle = COLOR_INK_LIGHT;
  ctx.textAlign = "center";
  ctx.fillText(badgeText, centerX, currY);
  currY += 22 + 26;

  // 2. 姓名大字
  const spacedName = Array.from(candidate.fullName).join("   ");
  ctx.font = `700 92px ${SERIF_STACK}`;
  ctx.fillStyle = COLOR_INK_MAIN;
  ctx.fillText(spacedName, centerX, currY);
  currY += 92 + 20;

  // 3. 拼音与平仄
  const toneDesc = `${candidate.pinyin}   ·   平仄：${candidate.tonePattern}`;
  ctx.font = `400 24px ${SERIF_STACK}`;
  ctx.fillStyle = COLOR_INK_SUB;
  ctx.fillText(toneDesc, centerX, currY);
  currY += 24 + 22;

  // 4. 古雅装饰线
  ctx.font = `300 21px ${SERIF_STACK}`;
  ctx.fillStyle = COLOR_DIVIDER;
  ctx.fillText("—   ·   ◇   ·   —", centerX, currY);
  currY += 21 + 26;

  // 5. 诗词原句（朱砂红高亮姓名汉字）
  const cleanQuote = (candidate.poemQuote || "")
    .replace(/[「」]/g, "")
    .replace(/^[，。！？]+|[，。！？]+$/g, "");
  const quoteText = `“${cleanQuote}”`;
  const highlightSet = new Set(Array.from(candidate.fullName));

  ctx.font = `500 36px ${SERIF_STACK}`;
  const quoteLines = wrapText(ctx, quoteText, 690);
  ctx.textAlign = "left";

  for (const line of quoteLines) {
    const chars = Array.from(line);
    const widths = chars.map((ch) => {
      ctx.font = `${highlightSet.has(ch) ? 700 : 500} 36px ${SERIF_STACK}`;
      return ctx.measureText(ch).width;
    });
    const totalW = widths.reduce((a, b) => a + b, 0);
    let x = centerX - totalW / 2;

    chars.forEach((ch, idx) => {
      const isHighlight = highlightSet.has(ch);
      ctx.font = `${isHighlight ? 700 : 500} 36px ${SERIF_STACK}`;
      ctx.fillStyle = isHighlight ? COLOR_SEAL_RED : COLOR_INK_MAIN;
      ctx.fillText(ch, x, currY);
      x += widths[idx];
    });

    currY += 36 + 14;
  }
  currY += 8;

  // 6. 诗词出处
  ctx.textAlign = "center";
  ctx.font = `400 24px ${SERIF_STACK}`;
  ctx.fillStyle = COLOR_INK_SUB;
  ctx.fillText(formatSourceTitle(candidate.poemTitle), centerX + 120, currY);
  currY += 24 + 36;

  // 7. 意境寄语
  const shortConception = extractShortConception(candidate.conception);
  if (shortConception) {
    ctx.font = `400 24px ${SERIF_STACK}`;
    ctx.fillStyle = COLOR_INK_SUB;
    const concLines = wrapText(ctx, shortConception, 630).slice(0, 3);
    for (const cl of concLines) {
      ctx.fillText(cl, centerX, currY);
      currY += 24 + 12;
    }
  }
}

function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("生成图片数据失败"));
    }, "image/png");
  });
}

export async function exportCardImage(canvas, candidate) {
  const blob = await canvasToBlob(canvas);
  const fileName = `${candidate.fullName}_小红书卡片.png`;
  const file = new File([blob], fileName, { type: "image/png" });

  // iOS Safari / 主屏幕 PWA：优先调起系统原生分享面板（点“存储图像”即写入系统相册）
  const isTouchApple =
    /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  if (isTouchApple && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        files: [file],
        title: `${candidate.fullName} · 有仙则名`
      });
      return { mode: "share" };
    } catch (err) {
      if (err && err.name === "AbortError") {
        return { mode: "cancelled" };
      }
      // 其他异常降级到下载或长按预览
    }
  }

  // 桌面浏览器及降级通道：直接触发高清 PNG 下载
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return { mode: "download", blobUrl: url };
}
