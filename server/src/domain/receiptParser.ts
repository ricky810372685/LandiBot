import type { BookingCategory } from '../types.ts';

export interface ParsedReceiptResult {
  category: BookingCategory;
  orderCode: string;
  title: string;
  branchName: string;
  dateIso: string;
  endDateIso?: string;
  timeSlot: string;
  timezone: string;
  amount?: number;
  currency?: string;
}

export interface ReceiptParseOutput {
  parsed: ParsedReceiptResult;
  aiConfidence: 'high' | 'needs_review';
  uncertainFields: string[];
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

function extractIsoDates(text: string): string[] {
  const found: string[] = [];
  for (const m of text.matchAll(/(20\d{2})[-/](\d{1,2})[-/](\d{1,2})/g)) {
    found.push(`${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`);
  }
  for (const m of text.matchAll(
    /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\s+(\d{1,2}),?\s+(20\d{2})\b/gi
  )) {
    const mon = MONTH_MAP[m[1].toLowerCase().slice(0, 3)];
    if (mon) found.push(`${m[3]}-${mon}-${m[2].padStart(2, '0')}`);
  }
  for (const m of text.matchAll(/(\d{1,2})月(\d{1,2})日/g)) {
    found.push(`2026-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`);
  }
  return Array.from(new Set(found));
}

function inferTimezone(text: string, tripDestination?: string): string {
  const probe = `${text} ${tripDestination ?? ''}`.toLowerCase();
  if (/jst|tokyo|kyoto|osaka|japan|东京|京都|大阪|日本/.test(probe)) return 'Asia/Tokyo (JST)';
  if (/pst|pdt|sfo|san francisco|los angeles|big sur|旧金山|洛杉矶/.test(probe)) return 'America/Los_Angeles (PST)';
  if (/est|edt|nyc|new york|纽约/.test(probe)) return 'America/New_York (EST)';
  if (/cet|paris|rome|milan|dolomites|italy|巴黎|罗马|米兰|多洛米蒂/.test(probe)) return 'Europe/Paris (CET)';
  if (/gmt|bst|london|伦敦/.test(probe)) return 'Europe/London (GMT)';
  if (/shanghai|beijing|shenzhen|上海|北京|深圳/.test(probe)) return 'Asia/Shanghai (CST)';
  return 'Asia/Tokyo (JST)';
}

export function parseReceiptServer(params: {
  rawText?: string;
  fileName?: string;
  defaultCurrency: string;
  tripDestination?: string;
}): ReceiptParseOutput {
  const text = (params.rawText ?? '').trim();
  const fileName = params.fileName?.trim();
  const combined = `${text}\n${fileName ?? ''}`;
  const lower = combined.toLowerCase();

  let category: BookingCategory = 'activity';
  if (/flight|airline|airways|departure|boarding|sfo|lax|jfk|hnd|nrt|kix|terminal|航班|机票|高铁|新干线|列车/.test(lower)) {
    category = 'flight';
  } else if (/hotel|check-in|check-out|airbnb|ryokan|resort|machiya|suite|酒店|民宿|入住|退房|旅馆/.test(lower)) {
    category = 'stay';
  }

  const codeMatch = combined.match(/(?:#|ref(?:erence)?[:：\s]*|订单号[:：\s]*)([A-Z0-9-]{4,14})/i);
  const orderCode = codeMatch
    ? codeMatch[1].startsWith('#')
      ? codeMatch[1]
      : `#${codeMatch[1]}`
    : `#BK-${Math.floor(7000 + Math.random() * 2000)}`;

  const dates = extractIsoDates(combined);
  const dateIso = dates[0] ?? '2026-11-19';
  const endDateIso = category === 'stay' ? dates[1] ?? undefined : undefined;

  const rangeTime = combined.match(/(\d{1,2}:\d{2})\s*[-–~至]\s*(\d{1,2}:\d{2})/);
  const singleTime = combined.match(/\b(\d{1,2}:\d{2})\b/);
  const timeSlot = rangeTime
    ? `${rangeTime[1].padStart(5, '0')}–${rangeTime[2].padStart(5, '0')}`
    : singleTime
    ? singleTime[1].padStart(5, '0')
    : category === 'stay'
    ? '15:00'
    : '14:00';

  // Extract explicit currency & amount; NEVER coerce unknown amount to 0!
  let currency: string | undefined;
  let amount: number | undefined;
  const curAmtMatch = combined.match(
    /\b(USD|CNY|EUR|JPY|GBP|HKD|TWD|SGD|CAD|AUD|CHF|KRW|THB|NZD|MYR|AED)\s*[:$]?\s*([\d,]+(?:\.\d{1,2})?)/i
  );
  if (curAmtMatch) {
    currency = curAmtMatch[1].toUpperCase();
    amount = Number(curAmtMatch[2].replace(/,/g, ''));
  } else {
    const symMatch = combined.match(/([¥$€£])\s*([\d,]+(?:\.\d{1,2})?)/);
    if (symMatch) {
      const sym = symMatch[1];
      currency = sym === '$' ? 'USD' : sym === '€' ? 'EUR' : sym === '£' ? 'GBP' : params.defaultCurrency;
      amount = Number(symMatch[2].replace(/,/g, ''));
    }
  }
  if (amount !== undefined && Number.isNaN(amount)) {
    amount = undefined;
  }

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
    ) ?? (fileName ? fileName.replace(/\.[^.]+$/, '') : '');

  const locLine = lines.find((l) => /^(location|address|venue|门店|地点|地址)[:：\s]/i.test(l));
  let branchName = locLine
    ? locLine.replace(/^(location|address|venue|门店|地点|地址)[:：\s]+/i, '').trim()
    : '';
  if (!branchName && category === 'flight') {
    const termMatch = combined.match(/\(([^)]*(?:terminal|airport|机场|航站楼)[^)]*)\)/i);
    if (termMatch) branchName = termMatch[1];
  }

  const uncertainFields: string[] = [];
  if (dates.length === 0) uncertainFields.push('dateIso');
  if (!rangeTime && !singleTime) uncertainFields.push('timeSlot');
  if (!branchName) uncertainFields.push('branchName');
  if (amount === undefined) uncertainFields.push('amount');

  return {
    parsed: {
      category,
      orderCode,
      title:
        titleLine ||
        (category === 'flight' ? '已预订航班' : category === 'stay' ? '已预订住宿' : '已预订体验'),
      branchName,
      dateIso,
      endDateIso,
      timeSlot,
      timezone: inferTimezone(combined, params.tripDestination),
      amount,
      currency: currency ?? params.defaultCurrency,
    },
    aiConfidence: uncertainFields.length <= 1 ? 'high' : 'needs_review',
    uncertainFields,
  };
}
