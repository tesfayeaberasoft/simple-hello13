/**
 * Ethiopian (Amete Mihret) <-> Gregorian conversion via Julian Day Numbers.
 * 12 months of 30 days + Pagume (5 days, 6 in leap years where year % 4 === 3).
 */
export interface EthDate {
  year: number;
  month: number; // 1..13
  day: number; // 1..30 (Pagume 1..5/6)
}

const ETH_EPOCH = 1723856;

export const ETH_MONTHS = [
  "መስከረም",
  "ጥቅምት",
  "ኅዳር",
  "ታኅሣሥ",
  "ጥር",
  "የካቲት",
  "መጋቢት",
  "ሚያዝያ",
  "ግንቦት",
  "ሰኔ",
  "ሐምሌ",
  "ነሐሴ",
  "ጳጉሜን",
] as const;

export const ETH_WEEKDAYS = ["እሑድ", "ሰኞ", "ማክሰኞ", "ረቡዕ", "ሐሙስ", "ዓርብ", "ቅዳሜ"] as const;

export const GREG_MONTHS_AM = [
  "ጃንዩወሪ",
  "ፌብሩወሪ",
  "ማርች",
  "ኤፕሪል",
  "ሜይ",
  "ጁን",
  "ጁላይ",
  "ኦገስት",
  "ሴፕቴምበር",
  "ኦክቶበር",
  "ኖቬምበር",
  "ዲሴምበር",
] as const;

export function isEthLeapYear(year: number): boolean {
  return ((year % 4) + 4) % 4 === 3;
}

export function daysInEthMonth(year: number, month: number): number {
  if (!Number.isInteger(year) || year < 1 || !Number.isInteger(month) || month < 1 || month > 13) {
    throw new RangeError("ልክ ያልሆነ የኢትዮጵያ ወር");
  }
  if (month < 13) return 30;
  return isEthLeapYear(year) ? 6 : 5;
}

function daysInGregorianMonth(year: number, month: number): number {
  if (!Number.isInteger(year) || year < 1 || !Number.isInteger(month) || month < 1 || month > 12) return 0;
  if (month === 2) {
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    return leap ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function gregorianToJdn(y: number, m: number, d: number): number {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return (
    d +
    Math.floor((153 * mm + 2) / 5) +
    365 * yy +
    Math.floor(yy / 4) -
    Math.floor(yy / 100) +
    Math.floor(yy / 400) -
    32045
  );
}

function jdnToGregorian(jdn: number): { year: number; month: number; day: number } {
  const a = jdn + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  return {
    day: e - Math.floor((153 * m + 2) / 5) + 1,
    month: m + 3 - 12 * Math.floor(m / 10),
    year: 100 * b + d - 4800 + Math.floor(m / 10),
  };
}

function ethToJdn(year: number, month: number, day: number): number {
  return ETH_EPOCH + 365 + 365 * (year - 1) + Math.floor(year / 4) + 30 * month + day - 31;
}

function jdnToEth(jdn: number): EthDate {
  const r = (jdn - ETH_EPOCH) % 1461;
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  return {
    year: 4 * Math.floor((jdn - ETH_EPOCH) / 1461) + Math.floor(r / 365) - Math.floor(r / 1460),
    month: Math.floor(n / 30) + 1,
    day: (n % 30) + 1,
  };
}

export function toEthiopian(y: number, m: number, d: number): EthDate {
  if (!Number.isInteger(d) || d < 1 || d > daysInGregorianMonth(y, m)) {
    throw new RangeError("ልክ ያልሆነ የጎርጎርዮሳዊ ቀን");
  }
  return jdnToEth(gregorianToJdn(y, m, d));
}

export function toGregorian(year: number, month: number, day: number) {
  if (!Number.isInteger(day) || day < 1 || day > daysInEthMonth(year, month)) {
    throw new RangeError("ልክ ያልሆነ የኢትዮጵያ ቀን");
  }
  return jdnToGregorian(ethToJdn(year, month, day));
}

/** Parses "YYYY-MM-DD" (or an ISO datetime) without timezone drift. */
export function parseIsoDate(iso: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|T|\s)/.exec(iso);
  if (!match) throw new RangeError("ልክ ያልሆነ የISO ቀን");
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (day < 1 || day > daysInGregorianMonth(year, month)) {
    throw new RangeError("ልክ ያልሆነ የISO ቀን");
  }
  return { year, month, day };
}

export function isoToEth(iso: string): EthDate {
  const g = parseIsoDate(iso);
  return toEthiopian(g.year, g.month, g.day);
}

export function ethToIso(e: EthDate): string {
  const g = toGregorian(e.year, e.month, e.day);
  return `${g.year}-${String(g.month).padStart(2, "0")}-${String(g.day).padStart(2, "0")}`;
}

/** Teaching ends on Nehase 30; Pagume belongs to the calendar year, not the teaching term. */
export function academicYearDates(year: number) {
  return {
    startDate: ethToIso({ year, month: 1, day: 1 }),
    endDate: ethToIso({ year, month: 12, day: 30 }),
    pagumeStartDate: ethToIso({ year, month: 13, day: 1 }),
    calendarEndDate: ethToIso({ year, month: 13, day: daysInEthMonth(year, 13) }),
  };
}

export function weekdayOf(iso: string): number {
  const g = parseIsoDate(iso);
  return new Date(Date.UTC(g.year, g.month - 1, g.day)).getUTCDay();
}

export function formatEthDate(iso: string, opts: { weekday?: boolean; short?: boolean } = {}): string {
  const e = isoToEth(iso);
  const month = ETH_MONTHS[e.month - 1] ?? "";
  const base = opts.short
    ? `${String(e.day).padStart(2, "0")}/${String(e.month).padStart(2, "0")}/${e.year} ዓ.ም`
    : `${month} ${e.day} ቀን ${e.year} ዓ.ም`;
  return opts.weekday ? `${ETH_WEEKDAYS[weekdayOf(iso)]}፣ ${base}` : base;
}

export function formatEthiopianDate(iso: string, opts: { weekday?: boolean; short?: boolean } = {}): string {
  return formatEthDate(iso, opts);
}

export function formatEthiopianDateShort(iso: string): string {
  return formatEthDate(iso, { short: true });
}

export function formatEthiopianMonth(period: string): string {
  const match = /^(\d{1,4})-(\d{2})$/.exec(period);
  if (!match) return "—";
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (year < 1 || month < 1 || month > 13) return "—";
  return `${ETH_MONTHS[month - 1]} ${year} ዓ.ም`;
}

export function parseCalendarDateInput(value: string): string | null {
  const input = value.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    return year >= 1 && day >= 1 && day <= daysInGregorianMonth(year, month) ? input : null;
  }

  const ethMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{1,4})(?:\s*ዓ\.ም)?$/.exec(input);
  if (!ethMatch) return null;
  const day = Number(ethMatch[1]);
  const month = Number(ethMatch[2]);
  const year = Number(ethMatch[3]);
  if (year < 1 || month < 1 || month > 13 || day < 1 || day > daysInEthMonth(year, month)) return null;
  return ethToIso({ year, month, day });
}

export function formatEthiopianDateValue(value: string): string {
  const match = /^(\d{4}-\d{2}-\d{2})(?:T.*)?$/.exec(value);
  return match ? formatEthDate(match[1] ?? value) : value;
}

export function formatGregDate(iso: string, opts: { weekday?: boolean; short?: boolean } = {}): string {
  const g = parseIsoDate(iso);
  const month = GREG_MONTHS_AM[g.month - 1] ?? "";
  const base = opts.short ? `${month} ${g.day}` : `${month} ${g.day}፣ ${g.year} እ.ኤ.አ`;
  return opts.weekday ? `${ETH_WEEKDAYS[weekdayOf(iso)]}፣ ${base}` : base;
}

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function addDaysIso(iso: string, days: number): string {
  const g = parseIsoDate(iso);
  const dt = new Date(Date.UTC(g.year, g.month - 1, g.day + days));
  return dt.toISOString().slice(0, 10);
}
