import { BookingCategory } from '../types/landi';
import { CurrencyCode, getCurrencyOption } from './currency';

export interface ParsedReceiptResult {
  category: BookingCategory;
  orderCode: string;
  title: string;
  branchName: string;
  dateIso: string; // YYYY-MM-DD
  endDateIso?: string; // for stay
  timeSlot: string; // HH:MM or HH:MM–HH:MM
  timezone: string;
  amount?: number;
  currency?: CurrencyCode;
}

const MONTH_MAP: Record<string, string> = {
  jan: '01', january: '01',
  feb: '02', february: '02',
  mar: '03', march: '03',
  apr: '04', april: '04',
  may: '05',
  jun: '06', june: '06',
  jul: '07', july: '07',
  aug: '08', august: '08',
  sep: '09', sept: '09', september: '09',
  oct: '10', october: '10',
  nov: '11', november: '11',
  dec: '12', december: '12',
};

export const RECEIPT_SAMPLES: Record<BookingCategory, { label: string; text: string }> = {
  flight: {
    label: '航班',
    text:
      'Booking Reference: #JL-4920\nJapan Airlines JL001 · SFO → HND\nDeparture: Nov 17, 2026 12:35 PST\nArrival: Nov 18, 2026 16:50 JST (Haneda Terminal 3)\nPassengers: 2 Adults · Total: USD 1,840',
  },
  stay: {
    label: '住宿',
    text:
      'Confirmation #HT-3091\nHigashiyama Machiya House (东山町家民宿)\nCheck-in: 2026-11-17 15:00\nCheck-out: 2026-11-21 11:00\nLocation: Higashiyama-ku, Kyoto\nTotal: JPY 92,000',
  },
  activity: {
    label: '体验',
    text:
      'Confirmation #KY-8821\n和菓子茶寮预约 · 东山店\nLocation: 东山区二年坂分店\nDate: Nov 19, 2026 15:45 - 17:00 JST\nParty: 2 Adults\nTotal: JPY 8,400',
  },
};

function extractIsoDates(text: string): string[] {
  const found: string[] = [];

  // 1. YYYY-MM-DD or YYYY/MM/DD
  for (const m of text.matchAll(/(20\d{2})[-/](\d{1,2})[-/](\d{1,2})/g)) {
    found.push(`${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`);
  }

  // 2. Nov 19, 2026
  for (const m of text.matchAll(
    /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\s+(\d{1,2}),?\s+(20\d{2})\b/gi
  )) {
    const mon = MONTH_MAP[m[1].toLowerCase().slice(0, 3)];
    if (mon) {
      found.push(`${m[3]}-${mon}-${m[2].padStart(2, '0')}`);
    }
  }

  // 3. 11月19日
  for (const m of text.matchAll(/(\d{1,2})月(\d{1,2})日/g)) {
    found.push(`2026-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`);
  }

  return Array.from(new Set(found));
}

function inferTimezoneFromText(text: string): string {
  const lower = text.toLowerCase();
  if (lower.includes('jst') || lower.includes('tokyo') || lower.includes('kyoto') || text.includes('东京') || text.includes('京都')) {
    return 'Asia/Tokyo (JST)';
  }
  if (lower.includes('pst') || lower.includes('pdt') || lower.includes('sfo') || lower.includes('san francisco') || text.includes('旧金山')) {
    return 'America/Los_Angeles (PST)';
  }
  if (lower.includes('est') || lower.includes('nyc') || lower.includes('new york') || text.includes('纽约')) {
    return 'America/New_York (EST)';
  }
  if (lower.includes('cet') || lower.includes('paris') || lower.includes('rome') || text.includes('巴黎')) {
    return 'Europe/Paris (CET)';
  }
  if (lower.includes('gmt') || lower.includes('london') || text.includes('伦敦')) {
    return 'Europe/London (GMT)';
  }
  if (lower.includes('shanghai') || lower.includes('beijing') || text.includes('上海') || text.includes('北京')) {
    return 'Asia/Shanghai (CST)';
  }
  return 'Asia/Tokyo (JST)';
}

export function parseReceiptInput(
  rawText: string,
  fileName: string | undefined,
  defaultCurrency: CurrencyCode
): ParsedReceiptResult {
  const text = rawText.trim();
  const combined = `${text}\n${fileName ?? ''}`;
  const lower = combined.toLowerCase();

  // 1. Category detection
  let category: BookingCategory = 'activity';
  if (
    /flight|airline|airways|departure|boarding|sfo|lax|jfk|hnd|nrt|terminal|航班|机票|高铁|新干线|列车/.test(
      lower
    )
  ) {
    category = 'flight';
  } else if (
    /hotel|check-in|check-out|airbnb|ryokan|resort|machiya|suite|酒店|民宿|入住|退房|旅馆/.test(
      lower
    )
  ) {
    category = 'stay';
  }

  // 2. Order code
  const codeMatch = combined.match(/(?:#|ref(?:erence)?[:：\s]*|订单号[:：\s]*)([A-Z0-9-]{4,14})/i);
  const orderCode = codeMatch
    ? codeMatch[1].startsWith('#')
      ? codeMatch[1]
      : `#${codeMatch[1]}`
    : `#BK-${Math.floor(7000 + Math.random() * 2000)}`;

  // 3. Dates
  const dates = extractIsoDates(combined);
  const dateIso = dates[0] ?? '2026-11-19';
  const endDateIso =
    category === 'stay' ? dates[1] ?? '2026-11-21' : undefined;

  // 4. Time slot
  const rangeTime = combined.match(/(\d{1,2}:\d{2})\s*[-–~至]\s*(\d{1,2}:\d{2})/);
  const singleTime = combined.match(/\b(\d{1,2}:\d{2})\b/);
  const timeSlot = rangeTime
    ? `${rangeTime[1].padStart(5, '0')}–${rangeTime[2].padStart(5, '0')}`
    : singleTime
    ? singleTime[1].padStart(5, '0')
    : category === 'stay'
    ? '15:00'
    : '14:00';

  // 5. Currency & Amount
  let currency: CurrencyCode | undefined;
  let amount: number | undefined;
  const curAmtMatch = combined.match(
    /\b(USD|CNY|EUR|JPY|GBP|HKD|TWD|SGD|CAD|AUD|CHF|KRW|THB|NZD|MYR|AED)\s*[:$]?\s*([\d,]+(?:\.\d{1,2})?)/i
  );
  if (curAmtMatch) {
    currency = curAmtMatch[1].toUpperCase() as CurrencyCode;
    amount = Number(curAmtMatch[2].replace(/,/g, ''));
  } else {
    const symMatch = combined.match(/([¥$€£])\s*([\d,]+(?:\.\d{1,2})?)/);
    if (symMatch) {
      const sym = symMatch[1];
      currency =
        sym === '$' ? 'USD' : sym === '€' ? 'EUR' : sym === '£' ? 'GBP' : defaultCurrency;
      amount = Number(symMatch[2].replace(/,/g, ''));
    }
  }

  // 6. Title & Location
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const titleLine =
    lines.find(
      (l) =>
        !/^(confirmation|booking|order|ref|date|check-in|check-out|party|passengers|total|location|address|订单号)/i.test(
          l
        )
    ) ??
    (fileName ? fileName.replace(/\.[^.]+$/, '') : '') ??
    '';

  const locLine = lines.find((l) => /^(location|address|venue|门店|地点|地址)[:：\s]/i.test(l));
  let branchName = locLine
    ? locLine.replace(/^(location|address|venue|门店|地点|地址)[:：\s]+/i, '').trim()
    : '';
  if (!branchName && category === 'flight') {
    const termMatch = combined.match(/\(([^)]*(?:terminal|airport|机场|航站楼)[^)]*)\)/i);
    if (termMatch) branchName = termMatch[1];
  }

  return {
    category,
    orderCode,
    title:
      titleLine ||
      (category === 'flight'
        ? '已预订航班'
        : category === 'stay'
        ? '已预订住宿'
        : '已预订体验'),
    branchName,
    dateIso,
    endDateIso,
    timeSlot,
    timezone: inferTimezoneFromText(combined),
    amount: amount !== undefined && !Number.isNaN(amount) ? amount : undefined,
    currency: currency ?? defaultCurrency,
  };
}

export function formatBookingMoney(
  amountValue: number | undefined,
  amountCurrency: CurrencyCode | undefined,
  amountJpy: number | undefined,
  fallbackCurrency: CurrencyCode,
  locale?: string
): string | null {
  if (amountValue !== undefined && amountCurrency) {
    const opt = getCurrencyOption(amountCurrency);
    const space = opt.symbol.length > 2 ? ' ' : '';
    return `${opt.symbol}${space}${Math.round(amountValue).toLocaleString(locale)}`;
  }
  if (amountJpy !== undefined) {
    const opt = getCurrencyOption(fallbackCurrency);
    const converted = Math.round(amountJpy * opt.ratePerJpy);
    const space = opt.symbol.length > 2 ? ' ' : '';
    return `${opt.symbol}${space}${converted.toLocaleString(locale)}`;
  }
  return null;
}

export function formatDateIsoToLabel(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const wk = Number.isNaN(d.getTime()) ? '' : ` (${weekdays[d.getDay()]})`;
  return `${m[1]}-${m[2]}-${m[3]}${wk}`;
}
