export interface DestinationEntry {
  zh: string;
  region: string;
  en: string;
  aliases?: string[];
}

export interface DestinationResolution {
  valid: boolean;
  displayLabel?: string;
  cityZh?: string;
  watermarkEn?: string;
  correctedFrom?: string;
  errorMessage?: string;
}

export const DESTINATION_CATALOG: DestinationEntry[] = [
  // China & Greater China
  { zh: '上海', region: '中国', en: 'SHANGHAI', aliases: ['sh', 'shangai', 'shnaghai', '上嗨', '魔都'] },
  { zh: '北京', region: '中国', en: 'BEIJING', aliases: ['bj', 'peking', 'beijng', '被京'] },
  { zh: '杭州', region: '中国', en: 'HANGZHOU', aliases: ['hz', 'hangzou'] },
  { zh: '成都', region: '中国', en: 'CHENGDU', aliases: ['cd', 'chegndu'] },
  { zh: '重庆', region: '中国', en: 'CHONGQING', aliases: ['cq', 'chonqing'] },
  { zh: '广州', region: '中国', en: 'GUANGZHOU', aliases: ['gz', 'canton'] },
  { zh: '深圳', region: '中国', en: 'SHENZHEN', aliases: ['sz', 'shenzen'] },
  { zh: '西安', region: '中国', en: 'XIAN', aliases: ['xa', "xi'an"] },
  { zh: '南京', region: '中国', en: 'NANJING', aliases: ['nj'] },
  { zh: '苏州', region: '中国', en: 'SUZHOU', aliases: ['suzhou'] },
  { zh: '厦门', region: '中国', en: 'XIAMEN', aliases: ['xm', 'amoy'] },
  { zh: '青岛', region: '中国', en: 'QINGDAO', aliases: ['qd', 'tsingtao'] },
  { zh: '大连', region: '中国', en: 'DALIAN' },
  { zh: '三亚', region: '中国', en: 'SANYA' },
  { zh: '海口', region: '中国', en: 'HAIKOU' },
  { zh: '大理', region: '云南', en: 'DALI' },
  { zh: '丽江', region: '云南', en: 'LIJIANG' },
  { zh: '香格里拉', region: '云南', en: 'SHANGRILA' },
  { zh: '昆明', region: '云南', en: 'KUNMING' },
  { zh: '拉萨', region: '西藏', en: 'LHASA' },
  { zh: '新疆', region: '中国', en: 'XINJIANG' },
  { zh: '桂林', region: '广西', en: 'GUILIN' },
  { zh: '长沙', region: '湖南', en: 'CHANGSHA' },
  { zh: '武汉', region: '湖北', en: 'WUHAN' },
  { zh: '天津', region: '中国', en: 'TIANJIN' },
  { zh: '哈尔滨', region: '黑龙江', en: 'HARBIN' },
  { zh: '珠海', region: '广东', en: 'ZHUHAI' },
  { zh: '景德镇', region: '江西', en: 'JINGDEZHEN' },
  { zh: '黄山', region: '安徽', en: 'HUANGSHAN' },
  { zh: '张家界', region: '湖南', en: 'ZHANGJIAJIE' },
  { zh: '九寨沟', region: '四川', en: 'JIUZHAIGOU' },
  { zh: '敦煌', region: '甘肃', en: 'DUNHUANG' },
  { zh: '泉州', region: '福建', en: 'QUANZHOU' },
  { zh: '香港', region: '中国', en: 'HONGKONG', aliases: ['hk', 'hong kong'] },
  { zh: '澳门', region: '中国', en: 'MACAU', aliases: ['macao'] },
  { zh: '台北', region: '台湾', en: 'TAIPEI', aliases: ['taibei'] },
  { zh: '高雄', region: '台湾', en: 'KAOHSIUNG' },
  { zh: '台南', region: '台湾', en: 'TAINAN' },
  { zh: '花莲', region: '台湾', en: 'HUALIEN' },

  // Japan & Asia
  { zh: '京都', region: '日本', en: 'KYOTO', aliases: ['kyto', 'kytoo', 'koyto', '京多', '京度'] },
  { zh: '东京', region: '日本', en: 'TOKYO', aliases: ['tokoy', 'tyoko', '东经', '东今'] },
  { zh: '大阪', region: '日本', en: 'OSAKA', aliases: ['oska', '大版'] },
  { zh: '奈良', region: '日本', en: 'NARA' },
  { zh: '神户', region: '日本', en: 'KOBE' },
  { zh: '札幌', region: '北海道', en: 'SAPPORO' },
  { zh: '冲绳', region: '日本', en: 'OKINAWA' },
  { zh: '福冈', region: '日本', en: 'FUKUOKA' },
  { zh: '名古屋', region: '日本', en: 'NAGOYA' },
  { zh: '箱根', region: '日本', en: 'HAKONE' },
  { zh: '镰仓', region: '日本', en: 'KAMAKURA' },
  { zh: '横滨', region: '日本', en: 'YOKOHAMA' },
  { zh: '轻井泽', region: '日本', en: 'KARUIZAWA' },
  { zh: '金泽', region: '日本', en: 'KANAZAWA' },
  { zh: '富士山', region: '日本', en: 'FUJI' },
  { zh: '首尔', region: '韩国', en: 'SEOUL', aliases: ['suel'] },
  { zh: '釜山', region: '韩国', en: 'BUSAN' },
  { zh: '济州岛', region: '韩国', en: 'JEJU', aliases: ['济州'] },
  { zh: '曼谷', region: '泰国', en: 'BANGKOK', aliases: ['bkk'] },
  { zh: '清迈', region: '泰国', en: 'CHIANGMAI' },
  { zh: '普吉岛', region: '泰国', en: 'PHUKET', aliases: ['普吉'] },
  { zh: '新加坡', region: '新加坡', en: 'SINGAPORE', aliases: ['sg', 'singapor'] },
  { zh: '巴厘岛', region: '印尼', en: 'BALI', aliases: ['巴厘'] },
  { zh: '吉隆坡', region: '马来西亚', en: 'KUALALUMPUR', aliases: ['kl'] },
  { zh: '河内', region: '越南', en: 'HANOI' },
  { zh: '胡志明', region: '越南', en: 'SAIGON', aliases: ['西贡'] },
  { zh: '岘港', region: '越南', en: 'DANANG' },
  { zh: '马尔代夫', region: '印度洋', en: 'MALDIVES' },
  { zh: '迪拜', region: '阿联酋', en: 'DUBAI' },
  { zh: '伊斯坦布尔', region: '土耳其', en: 'ISTANBUL' },

  // Americas
  { zh: '旧金山', region: '美国', en: 'SANFRANCISCO', aliases: ['sf', 'sfo', 'san francisco', '三藩市', '就金山'] },
  { zh: '纽约', region: '美国', en: 'NEWYORK', aliases: ['ny', 'nyc', 'new york', '牛约'] },
  { zh: '洛杉矶', region: '美国', en: 'LOSANGELES', aliases: ['la', 'lax', 'los angeles', '落杉矶'] },
  { zh: '西雅图', region: '美国', en: 'SEATTLE', aliases: ['sea', 'seatle'] },
  { zh: '波士顿', region: '美国', en: 'BOSTON' },
  { zh: '芝加哥', region: '美国', en: 'CHICAGO' },
  { zh: '华盛顿', region: '美国', en: 'WASHINGTON', aliases: ['dc'] },
  { zh: '迈阿密', region: '美国', en: 'MIAMI' },
  { zh: '拉斯维加斯', region: '美国', en: 'LASVEGAS', aliases: ['vegas', 'las vegas'] },
  { zh: '圣地亚哥', region: '美国', en: 'SANDIEGO', aliases: ['san diego'] },
  { zh: '奥斯汀', region: '美国', en: 'AUSTIN' },
  { zh: '波特兰', region: '美国', en: 'PORTLAND' },
  { zh: '夏威夷', region: '美国', en: 'HAWAII' },
  { zh: '一号公路', region: '加州', en: 'BIGSUR', aliases: ['大瑟尔', 'big sur', 'highway 1'] },
  { zh: '犹他', region: '美国', en: 'UTAH', aliases: ['犹他旷野'] },
  { zh: '黄石', region: '美国', en: 'YELLOWSTONE' },
  { zh: '优胜美地', region: '加州', en: 'YOSEMITE' },
  { zh: '大峡谷', region: '美国', en: 'GRANDCANYON' },
  { zh: '阿拉斯加', region: '美国', en: 'ALASKA' },
  { zh: '温哥华', region: '加拿大', en: 'VANCOUVER' },
  { zh: '多伦多', region: '加拿大', en: 'TORONTO' },
  { zh: '班夫', region: '加拿大', en: 'BANFF' },
  { zh: '墨西哥城', region: '墨西哥', en: 'MEXICOCITY' },
  { zh: '坎昆', region: '墨西哥', en: 'CANCUN' },

  // Europe & Oceania
  { zh: '巴黎', region: '法国', en: 'PARIS', aliases: ['pras', 'pariss'] },
  { zh: '尼斯', region: '法国', en: 'NICE' },
  { zh: '伦敦', region: '英国', en: 'LONDON', aliases: ['lodon', 'londn'] },
  { zh: '爱丁堡', region: '英国', en: 'EDINBURGH' },
  { zh: '罗马', region: '意大利', en: 'ROME', aliases: ['roma'] },
  { zh: '米兰', region: '意大利', en: 'MILAN', aliases: ['milano'] },
  { zh: '威尼斯', region: '意大利', en: 'VENICE', aliases: ['venezia'] },
  { zh: '佛罗伦萨', region: '意大利', en: 'FLORENCE', aliases: ['firenze'] },
  { zh: '多洛米蒂', region: '意大利', en: 'DOLOMITES', aliases: ['dolomite', '多洛米堤'] },
  { zh: '托斯卡纳', region: '意大利', en: 'TUSCANY' },
  { zh: '阿马尔菲', region: '意大利', en: 'AMALFI' },
  { zh: '西西里', region: '意大利', en: 'SICILY' },
  { zh: '巴塞罗那', region: '西班牙', en: 'BARCELONA', aliases: ['bcn'] },
  { zh: '马德里', region: '西班牙', en: 'MADRID' },
  { zh: '塞维利亚', region: '西班牙', en: 'SEVILLE' },
  { zh: '里斯本', region: '葡萄牙', en: 'LISBON' },
  { zh: '波尔图', region: '葡萄牙', en: 'PORTO' },
  { zh: '阿姆斯特丹', region: '荷兰', en: 'AMSTERDAM', aliases: ['ams'] },
  { zh: '柏林', region: '德国', en: 'BERLIN' },
  { zh: '慕尼黑', region: '德国', en: 'MUNICH' },
  { zh: '维也纳', region: '奥地利', en: 'VIENNA' },
  { zh: '布拉格', region: '捷克', en: 'PRAGUE' },
  { zh: '布达佩斯', region: '匈牙利', en: 'BUDAPEST' },
  { zh: '苏黎世', region: '瑞士', en: 'ZURICH' },
  { zh: '因特拉肯', region: '瑞士', en: 'INTERLAKEN' },
  { zh: '采尔马特', region: '瑞士', en: 'ZERMATT' },
  { zh: '冰岛', region: '北欧', en: 'ICELAND' },
  { zh: '挪威', region: '北欧', en: 'NORWAY' },
  { zh: '斯德哥尔摩', region: '瑞典', en: 'STOCKHOLM' },
  { zh: '哥本哈根', region: '丹麦', en: 'COPENHAGEN' },
  { zh: '雅典', region: '希腊', en: 'ATHENS' },
  { zh: '圣托里尼', region: '希腊', en: 'SANTORINI' },
  { zh: '悉尼', region: '澳大利亚', en: 'SYDNEY' },
  { zh: '墨尔本', region: '澳大利亚', en: 'MELBOURNE' },
  { zh: '皇后镇', region: '新西兰', en: 'QUEENSTOWN' },
];

function normalizeLatin(str: string): string {
  return str.toLowerCase().replace(/[^a-z]/g, '');
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

function scoreEntry(query: string, entry: DestinationEntry): number {
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  const qLatin = normalizeLatin(q);
  const enLower = entry.en.toLowerCase();

  // Exact match on Chinese name or English name
  if (q === entry.zh || q === `${entry.zh}，${entry.region}` || q === `${entry.zh},${entry.region}`) {
    return 100;
  }
  if (qLatin && qLatin === enLower) return 100;

  // Exact alias match (including known typos like 上嗨, 就金山, kyto, shnaghai)
  if (entry.aliases?.some((al) => al.toLowerCase() === q || (qLatin && normalizeLatin(al) === qLatin))) {
    return 95;
  }

  // Prefix / substring match
  if (q.includes(entry.zh) || entry.zh.startsWith(q)) return 88;
  if (qLatin.length >= 2 && enLower.startsWith(qLatin)) return 84;
  if (entry.aliases?.some((al) => al.toLowerCase().startsWith(q))) return 78;

  // Fuzzy Levenshtein for Latin typos (e.g. "kytoo", "shaghai", "tokoy")
  if (qLatin.length >= 3) {
    const dist = levenshtein(qLatin, enLower);
    const maxAllowed = enLower.length <= 5 ? 1 : 2;
    if (dist <= maxAllowed) {
      return 74 - dist * 8;
    }
  }

  return 0;
}

export function searchDestinationSuggestions(query: string, limit = 5): DestinationEntry[] {
  const trimmed = query.trim();
  // A qualified query carries information absent from the suggestion catalog.
  if (!trimmed || /[，,]/.test(trimmed)) return [];

  return DESTINATION_CATALOG.map((entry) => ({
    entry,
    score: scoreEntry(trimmed, entry),
  }))
    .filter((item) => item.score >= 60)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.entry);
}

function exactEntry(query: string): DestinationEntry | undefined {
  const latin = /^[\p{Script=Latin}\p{M}\s.'’\-]+$/u.test(query);
  const same = (name: string) => name.toLocaleLowerCase() === query.toLocaleLowerCase() ||
    (latin && /^[\p{Script=Latin}\p{M}\s.'’\-]+$/u.test(name) && normalizeLatin(name) === normalizeLatin(query));
  return DESTINATION_CATALOG.find((entry) => same(entry.zh) || same(entry.en) || entry.aliases?.some(same));
}

/** Check input shape locally. The service resolves existence and ambiguity. */
export function resolveDestinationSync(rawInput: string): DestinationResolution {
  const cleaned = rawInput.trim();
  if (cleaned.length < 2 || cleaned.length > 120 ||
      !/\p{L}/u.test(cleaned) ||
      !/^[\p{L}\p{M}\p{N}\s，,.'’ʼ·・\-–()（）]+$/u.test(cleaned) ||
      /[\u0000-\u001f\u007f]/.test(cleaned) ||
      /^(.)\1{2,}$/u.test(cleaned.replace(/\s+/g, ''))) {
    return { valid: false, errorMessage: '请输入正确的目的地' };
  }

  // Fuzzy suggestions remain optional. Only a complete name or explicit alias
  // may expand automatically, without discarding a user-supplied region.
  const best = !/[，,]/.test(cleaned) ? exactEntry(cleaned) : undefined;
  if (best) {
    return {
      valid: true,
      displayLabel: `${best.zh}，${best.region}`,
      cityZh: best.zh,
      watermarkEn: best.en,
      correctedFrom: cleaned === best.zh || cleaned.toLowerCase() === best.en.toLowerCase() ? undefined : cleaned,
    };
  }

  const keyboardMash = /^(asdf\w*|qwer\w*|zxcv\w*|hjkl\w*|uiop\w*|test|xkcdz|abcd|xxxx)$/i;
  const invalidKeywords = ['火星', '月球', '不知道', '随便', '哪里', '测试', '乱输', '没有'];
  if (keyboardMash.test(cleaned) || invalidKeywords.some((word) => cleaned.includes(word))) {
    return { valid: false, errorMessage: '请输入正确的目的地' };
  }

  const parts = cleaned.split(/[，,]/).map((part) => part.trim());
  if (parts.some((part) => !part || !/\p{L}/u.test(part))) {
    return { valid: false, errorMessage: '请输入正确的目的地' };
  }
  const city = parts[0];
  return {
    valid: true,
    displayLabel: cleaned,
    cityZh: city,
    watermarkEn: exactEntry(city)?.en ?? city.toUpperCase(),
  };
}

export function resolveDestinationWatermark(destination: string): string {
  const res = resolveDestinationSync(destination);
  if (res.valid && res.watermarkEn) return res.watermarkEn;
  const cleaned = destination.trim();
  return cleaned.split(/[，,\s·]/)[0].toUpperCase() || 'KYOTO';
}
