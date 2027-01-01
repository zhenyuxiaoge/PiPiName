import {
  analyzeCustomPoem,
  ensureCorpusLoaded,
  extractCandidatesFromCustomPoem,
  generatePhonetics,
  lookupWuxing,
  markUsed,
  searchCandidatePool
} from "./corpus.js?v=5";

const DEFAULT_BASE_URL = "https://api.deepseek.com";
const KEY_STORAGE = "deepseek_api_key";
const MODEL_STORAGE = "deepseek_model";

export function getDeepSeekSettings() {
  return {
    apiKey: localStorage.getItem(KEY_STORAGE) || "",
    model: localStorage.getItem(MODEL_STORAGE) || "deepseek-chat"
  };
}

export function saveDeepSeekSettings({ apiKey, model }) {
  localStorage.setItem(KEY_STORAGE, (apiKey || "").trim());
  localStorage.setItem(MODEL_STORAGE, model || "deepseek-chat");
}

function buildSystemPrompt(bazi) {
  const favList = bazi?.favorableWuxing || [];
  const hasBaZi = favList.length > 0;
  const favText = favList.join("、");
  const primaryFav = favList[0] || "";
  const multiFavHint =
    favList.length >= 2
      ? `（其中排首位的【${primaryFav}】尤为关键，请确保入选名字重点补益【${primaryFav}】或兼补多种喜用五行，切勿全部偏向单一常见五行）`
      : "";
  const coreRules = hasBaZi
    ? [
        `3. 【八字喜用铁律】：当前宝宝喜用五行为【${favText}】${multiFavHint}，你挑选的每一个名字必须包含五行属【${favText}】的汉字，并在赏析中自然点明五行补益之妙！`,
        "4. 【融姓入诗加分】：在满足八字喜用五行的前提下，若候选池中标有【★融姓入诗加分】的名字读起来自然优美，可优先入选并点明其融姓入诗之妙。"
      ]
    : [
        "3. 【融姓入诗优先】：若候选池中标有【★融姓入诗加分】的名字（即原诗句中恰好含有宝宝的姓氏汉字）且读起来自然优美，请优先入选并点明其融姓入诗之妙！",
        "4. 【纯享诗意】：当前为纯姓氏诗词起名模式，解说中切勿提及任何“生辰八字”或“补八字之缺”，完全聚焦于古典诗词意境与文字美感。"
      ];

  return [
    "你是一位精通中华传统国学、古典诗词文学审美与起名学的高级大师。",
    "下方提供的候选列表，是我们已经通过【康熙字典三才五格数理】与【真实古籍原句检索】严格海选出的候选名池。",
    "请你从中优中选优，挑选出最自然、最好听、最有书卷气的名字，并为它们撰写意境赏析：",
    "1. 【严守候选池】：你挑选的 `first_name` 必须 100% 来自下方提供的候选列表！",
    "2. 【名句择优升级】：如果某个入选的 `first_name`，在中华千古名篇（如《诗经》《楚辞》《唐诗三百首》《宋词》名家名篇）中有另一句**更广为人知、寓意更优美、且同样 100% 原封不动包含该名字所有汉字**的名句，请将 `poem_title` 和 `poem_quote` 升级替换为那句更有名的千古名句！如果候选池自带的原句已经足够有名且优美，则直接保留候选池原句。",
    ...coreRules,
    "5. 【自然至上，篇目多样】：剔除任何有凑字感或违和感的组合；入选名字必须分别来自不同的诗词篇目，绝不重复同一首诗！",
    "6. 【严格 JSON 格式】：只输出一个纯净的合法 JSON，不要包含任何 markdown 或多余字符。"
  ].join("\n");
}

function buildUserPrompt({ pool, surname, gender, bazi, preference, count }) {
  const poolLines = pool
    .map((item, idx) => {
      const wxStr = item.charWuxing.join("/");
      const bonusTag = item.poemQuote.includes(surname) ? "【★融姓入诗加分】" : "";
      return `${idx + 1}. 姓名：${item.fullName}（first_name：${item.firstName}，五行：${wxStr}，三才：${item.sancaiConfig}）｜出处：${item.poemTitle}｜原句：“${item.poemQuote}” ${bonusTag}`;
    })
    .join("\n");

  const baziDesc = bazi
    ? `四柱八字：${bazi.bazi.join(" ")}，日主【${bazi.dayGan}】(${bazi.dayGanWuxing})，喜用五行：【${bazi.favorableWuxing.join("、")}】`
    : "纯姓氏诗词起名模式（不限生辰八字，解说中请勿提及八字补缺）";

  const genderDesc = gender === "男" || gender === "女" ? gender : "男女皆宜";
  const prefText = preference || "自然典雅，字形简净，意境深远";

  return `请从以下 ${pool.length} 个已通过五格数理与古籍原句校验的候选池中，为【${surname}】姓宝宝精选出最惊艳的 ${count} 个名字：
- 性别倾向：${genderDesc}
- 命理背景：${baziDesc}
- 用户偏好：${prefText}

【真实古籍候选池】：
${poolLines}

请返回如下 JSON 格式（无 markdown 代码块）：
{
  "selected": [
    {
      "first_name": "入选的名字（不含姓氏，必须在候选池中）",
      "pinyin": "完整姓名的带声调拼音（首字母大写空格分隔）",
      "tone_pattern": "完整姓名的平仄调式（如 平-平-仄）",
      "poem_title": "最佳出处篇名与作者（若有更有名的千古名句包含该名字，可升级替换）",
      "poem_quote": "最佳诗词原句（必须100%包含 first_name 的每一个字）",
      "conception": "典雅真诚的诗词意境与名字解析",
      "blessing": "对孩子的人生品格寄语"
    }
  ]
}`;
}

function extractJSONString(rawContent) {
  let cleaned = (rawContent || "").trim();
  if (cleaned.startsWith("```")) {
    const lines = cleaned.split("\n");
    if (lines.length >= 2) {
      cleaned = lines.slice(1, -1).join("\n");
    }
  }
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace !== -1 && firstBrace <= lastBrace) {
    return cleaned.slice(firstBrace, lastBrace + 1);
  }
  return cleaned;
}

async function postChatCompletions({ apiKey, model, systemPrompt, userPrompt, temperature }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  try {
    const payload = {
      model,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
      ]
    };
    if (!model.includes("reasoner")) {
      payload.temperature = temperature;
    }

    const res = await fetch(`${DEFAULT_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    if (!res.ok) {
      throw new Error(`DeepSeek HTTP ${res.status}`);
    }
    const data = await res.json();
    const rawContent = data?.choices?.[0]?.message?.content;
    if (!rawContent) {
      throw new Error("DeepSeek 返回内容为空");
    }
    return JSON.parse(extractJSONString(rawContent));
  } finally {
    clearTimeout(timer);
  }
}

function mergeSelected(parsed, pool, count, bazi = null) {
  const poolByName = new Map(pool.map((item) => [item.firstName, item]));
  const results = [];
  const selectedList = Array.isArray(parsed?.selected) ? parsed.selected : [];

  for (const dto of selectedList) {
    const fn = dto?.first_name;
    if (!fn || !poolByName.has(fn) || results.some((r) => r.firstName === fn)) continue;

    const base = poolByName.get(fn);
    const fullConception = [dto.conception, dto.blessing]
      .map((s) => (s || "").trim())
      .filter(Boolean)
      .join(" ");

    let chosenTitle = base.poemTitle;
    let chosenQuote = base.poemQuote;
    if (
      dto.poem_quote &&
      dto.poem_title &&
      Array.from(base.firstName).every((ch) => dto.poem_quote.includes(ch))
    ) {
      chosenTitle = dto.poem_title;
      chosenQuote = dto.poem_quote;
    }

    results.push({
      ...base,
      pinyin: dto.pinyin?.trim() ? dto.pinyin.trim() : base.pinyin,
      tonePattern: dto.tone_pattern?.trim() ? dto.tone_pattern.trim() : base.tonePattern,
      poemTitle: chosenTitle,
      poemQuote: chosenQuote,
      conception: fullConception || base.conception,
      blessing: dto.blessing || ""
    });
  }

  const favList = bazi?.favorableWuxing || [];
  let orderedPool = pool;
  if (favList.length > 0) {
    const favRank = (item) => {
      const uniqueHits = new Set(item.charWuxing.filter((w) => favList.includes(w))).size;
      const hitsPrimary = item.charWuxing.includes(favList[0]) ? 1 : 0;
      return uniqueHits * 2 + hitsPrimary;
    };
    const matchesFav = (item) => item.charWuxing.some((w) => favList.includes(w));
    results.sort((a, b) => favRank(b) - favRank(a));
    orderedPool = pool
      .filter(matchesFav)
      .sort((a, b) => favRank(b) - favRank(a) || b.score - a.score)
      .concat(pool.filter((item) => !matchesFav(item)));
  }

  for (const item of orderedPool) {
    if (results.length >= count) break;
    if (!results.some((r) => r.firstName === item.firstName)) {
      results.push(item);
    }
  }

  return results.slice(0, count);
}

async function generateFromCustomPoem({ surname, customPoem, gender, bazi, preference, count }) {
  await ensureCorpusLoaded();
  const { apiKey, model } = getDeepSeekSettings();
  const trimmedKey = apiKey.trim();

  if (!trimmedKey) {
    const candidates = await extractCandidatesFromCustomPoem({ surname, customPoem, bazi, count });
    return { candidates, usedLLM: false, reason: "no_key" };
  }

  const analysis = await analyzeCustomPoem(surname, customPoem, bazi);
  const genderDesc = gender === "男" || gender === "女" ? gender : "男女皆宜";
  const baziDesc = bazi
    ? `四柱八字：${bazi.bazi.join(" ")}，喜用五行：【${bazi.favorableWuxing.join("、")}】`
    : "纯姓氏诗词起名模式（解说中请勿提及八字或五行补缺）";

  const sysPrompt = [
    "你是一位精通中华传统国学、古典诗词文学审美与起名学的高级大师。",
    `用户指定了一句特定的诗词原句，请你**严格仅从这句指定诗句的汉字中**，为【${surname}】姓宝宝提炼出 ${count + 2} 个最自然、最好听、最有书卷气的名字（单字名或双字名均可，支持正序提取与优美倒装）：`,
    "1. 【100% 出自指定诗句（铁律）】：你提炼的 `first_name` 中的每一个汉字，都必须原封不动地出现在用户输入的指定诗句中！绝不允许使用诗句以外的任何字！",
    "2. 【自动识别篇名作者】：请准确识别该句诗所属的古典诗词篇名与作者填入 `poem_title`（如《山居秋暝》王维），并在 `poem_quote` 中填入完整的规范名句。",
    `3. 【融姓之妙】：若该诗句中恰好包含姓氏【${surname}】，请重点考量融姓入诗的浑然天成之美。`,
    bazi?.favorableWuxing?.length
      ? `4. 【契合八字】：若该指定诗句中包含五行属【${bazi.favorableWuxing.join("、")}】的汉字，请优先提炼包含喜用五行字的名字。`
      : "4. 【纯享诗意】：解说聚焦诗词意境与文字美感，请勿提及生辰八字。",
    "5. 【解说典雅】：只输出纯净 JSON，不要包含 markdown 代码块。"
  ].join("\n");

  const usrPrompt = `请从以下指定诗句中为【${surname}】姓宝宝提炼 ${count + 2} 个好名字：
- 指定诗句：“${customPoem}”
- 姓氏：${surname}
- 性别倾向：${genderDesc}
- 命理背景：${baziDesc}
- 偏好：${preference || "自然典雅，字形简净"}
- 本地康熙数理分析：${analysis}

请返回如下 JSON 格式（无 markdown 代码块）：
{
  "selected": [
    {
      "first_name": "从该诗句中提炼的名字（1或2个汉字，不含姓氏，必须100%出现在指定诗句中）",
      "pinyin": "完整姓名的带声调拼音（首字母大写空格分隔）",
      "tone_pattern": "完整姓名的平仄调式（如 平-平-仄）",
      "poem_title": "该诗句的篇名与作者",
      "poem_quote": "完整规范的该句诗词原句",
      "conception": "典雅真诚的诗词意境与名字解析",
      "blessing": "对孩子的人生品格寄语"
    }
  ]
}`;

  try {
    const parsed = await postChatCompletions({
      apiKey: trimmedKey,
      model,
      systemPrompt: sysPrompt,
      userPrompt: usrPrompt,
      temperature: 0.7
    });

    const validDTOs = (parsed?.selected || []).filter(
      (dto) =>
        dto?.first_name &&
        Array.from(dto.first_name).every((ch) => customPoem.includes(ch))
    );

    if (validDTOs.length === 0) {
      const candidates = await extractCandidatesFromCustomPoem({
        surname,
        customPoem,
        bazi,
        count
      });
      return { candidates, usedLLM: false, reason: "empty_valid" };
    }

    const favList = bazi?.favorableWuxing || [];
    if (favList.length > 0) {
      validDTOs.sort((a, b) => {
        const aHit = lookupWuxing(a.first_name).filter((w) => favList.includes(w)).length;
        const bHit = lookupWuxing(b.first_name).filter((w) => favList.includes(w)).length;
        return bHit - aHit;
      });
    }

    const candidates = validDTOs.slice(0, count).map((dto) => {
      const fullName = surname + dto.first_name;
      const fallbackPhonetics = generatePhonetics(fullName, surname);
      const fullConception = [dto.conception, dto.blessing]
        .map((s) => (s || "").trim())
        .filter(Boolean)
        .join(" ");

      return {
        id: `${fullName}-${Math.random().toString(36).slice(2, 9)}`,
        firstName: dto.first_name,
        lastName: surname,
        fullName,
        pinyin: dto.pinyin?.trim() ? dto.pinyin.trim() : fallbackPhonetics.pinyin,
        tonePattern: dto.tone_pattern?.trim()
          ? dto.tone_pattern.trim()
          : fallbackPhonetics.tonePattern,
        poemTitle: dto.poem_title || "《古典名篇》",
        poemQuote: dto.poem_quote || customPoem,
        conception: fullConception || "取自指定诗句，数理谐和，意境清雅。",
        blessing: dto.blessing || "",
        charWuxing: lookupWuxing(dto.first_name),
        sancaiConfig: "大吉",
        sancaiType: "大吉",
        score: 98
      };
    });

    return { candidates, usedLLM: true };
  } catch (err) {
    const candidates = await extractCandidatesFromCustomPoem({ surname, customPoem, bazi, count });
    return { candidates, usedLLM: false, reason: err.message };
  }
}

export async function generateNames({
  surname,
  gender,
  bazi,
  preference = "自然典雅，字形简净，意境深远",
  customPoem = "",
  count = 3
}) {
  const trimmedPoem = customPoem.trim();
  if (trimmedPoem) {
    return generateFromCustomPoem({
      surname,
      customPoem: trimmedPoem,
      gender,
      bazi,
      preference,
      count
    });
  }

  const pool = await searchCandidatePool({
    surname,
    gender,
    bazi,
    poolSize: 85
  });

  if (pool.length === 0) {
    return { candidates: [], usedLLM: false };
  }

  const { apiKey, model } = getDeepSeekSettings();
  const trimmedKey = apiKey.trim();

  if (!trimmedKey) {
    const fallback = pool.slice(0, count);
    markUsed(fallback.map((c) => c.firstName));
    return { candidates: fallback, usedLLM: false, reason: "no_key" };
  }

  try {
    const parsed = await postChatCompletions({
      apiKey: trimmedKey,
      model,
      systemPrompt: buildSystemPrompt(bazi),
      userPrompt: buildUserPrompt({ pool, surname, gender, bazi, preference, count }),
      temperature: 0.8
    });

    const selected = mergeSelected(parsed, pool, count, bazi);
    markUsed(selected.map((c) => c.firstName));
    return { candidates: selected, usedLLM: true };
  } catch (err) {
    const fallback = pool.slice(0, count);
    markUsed(fallback.map((c) => c.firstName));
    return { candidates: fallback, usedLLM: false, reason: err.message };
  }
}
