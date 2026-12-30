export type CurrencyCode =
  | 'USD'
  | 'CNY'
  | 'EUR'
  | 'JPY'
  | 'GBP'
  | 'HKD'
  | 'TWD'
  | 'SGD'
  | 'CAD'
  | 'AUD'
  | 'CHF'
  | 'KRW'
  | 'THB'
  | 'NZD'
  | 'MYR'
  | 'AED';

export interface CurrencyOption {
  code: CurrencyCode;
  symbol: string;
  nameZh: string;
  regionZh: string;
  /** Approximate units of this currency per 1 JPY for display conversion */
  ratePerJpy: number;
}

export const CURRENCY_LIST: CurrencyOption[] = [
  { code: 'USD', symbol: '$', nameZh: '美元', regionZh: '美国', ratePerJpy: 1 / 152 },
  { code: 'CNY', symbol: '¥', nameZh: '人民币', regionZh: '中国内地', ratePerJpy: 1 / 21.2 },
  { code: 'EUR', symbol: '€', nameZh: '欧元', regionZh: '欧元区', ratePerJpy: 1 / 164 },
  { code: 'JPY', symbol: '¥', nameZh: '日元', regionZh: '日本', ratePerJpy: 1 },
  { code: 'GBP', symbol: '£', nameZh: '英镑', regionZh: '英国', ratePerJpy: 1 / 194 },
  { code: 'HKD', symbol: 'HK$', nameZh: '港币', regionZh: '中国香港', ratePerJpy: 1 / 19.5 },
  { code: 'TWD', symbol: 'NT$', nameZh: '新台币', regionZh: '中国台湾', ratePerJpy: 1 / 4.75 },
  { code: 'SGD', symbol: 'S$', nameZh: '新加坡元', regionZh: '新加坡', ratePerJpy: 1 / 114 },
  { code: 'CAD', symbol: 'CA$', nameZh: '加元', regionZh: '加拿大', ratePerJpy: 1 / 110 },
  { code: 'AUD', symbol: 'A$', nameZh: '澳元', regionZh: '澳大利亚', ratePerJpy: 1 / 99 },
  { code: 'CHF', symbol: 'CHF', nameZh: '瑞士法郎', regionZh: '瑞士', ratePerJpy: 1 / 172 },
  { code: 'KRW', symbol: '₩', nameZh: '韩元', regionZh: '韩国', ratePerJpy: 9.1 },
  { code: 'THB', symbol: '฿', nameZh: '泰铢', regionZh: '泰国', ratePerJpy: 1 / 4.45 },
  { code: 'NZD', symbol: 'NZ$', nameZh: '新西兰元', regionZh: '新西兰', ratePerJpy: 1 / 91 },
  { code: 'MYR', symbol: 'RM', nameZh: '林吉特', regionZh: '马来西亚', ratePerJpy: 1 / 34.5 },
  { code: 'AED', symbol: 'AED', nameZh: '迪拉姆', regionZh: '阿联酋', ratePerJpy: 1 / 41.4 },
];

const ORIGIN_CURRENCY_RULES: Array<{ code: CurrencyCode; keywords: string[] }> = [
  {
    code: 'USD',
    keywords: [
      '旧金山', '三藩', '纽约', '洛杉矶', '西雅图', '波士顿', '芝加哥', '拉斯维加斯',
      '圣何塞', '圣地亚哥', '奥斯汀', '休斯顿', '达拉斯', '迈阿密', '亚特兰大', '华盛顿',
      '波特兰', '丹佛', '火奴鲁鲁', '夏威夷', '硅谷', '加州', '美国',
      'san francisco', 'sf', 'sfo', 'new york', 'nyc', 'los angeles', 'lax',
      'seattle', 'boston', 'chicago', 'las vegas', 'san jose', 'san diego',
      'austin', 'houston', 'dallas', 'miami', 'atlanta', 'washington', 'portland',
      'denver', 'honolulu', 'hawaii', 'california', 'usa', 'us', 'united states',
    ],
  },
  {
    code: 'HKD',
    keywords: ['香港', 'hong kong', 'hk', 'hkg', '澳门', 'macau'],
  },
  {
    code: 'TWD',
    keywords: ['台北', '新北', '台中', '高雄', '台南', '新竹', '台湾', 'taipei', 'taichung', 'kaohsiung', 'taiwan', 'tpe'],
  },
  {
    code: 'CNY',
    keywords: [
      '上海', '北京', '广州', '深圳', '杭州', '成都', '重庆', '南京', '武汉', '西安',
      '苏州', '厦门', '青岛', '天津', '长沙', '郑州', '宁波', '无锡', '福州', '昆明',
      '大连', '沈阳', '哈尔滨', '合肥', '济南', '珠海', '三亚', '大理', '丽江', '中国',
      'shanghai', 'beijing', 'guangzhou', 'shenzhen', 'hangzhou', 'chengdu',
      'chongqing', 'nanjing', 'wuhan', 'xian', 'suzhou', 'xiamen', 'qingdao',
      'tianjin', 'changsha', 'china', 'pvg', 'pek', 'can', 'szx',
    ],
  },
  {
    code: 'JPY',
    keywords: [
      '东京', '京都', '大阪', '札幌', '福冈', '名古屋', '冲绳', '神户', '横滨', '奈良', '日本',
      'tokyo', 'kyoto', 'osaka', 'sapporo', 'fukuoka', 'nagoya', 'okinawa', 'kobe', 'yokohama', 'japan', 'hnd', 'nrt', 'kix',
    ],
  },
  {
    code: 'GBP',
    keywords: [
      '伦敦', '爱丁堡', '曼彻斯特', '伯明翰', '牛津', '剑桥', '利物浦', '格拉斯哥', '英国', '苏格兰',
      'london', 'edinburgh', 'manchester', 'birmingham', 'oxford', 'cambridge', 'uk', 'united kingdom', 'britain', 'lhr',
    ],
  },
  {
    code: 'EUR',
    keywords: [
      '巴黎', '里昂', '马赛', '尼斯', '法国', '柏林', '慕尼黑', '法兰克福', '汉堡', '德国',
      '罗马', '米兰', '威尼斯', '佛罗伦萨', '意大利', '马德里', '巴塞罗那', '塞维利亚', '西班牙',
      '阿姆斯特丹', '鹿特丹', '荷兰', '布鲁塞尔', '比利时', '维也纳', '奥地利', '里斯本', '波尔图', '葡萄牙',
      '都柏林', '爱尔兰', '赫尔辛基', '芬兰', '雅典', '希腊', '欧洲',
      'paris', 'lyon', 'nice', 'france', 'berlin', 'munich', 'frankfurt', 'germany',
      'rome', 'milan', 'venice', 'florence', 'italy', 'madrid', 'barcelona', 'spain',
      'amsterdam', 'netherlands', 'brussels', 'vienna', 'austria', 'lisbon', 'portugal',
      'dublin', 'ireland', 'helsinki', 'athens', 'greece', 'europe',
    ],
  },
  {
    code: 'SGD',
    keywords: ['新加坡', 'singapore', 'sin'],
  },
  {
    code: 'CAD',
    keywords: [
      '温哥华', '多伦多', '蒙特利尔', '卡尔加里', '渥太华', '加拿大',
      'vancouver', 'toronto', 'montreal', 'calgary', 'ottawa', 'canada', 'yvr', 'yyz',
    ],
  },
  {
    code: 'AUD',
    keywords: [
      '悉尼', '墨尔本', '布里斯班', '珀斯', '阿德莱德', '堪培拉', '澳大利亚', '澳洲',
      'sydney', 'melbourne', 'brisbane', 'perth', 'adelaide', 'australia', 'syd', 'mel',
    ],
  },
  {
    code: 'CHF',
    keywords: ['苏黎世', '日内瓦', '巴塞尔', '伯尔尼', '瑞士', 'zurich', 'geneva', 'basel', 'bern', 'switzerland'],
  },
  {
    code: 'KRW',
    keywords: ['首尔', '釜山', '济州', '仁川', '韩国', 'seoul', 'busan', 'jeju', 'incheon', 'korea', 'icn'],
  },
  {
    code: 'THB',
    keywords: ['曼谷', '清迈', '普吉', '芭提雅', '泰国', 'bangkok', 'chiang mai', 'phuket', 'thailand', 'bkk'],
  },
  {
    code: 'NZD',
    keywords: ['奥克兰', '惠灵顿', '基督城', '皇后镇', '新西兰', 'auckland', 'wellington', 'queenstown', 'new zealand'],
  },
  {
    code: 'MYR',
    keywords: ['吉隆坡', '槟城', '亚庇', '马来西亚', 'kuala lumpur', 'penang', 'malaysia', 'kul'],
  },
  {
    code: 'AED',
    keywords: ['迪拜', '阿布扎比', '阿联酋', 'dubai', 'abu dhabi', 'uae', 'dxb'],
  },
];

export function inferCurrencyFromOrigin(origin: string): CurrencyCode | null {
  const normalized = origin.trim().toLowerCase();
  if (!normalized) return null;

  for (const rule of ORIGIN_CURRENCY_RULES) {
    for (const kw of rule.keywords) {
      if (kw.length <= 3 && /^[a-z]+$/.test(kw)) {
        const re = new RegExp(`(^|[\\s,，·/()-])${kw}($|[\\s,，·/()-])`, 'i');
        if (re.test(normalized)) return rule.code;
      } else if (normalized.includes(kw)) {
        return rule.code;
      }
    }
  }
  return null;
}

export function getCurrencyOption(code: string): CurrencyOption {
  return CURRENCY_LIST.find((c) => c.code === code) ?? CURRENCY_LIST[0];
}

export function formatFromJpy(amountJpy: number, code: CurrencyCode, locale?: string): string {
  const opt = getCurrencyOption(code);
  const converted = amountJpy * opt.ratePerJpy;
  const rounded =
    code === 'JPY' || code === 'KRW'
      ? Math.round(converted)
      : Math.round(converted);
  const space = opt.symbol.length > 2 ? ' ' : '';
  return `${opt.symbol}${space}${rounded.toLocaleString(locale)}`;
}
