export function buildHashtags({ surname, gender, bazi, candidates }) {
  const tags = [];
  const seen = new Set();

  function addTag(raw) {
    const tag = raw.startsWith("#") ? raw : `#${raw}`;
    if (!seen.has(tag)) {
      seen.add(tag);
      tags.push(tag);
    }
  }

  for (const base of ["从诗词中取名字", "宝宝起名", "诗意起名", "新生儿起名", "古风名字"]) {
    addTag(base);
  }

  const trimmedSurname = (surname || "").trim();
  if (trimmedSurname) {
    addTag(trimmedSurname.endsWith("姓") ? `${trimmedSurname}起名` : `${trimmedSurname}姓起名`);
  }

  if (gender === "女") addTag("女宝宝起名");
  else if (gender === "男") addTag("男宝宝起名");

  for (const item of candidates || []) {
    const src = (item.poemTitle || "").trim();
    if (src.includes("诗经")) addTag("诗经起名");
    else if (
      src.includes("楚辞") ||
      src.includes("屈原") ||
      src.includes("离骚") ||
      src.includes("九歌")
    ) {
      addTag("楚辞起名");
    } else if (src.includes("论语")) addTag("论语起名");
    else if (src.includes("周易") || src.includes("易经")) addTag("周易起名");
    else if (src && src !== "《古典名篇》") addTag("唐诗宋词起名");
  }

  if (bazi) {
    addTag("八字起名");
    const sx = (bazi.shengxiao || "").trim();
    if (sx) addTag(`${sx}宝宝起名`);
  }

  return tags.join(" ");
}

export function formatPost({ surname, gender, bazi, candidates }) {
  const lines = [];
  for (const item of candidates || []) {
    lines.push(`✨【${item.fullName}】`);
    lines.push(`▫️ 拼音读音：${item.pinyin}（平仄：${item.tonePattern}）`);
    if (item.charWuxing?.length) {
      lines.push(`▫️ 汉字五行：${item.charWuxing.join(" + ")}`);
    }
    lines.push(
      `▫️ 典籍出处：${item.poemTitle}`,
      `▫️ 名篇名句：“${item.poemQuote}”`,
      `▫️ 寓意解析：${item.conception}`,
      ""
    );
  }

  lines.push(
    "──────────────────",
    "",
    "👉 如果有想看的其他姓氏，或者需要排八字五行的，可以在【评论区】留下宝宝的【姓氏 + 出生公历/农历时间 + 性别】，看到会逐一回复帮起名哦～",
    "",
    buildHashtags({ surname, gender, bazi, candidates })
  );

  return lines.join("\n");
}

export function formatBaZiReply(bazi) {
  if (!bazi) return "";
  const pillars = (bazi.bazi || []).join(" ");
  const sx = bazi.shengxiao ? `（属${bazi.shengxiao}）` : "";
  const summary = (bazi.summary || "").trim();
  return [`🧭 八字简析：${pillars}${sx}`, summary ? `• ${summary}` : ""]
    .filter(Boolean)
    .join("\n");
}

export function formatSingleNameReply(item, bazi = null) {
  if (!item) return "";
  const wxStr = (item.charWuxing || []).join("/");
  const metaParts = [item.pinyin, bazi && wxStr ? `五行：${wxStr}` : ""].filter(Boolean);
  const header = metaParts.length
    ? `【${item.fullName}】（${metaParts.join("｜")}）`
    : `【${item.fullName}】`;
  return [
    header,
    `• 诗词出处：${item.poemTitle} “${item.poemQuote}”`,
    `• 意境寓意：${item.conception}`
  ].join("\n");
}

export function formatReply({ surname, gender, bazi, candidates }) {
  const top = (candidates || []).slice(0, 3);
  const lines = ["挑了几个，可以参考：\n"];

  for (const item of top) {
    const wxStr = (item.charWuxing || []).join("/");
    const header = bazi
      ? `【${item.fullName}】（五行：${wxStr}）`
      : `【${item.fullName}】（${item.pinyin}）`;
    lines.push(
      header,
      `• 诗词出处：${item.poemTitle} “${item.poemQuote}”`,
      `• 意境寓意：${item.conception}`,
      ""
    );
  }

  if (bazi && bazi.favorableWuxing?.length) {
    const favText = bazi.favorableWuxing.join("、");
    lines.push(
      `💡 八字简析：宝宝日主为【${bazi.dayGan}】(${bazi.dayGanWuxing})，五行宜补【${favText}】，上述名字契合生克平衡。`
    );
  }

  return lines.join("\n").trim();
}
