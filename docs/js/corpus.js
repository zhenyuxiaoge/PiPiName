const BEST_STROKE_NUMBERS = new Set([
  1, 3, 5, 6, 7, 8, 11, 13, 15, 16, 17, 18, 21, 23, 24, 25,
  29, 31, 32, 33, 35, 37, 39, 41, 45, 47, 48, 52, 57, 61, 63, 65, 67, 68, 81
]);

const GENERAL_STROKE_NUMBERS = new Set([27, 38, 42, 55, 58, 71, 72, 73, 77, 78]);

const GOOD_SANCAI = new Set([
  "木木木", "木木火", "木木土", "木火木", "木火土", "木水木", "木水金", "木水水",
  "火木木", "火木火", "火木土", "火火木", "火火土", "火土火", "火土土", "火土金",
  "土火木", "土火火", "土火土", "土土火", "土土土", "土土金", "土金土", "土金金", "土金水",
  "金土火", "金土土", "金土金", "金金土", "金水木", "金水金",
  "水木木", "水木火", "水木土", "水木水", "水金土", "水金水", "水水木", "水水金"
]);

const GENERAL_SANCAI = new Set([
  "木火火", "木土火", "火木水", "火火火", "土木木", "土木火", "土土木",
  "金土木", "金金金", "金金水", "金水水", "水火木", "水土火", "水土土",
  "水土金", "水金金", "水水水"
]);

const FAMOUS_KEYWORDS = [
  "诗经", "楚辞", "论语", "李白", "杜甫", "王维", "苏轼", "辛弃疾",
  "李清照", "白居易", "孟浩然", "柳永", "晏几道", "欧阳修", "秦观", "杜牧", "李商隐"
];

const PING_VOWELS = /[āēīōūǖáéíóúǘĀĒĪŌŪÜÁÉÍÓÚǗ]/;
const ZE_VOWELS = /[ǎěǐǒǔǚàèìòùǜǍĚǏǑǓǙÀÈÌÒÙǛ]/;
const CLAUSE_SPLIT_RE = /[！？，。,.?!；;：:\s\n]+/;

let cachedBundle = null;
let loadingPromise = null;
let recentNames = loadRecentNames();

function loadRecentNames() {
  try {
    const raw = sessionStorage.getItem("pipiname_recent_names");
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveRecentNames() {
  try {
    sessionStorage.setItem("pipiname_recent_names", JSON.stringify(recentNames));
  } catch {
    // ignore storage errors
  }
}

export async function ensureCorpusLoaded() {
  if (cachedBundle) return cachedBundle;
  if (!loadingPromise) {
    loadingPromise = fetch("./assets/corpus_bundle.json?v=5")
      .then((res) => {
        if (!res.ok) throw new Error(`词库加载失败 (${res.status})`);
        return res.json();
      })
      .then((data) => {
        cachedBundle = data;
        return data;
      })
      .catch((err) => {
        loadingPromise = null;
        throw err;
      });
  }
  return loadingPromise;
}

export function markUsed(names) {
  for (const item of names) {
    if (item && !recentNames.includes(item)) {
      recentNames.push(item);
    }
  }
  if (recentNames.length > 45) {
    recentNames = recentNames.slice(recentNames.length - 45);
  }
  saveRecentNames();
}

function wuxingOfNumber(num) {
  switch (num % 10) {
    case 1:
    case 2:
      return "木";
    case 3:
    case 4:
      return "火";
    case 5:
    case 6:
      return "土";
    case 7:
    case 8:
      return "金";
    default:
      return "水";
  }
}

function isStrokeLucky(num, allowGeneral) {
  return BEST_STROKE_NUMBERS.has(num) || (allowGeneral && GENERAL_STROKE_NUMBERS.has(num));
}

function isSancaiLucky(sancai, allowGeneral) {
  return GOOD_SANCAI.has(sancai) || (allowGeneral && GENERAL_SANCAI.has(sancai));
}

function computeValidDoubleStrokes(strokeX, { maxStroke = 14, allowGeneral = false } = {}) {
  const result = new Set();
  for (let st1 = 1; st1 <= maxStroke; st1++) {
    const renGe = strokeX + st1;
    if (!isStrokeLucky(renGe, allowGeneral)) continue;
    for (let st2 = 1; st2 <= maxStroke; st2++) {
      const diGe = st1 + st2;
      const zongGe = strokeX + st1 + st2;
      const waiGe = zongGe - renGe + 1;
      const isLucky =
        isStrokeLucky(diGe, allowGeneral) &&
        isStrokeLucky(zongGe, allowGeneral) &&
        isStrokeLucky(waiGe, allowGeneral);
      const sancai = wuxingOfNumber(strokeX + 1) + wuxingOfNumber(renGe) + wuxingOfNumber(diGe);
      if (isLucky && isSancaiLucky(sancai, allowGeneral)) {
        result.add(`${st1}-${st2}`);
      }
    }
  }
  return result;
}

function computeValidSingleStrokes(strokeX, { maxStroke = 14, allowGeneral = false } = {}) {
  const result = new Set();
  const tianWx = wuxingOfNumber(strokeX + 1);
  for (let st1 = 1; st1 <= maxStroke; st1++) {
    const renGe = strokeX + st1;
    const diGe = st1 + 1;
    const sancai = tianWx + wuxingOfNumber(renGe) + wuxingOfNumber(diGe);
    if (
      isStrokeLucky(renGe, allowGeneral) &&
      isStrokeLucky(diGe, allowGeneral) &&
      isSancaiLucky(sancai, allowGeneral)
    ) {
      result.add(st1);
    }
  }
  return result;
}

function sampleRandom(arr, k) {
  const n = arr.length;
  if (n <= k) return arr.slice();
  const copy = arr.slice();
  for (let i = 0; i < k; i++) {
    const j = i + Math.floor(Math.random() * (n - i));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy.slice(0, k);
}

function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function generatePhonetics(fullName, surname = "") {
  const pyDict = cachedBundle?.pinyin || {};
  const surnameDict = cachedBundle?.surname_pinyin || {};
  const chars = Array.from(fullName);
  const surnameLen = Array.from(surname).length;

  const syllables = [];
  const tones = [];
  chars.forEach((ch, idx) => {
    const raw =
      (idx < surnameLen && surnameDict[ch]) ? surnameDict[ch] : (pyDict[ch] || ch);
    syllables.push(raw);
    if (ZE_VOWELS.test(raw)) {
      tones.push("仄");
    } else if (PING_VOWELS.test(raw)) {
      tones.push("平");
    } else {
      tones.push("平");
    }
  });

  return {
    pinyin: syllables.join(" "),
    tonePattern: tones.join("-")
  };
}

export function lookupWuxing(firstName) {
  const wxDict = cachedBundle?.wuxing || {};
  return Array.from(firstName).map((ch) => wxDict[ch] || "水");
}

function surnameStrokeCount(surname, strokesDict) {
  const chars = Array.from(surname);
  if (chars.length === 0) return 10;
  return chars.reduce((sum, ch) => sum + (strokesDict[ch] || 10), 0);
}

function buildCandidate(firstName, st1, st2, poem, ctx) {
  const tianGe = ctx.strokeX + 1;
  const renGe = ctx.strokeX + st1;
  const diGe = st2 !== null ? st1 + st2 : st1 + 1;
  const sancai = wuxingOfNumber(tianGe) + wuxingOfNumber(renGe) + wuxingOfNumber(diGe);
  const charWx = Array.from(firstName).map((ch) => ctx.corpus.wuxing[ch] || "水");

  const zongGe = st2 !== null ? ctx.strokeX + st1 + st2 : ctx.strokeX + st1;
  const waiGe = st2 !== null ? zongGe - renGe + 1 : 2;
  const allGridBest =
    BEST_STROKE_NUMBERS.has(renGe) &&
    BEST_STROKE_NUMBERS.has(diGe) &&
    (st2 === null || (BEST_STROKE_NUMBERS.has(zongGe) && BEST_STROKE_NUMBERS.has(waiGe)));
  const favList = ctx.bazi?.favorableWuxing || [];
  const favHits = favList.length ? charWx.filter((w) => favList.includes(w)).length : 0;
  const uniqueFavHits = favList.length
    ? new Set(charWx.filter((w) => favList.includes(w))).size
    : 0;

  let score = 75 + Math.floor(Math.random() * 8);
  if (allGridBest) score += 4;
  if (GOOD_SANCAI.has(sancai)) score += 5;
  if (poem.s.includes(ctx.surname)) {
    score += !favList.length || favHits > 0 ? 16 : 5;
  }
  if (FAMOUS_KEYWORDS.some((kw) => poem.t.includes(kw))) score += 6;
  const sentLen = Array.from(poem.s).length;
  if (sentLen >= 10 && sentLen <= 18) score += 3;

  if (ctx.bazi) {
    if (favHits > 0) {
      score += 18 + (uniqueFavHits >= 2 ? 12 : favHits >= 2 ? 4 : 0);
    }
    const uniqueMissHits = new Set(
      charWx.filter((w) => ctx.bazi.missingWuxing.includes(w))
    ).size;
    if (uniqueMissHits > 0) score += 8 * uniqueMissHits;
  }

  const fullName = ctx.surname + firstName;
  const { pinyin, tonePattern } = generatePhonetics(fullName, ctx.surname);
  const sancaiType = GOOD_SANCAI.has(sancai) ? "大吉" : "中吉";

  return {
    id: `${fullName}-${Math.random().toString(36).slice(2, 9)}`,
    firstName,
    lastName: ctx.surname,
    fullName,
    pinyin,
    tonePattern,
    poemTitle: poem.t,
    poemQuote: poem.s,
    conception: "取自古典名篇，数理大吉，文雅清润。",
    blessing: "",
    charWuxing: charWx,
    sancaiConfig: sancai,
    sancaiType,
    score
  };
}

function tryAddSingle(ch1, st1, poem, ctx, candidateMap) {
  if (!ctx.positiveSet.has(ch1) || ctx.recentSet.has(ch1)) return;
  const cand = buildCandidate(ch1, st1, null, poem, ctx);
  const existing = candidateMap.get(ch1);
  if (existing && existing.score >= cand.score) return;
  candidateMap.set(ch1, cand);
}

function tryAddDouble(ch1, st1, ch2, st2, poem, ctx, candidateMap) {
  if (ch1 === ch2 || !ctx.validDoubleStrokes.has(`${st1}-${st2}`)) return;
  const firstName = ch1 + ch2;
  if (ctx.recentSet.has(firstName)) return;
  const gTag = ctx.corpus.names[firstName];
  if (!gTag) return;
  const isGenderFiltered =
    (ctx.gender === "男" || ctx.gender === "女") && gTag !== ctx.gender && gTag !== "双";
  if (isGenderFiltered) return;

  const cand = buildCandidate(firstName, st1, st2, poem, ctx);
  const existing = candidateMap.get(firstName);
  if (existing && existing.score >= cand.score) return;
  candidateMap.set(firstName, cand);
}

function scanClause(clause, poem, ctx, candidateMap) {
  const chars = Array.from(clause);
  const strokes = chars.map((ch) => ctx.corpus.strokes[ch] || 0);
  const len = chars.length;

  for (let i = 0; i < len; i++) {
    if (strokes[i] <= 0) continue;
    if (ctx.validSingleStrokes.has(strokes[i])) {
      tryAddSingle(chars[i], strokes[i], poem, ctx, candidateMap);
    }
    const upperJ = Math.min(i + 6, len);
    for (let j = i + 1; j < upperJ; j++) {
      if (strokes[j] <= 0) continue;
      tryAddDouble(chars[i], strokes[i], chars[j], strokes[j], poem, ctx, candidateMap);
      tryAddDouble(chars[j], strokes[j], chars[i], strokes[i], poem, ctx, candidateMap);
    }
  }
}

function hasFavorableWuxing(item, favList) {
  return item.charWuxing.some((w) => favList.includes(w));
}

function selectDiverseTop(candidateMap, limit, bazi) {
  const values = shuffleInPlace(Array.from(candidateMap.values()));
  values.sort((a, b) => b.score - a.score);

  const pool = [];
  const titleCount = new Map();
  const favList = bazi?.favorableWuxing || [];

  if (favList.length > 0) {
    const favItems = values.filter((item) => hasFavorableWuxing(item, favList));
    const otherItems = values.filter((item) => !hasFavorableWuxing(item, favList));
    const picked = new Set();

    const tryAdd = (item) => {
      if (picked.has(item.firstName)) return false;
      const cnt = titleCount.get(item.poemTitle) || 0;
      if (cnt >= 2) return false;
      picked.add(item.firstName);
      pool.push(item);
      titleCount.set(item.poemTitle, cnt + 1);
      return true;
    };

    if (favList.length >= 2) {
      // 1. 优先收录同时覆盖 2 种及以上喜用五行的双补佳名（如金+水、金+木）
      const dualCap = Math.floor(limit * 0.4);
      for (const item of favItems) {
        if (pool.length >= dualCap) break;
        const distinctCnt = new Set(item.charWuxing.filter((w) => favList.includes(w))).size;
        if (distinctCnt >= 2) tryAdd(item);
      }

      // 2. 对每种喜用五行轮询分配名额，防止水/木/火高频词淹没金/土
      const buckets = favList.map((wx) => favItems.filter((item) => item.charWuxing.includes(wx)));
      const cursors = favList.map(() => 0);
      let progressed = true;
      while (pool.length < limit && progressed) {
        progressed = false;
        for (let b = 0; b < buckets.length && pool.length < limit; b++) {
          const bucket = buckets[b];
          while (cursors[b] < bucket.length) {
            const candidate = bucket[cursors[b]++];
            if (tryAdd(candidate)) {
              progressed = true;
              break;
            }
          }
        }
      }
    } else {
      for (const item of favItems) {
        tryAdd(item);
        if (pool.length >= limit) break;
      }
    }

    const minFavPool = Math.min(limit, 12);
    if (pool.length < minFavPool) {
      for (const item of otherItems) {
        tryAdd(item);
        if (pool.length >= minFavPool) break;
      }
    }
    return pool;
  }

  for (const item of values) {
    const cnt = titleCount.get(item.poemTitle) || 0;
    if (cnt >= 2) continue;
    pool.push(item);
    titleCount.set(item.poemTitle, cnt + 1);
    if (pool.length >= limit) break;
  }
  return pool;
}

function scanPoemsIntoMap(poems, ctx, candidateMap) {
  for (const poem of poems) {
    const clauses = poem.s.split(CLAUSE_SPLIT_RE);
    for (const clause of clauses) {
      if (Array.from(clause).length >= 2) {
        scanClause(clause, poem, ctx, candidateMap);
      }
    }
  }
}

export async function searchCandidatePool({ surname, gender, bazi, poolSize = 85 }) {
  const corpus = await ensureCorpusLoaded();
  const strokeX = surnameStrokeCount(surname, corpus.strokes);
  const favList = bazi?.favorableWuxing || [];
  const hasFav = favList.length > 0;
  const maxStroke = hasFav ? 16 : 14;

  const ctx = {
    surname,
    gender,
    strokeX,
    validDoubleStrokes: computeValidDoubleStrokes(strokeX, { maxStroke, allowGeneral: false }),
    validSingleStrokes: computeValidSingleStrokes(strokeX, { maxStroke, allowGeneral: false }),
    positiveSet: new Set(corpus.positive_single),
    recentSet: new Set(recentNames),
    bazi,
    corpus
  };

  const candidateMap = new Map();
  const matchingSurnamePoems = corpus.poems.filter((p) => p.s.includes(surname));
  const surnamePoems = sampleRandom(matchingSurnamePoems, hasFav ? 60 : 40);
  const randomSubset = sampleRandom(corpus.poems, hasFav ? 2500 : 1500);
  scanPoemsIntoMap(surnamePoems.concat(randomSubset), ctx, candidateMap);

  if (hasFav) {
    const minPerElem = Math.max(14, Math.floor(Math.min(poolSize, 48) / favList.length));
    const allCands = Array.from(candidateMap.values());
    const needsMoreRecall = favList.some(
      (wx) => allCands.filter((c) => c.charWuxing.includes(wx)).length < minPerElem
    );

    if (needsMoreRecall) {
      ctx.validDoubleStrokes = computeValidDoubleStrokes(strokeX, {
        maxStroke: 16,
        allowGeneral: true
      });
      ctx.validSingleStrokes = computeValidSingleStrokes(strokeX, {
        maxStroke: 16,
        allowGeneral: true
      });
      const extraSubset = sampleRandom(corpus.poems, 4500);
      scanPoemsIntoMap(surnamePoems.concat(extraSubset), ctx, candidateMap);
    }
  }

  return selectDiverseTop(candidateMap, poolSize, bazi);
}

export async function analyzeCustomPoem(surname, customPoem, bazi = null) {
  const corpus = await ensureCorpusLoaded();
  const strokeX = surnameStrokeCount(surname, corpus.strokes);
  const hasFav = Boolean(bazi?.favorableWuxing?.length);
  const validDouble = computeValidDoubleStrokes(strokeX, {
    maxStroke: hasFav ? 16 : 14,
    allowGeneral: hasFav
  });
  const validSingle = computeValidSingleStrokes(strokeX, {
    maxStroke: hasFav ? 16 : 14,
    allowGeneral: hasFav
  });

  const rawChars = Array.from(customPoem).filter((ch) => corpus.strokes[ch] != null);
  const uniqueChars = Array.from(new Set(rawChars));
  const charDetails = uniqueChars
    .map((ch) => `${ch}(${corpus.strokes[ch] || 0}画,五行:${corpus.wuxing[ch] || "水"})`)
    .join("、");

  const luckyPairs = [];
  for (let i = 0; i < rawChars.length; i++) {
    const ch1 = rawChars[i];
    const st1 = corpus.strokes[ch1] || 0;
    if (validSingle.has(st1) && !luckyPairs.includes(ch1)) {
      luckyPairs.push(ch1);
    }
    for (let j = 0; j < rawChars.length; j++) {
      if (i === j) continue;
      const ch2 = rawChars[j];
      const st2 = corpus.strokes[ch2] || 0;
      if (ch1 !== ch2 && validDouble.has(`${st1}-${st2}`)) {
        const pair = ch1 + ch2;
        if (!luckyPairs.includes(pair)) luckyPairs.push(pair);
      }
    }
  }

  if (hasFav) {
    const favList = bazi.favorableWuxing;
    luckyPairs.sort((a, b) => {
      const aHit = Array.from(a).filter((ch) => favList.includes(corpus.wuxing[ch] || "水")).length;
      const bHit = Array.from(b).filter((ch) => favList.includes(corpus.wuxing[ch] || "水")).length;
      return bHit - aHit;
    });
  }

  const luckyHint =
    luckyPairs.length === 0
      ? "可自由从该诗句中提炼 1~2 字自然美名"
      : `其中三才五格数理尤佳的字词组合有：${luckyPairs.slice(0, 25).join("、")}（可优先从中挑选读音与寓意自然优美者，亦可从该句诗中自由组合其他好名）`;

  return `诗句各字康熙笔画与五行：${charDetails}。\n数理参考：${luckyHint}。`;
}

export async function extractCandidatesFromCustomPoem({
  surname,
  customPoem,
  bazi = null,
  count = 3
}) {
  const corpus = await ensureCorpusLoaded();
  const strokeX = surnameStrokeCount(surname, corpus.strokes);
  const favList = bazi?.favorableWuxing || [];
  const hasFav = favList.length > 0;
  const validDouble = computeValidDoubleStrokes(strokeX, {
    maxStroke: hasFav ? 16 : 14,
    allowGeneral: hasFav
  });
  const validSingle = computeValidSingleStrokes(strokeX, {
    maxStroke: hasFav ? 16 : 14,
    allowGeneral: hasFav
  });
  const chars = Array.from(customPoem).filter(
    (ch) => corpus.strokes[ch] != null && !surname.includes(ch)
  );

  const names = [];
  for (let i = 0; i < chars.length; i++) {
    const c1 = chars[i];
    const st1 = corpus.strokes[c1] || 0;
    for (let j = i + 1; j < chars.length; j++) {
      const c2 = chars[j];
      const st2 = corpus.strokes[c2] || 0;
      if (c1 !== c2 && validDouble.has(`${st1}-${st2}`) && !names.includes(c1 + c2)) {
        names.push(c1 + c2);
      }
    }
    if (validSingle.has(st1) && !names.includes(c1)) {
      names.push(c1);
    }
  }

  const hasFavInNames =
    hasFav &&
    names.some((fn) => Array.from(fn).some((ch) => favList.includes(corpus.wuxing[ch] || "水")));
  const hasFavInPoem =
    hasFav && chars.some((ch) => favList.includes(corpus.wuxing[ch] || "水"));

  if (names.length === 0 || (hasFavInPoem && !hasFavInNames)) {
    for (let i = 0; i < chars.length; i++) {
      for (let j = i + 1; j < chars.length; j++) {
        if (chars[i] !== chars[j]) {
          const pair = chars[i] + chars[j];
          if (!names.includes(pair)) names.push(pair);
        }
      }
    }
  }

  if (hasFav) {
    names.sort((a, b) => {
      const aHit = Array.from(a).filter((ch) => favList.includes(corpus.wuxing[ch] || "水")).length;
      const bHit = Array.from(b).filter((ch) => favList.includes(corpus.wuxing[ch] || "水")).length;
      return bHit - aHit;
    });
  }

  return names.slice(0, count).map((fn) => {
    const fullName = surname + fn;
    const { pinyin, tonePattern } = generatePhonetics(fullName, surname);
    return {
      id: `${fullName}-${Math.random().toString(36).slice(2, 9)}`,
      firstName: fn,
      lastName: surname,
      fullName,
      pinyin,
      tonePattern,
      poemTitle: "《古典名篇》",
      poemQuote: customPoem,
      conception: "取自指定诗句，数理谐和，意境清雅。",
      blessing: "",
      charWuxing: lookupWuxing(fn),
      sancaiConfig: "大吉",
      sancaiType: "大吉",
      score: 96
    };
  });
}
