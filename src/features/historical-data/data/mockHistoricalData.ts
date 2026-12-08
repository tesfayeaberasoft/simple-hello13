/**
 * የማሳያ (ናሙና) ታሪካዊ መረጃ — demonstration data only.
 * Generated per tenant and stamped with tenantId/schoolSlug/isSample so the service can
 * prove isolation; only designated demo schools receive it (see historicalDataService).
 */
import { buildMockPart2 } from "./mockPart2";
import { ethToIso } from "@/lib/ethiopian-calendar";
import type { DepartmentKey, HistoricalDataset, StudentHistoryStatus } from "../types/historicalData";

export const SAMPLE_YEARS = [2014, 2015, 2016, 2017, 2018] as const;
const ACTIVE_YEAR = 2018;

const FIRST = ["ሚካኤል", "ሔዋን", "ዳዊት", "ማርታ", "ዮሐንስ", "ቤተልሔም", "ሳሙኤል", "ሩት", "ናትናኤል", "ማኅሌት", "ኤፍሬም", "ትዕግሥት"];
const LAST = ["አበበ", "ኃይሉ", "ገብሩ", "ተስፋዬ", "ወልደ ማርያም", "በቀለ"];
const DIVISIONS = [
  { division: "ሕፃናት", levels: ["ደረጃ 1", "ደረጃ 2"] },
  { division: "ማዕከላውያን", levels: ["ደረጃ 3", "ደረጃ 4"] },
  { division: "ወጣቶች", levels: ["ደረጃ 5", "ደረጃ 6"] },
];
const TEACHERS = ["መምህር ገብረ ሕይወት", "መምህርት ወይንሸት", "መምህር ኪዳነ ማርያም", "መምህርት ሰላማዊት", "መምህር ፍቅሩ", "መምህርት ትርሲት"];
const SUBJECTS = ["ትምህርተ ሃይማኖት", "የቤተ ክርስቲያን ታሪክ", "ሥርዓተ ቤተ ክርስቲያን"];
const DEPTS: DepartmentKey[] = ["membership", "education", "communication", "secretary", "finance", "assets", "mezmur", "arts", "development", "custom"];
const DEPT_TITLES: Record<DepartmentKey, string[]> = {
  membership: ["የአዲስ አባላት አቀባበል", "የአባላት ክትትል ዘመቻ"],
  education: ["የመምህራን ሥልጠና", "የዓመቱ ማጠቃለያ ፈተና"],
  communication: ["የበዓል ማስታወቂያ ዘመቻ", "የወላጆች መልዕክት"],
  secretary: ["የሥራ አመራር ጉባኤ", "የዓመቱ ቃለ ጉባኤ ማህደር"],
  finance: ["የዓመቱ የበጀት ሪፖርት", "የአባላት መዋጮ ማሰባሰብ"],
  assets: ["የንብረት ቆጠራ", "የመዘምራን አልባሳት ጥገና"],
  mezmur: ["የጥምቀት መዝሙር ዝግጅት", "የመዘምራን ልምምድ"],
  arts: ["የትንሣኤ ተውኔት", "የሥነ ጽሑፍ ምሽት"],
  development: ["የአዳራሽ እድሳት ፕሮጀክት", "የቤተ መጻሕፍት ማስፋፊያ"],
  custom: ["የበጎ አድራጎት ጉብኝት", "የገዳማት ጉዞ"],
};
const TYPES = ["activity", "program", "meeting", "report", "responsibility"] as const;
const POSITIONS: Array<[string, DepartmentKey]> = [
  ["ሰብሳቢ", "secretary"], ["ምክትል ሰብሳቢ", "secretary"], ["የትምህርት ክፍል ኃላፊ", "education"],
  ["የአባላት ጉዳይ ኃላፊ", "membership"], ["የመዝሙር ክፍል ኃላፊ", "mezmur"], ["የፋይናንስ ኃላፊ", "finance"],
  ["የኪነ-ጥበብ ክፍል ኃላፊ", "arts"], ["የልማት ክፍል አባል", "development"],
  ["የግንኙነት ክፍል ኃላፊ", "communication"], ["የጸሐፊ ክፍል ኃላፊ", "secretary"], ["የንብረት ክፍል ኃላፊ", "assets"],
];

const day = (year: number, month: number, d: number) => ethToIso({ year, month, day: d });

export function buildMockHistoricalData(tenantId: string, schoolSlug: string): HistoricalDataset {
  const base = { tenantId, schoolSlug, isSample: true };
  const id = (kind: string, n: number | string) => `${tenantId}-hist-${kind}-${n}`;

  const students = Array.from({ length: 18 }, (_, i) => {
    const startYear = SAMPLE_YEARS[i % 3] as number;
    const track = DIVISIONS[i % DIVISIONS.length]!;
    const status: StudentHistoryStatus = i % 7 === 3 ? "transferred" : i % 5 === 4 ? "graduated" : i % 6 === 5 ? "inactive" : "active";
    const lastYear = status === "active" ? ACTIVE_YEAR : Math.min(ACTIVE_YEAR - 1, startYear + 2);
    const years = SAMPLE_YEARS.filter((y) => y >= startYear && y <= lastYear);
    return {
      ...base,
      id: id("student", i + 1),
      studentCode: `ST-${startYear}-${String(i + 1).padStart(3, "0")}`,
      fullName: `${FIRST[i % FIRST.length]} ${LAST[i % LAST.length]}`,
      registrationDate: day(startYear, 1, 10 + (i % 15)),
      status,
      enrollments: years.map((y, k) => ({
        academicYear: y, division: track.division, level: track.levels[Math.min(k, 1)]!,
        className: `${track.levels[Math.min(k, 1)]} — ${String.fromCharCode(0x1200 + (i % 3) * 8)}`, promoted: k < years.length - 1,
      })),
      statusChanges: status === "active" ? [] : [{ date: day(lastYear, 11, 20), from: "active" as const, to: status, note: status === "transferred" ? "ወደ ሌላ ሰንበት ትምህርት ቤት ተዛውሯል" : status === "graduated" ? "የወጣቶች ደረጃን አጠናቋል" : "ለረጅም ጊዜ አልተገኘም" }],
      attendance: years.map((y, k) => ({ academicYear: y, total: 40, present: 26 + ((i * 3 + k * 5) % 14) })),
      participation: i % 2 ? ["የመዘምራን ቡድን", "የበዓል ዝግጅት"] : ["የበጎ አድራጎት ሥራ"],
    };
  });

  const education = SAMPLE_YEARS.flatMap((y, yi) => DIVISIONS.flatMap((dv, di) => dv.levels.map((level, li) => {
    const n = yi * 6 + di * 2 + li;
    const enrolled = 18 + ((n * 7) % 12);
    return {
      ...base, id: id("class", n + 1), academicYear: y, division: dv.division, level, className: `${level} — ሀ`,
      teacher: TEACHERS[(n + yi) % TEACHERS.length]!, subject: SUBJECTS[n % SUBJECTS.length]!,
      schedule: n % 2 ? "እሑድ 8:00 – 10:00" : "ቅዳሜ 9:00 – 11:00", lessonsCovered: 24 + (n % 10),
      assessments: [
        { name: "የመጀመሪያ መንፈቅ ፈተና", date: day(y, 4, 20), average: 62 + (n % 20) },
        { name: "የዓመቱ ማጠቃለያ ፈተና", date: day(y, 10, 15), average: 66 + ((n * 3) % 22) },
      ],
      passRate: 72 + ((n * 5) % 25), topStudent: `${FIRST[(n + 2) % FIRST.length]} ${LAST[n % LAST.length]}`,
      enrolledCount: enrolled, promotedCount: enrolled - (n % 4),
      teacherChanges: n % 4 === 1 ? [{ date: day(y, 5, 1), from: TEACHERS[n % TEACHERS.length]!, to: TEACHERS[(n + yi) % TEACHERS.length]! }] : [],
    };
  })));

  const leadership = POSITIONS.flatMap(([position, department], pi) => [2014, 2016].map((term, ti) => {
    const ended = term + 2 <= ACTIVE_YEAR && ti === 0;
    return {
      ...base, id: id("leader", `${pi}-${ti}`), personName: `${FIRST[(pi * 2 + ti) % FIRST.length]} ${LAST[(pi + ti) % LAST.length]}`,
      position, department, startDate: day(term, 1, 15), endDate: ended ? day(term + 2, 1, 14) : null,
      responsibilities: ["የክፍሉን ዓመታዊ ዕቅድ መምራት", "ለሰብሳቢው ወቅታዊ ሪፖርት ማቅረብ"],
      meetingsAttended: 14 + ((pi + ti) % 8), meetingsTotal: 24,
      ...(pi === 7 && ti === 1 ? { structureChange: "የልማት ክፍል ከፋይናንስ ክፍል ተለይቶ ራሱን ችሎ ተዋቅሯል" } : {}),
    };
  }));

  const departments = SAMPLE_YEARS.flatMap((y, yi) => DEPTS.flatMap((dept, di) => DEPT_TITLES[dept].map((title, k) => ({
    ...base, id: id("dept", `${y}-${dept}-${k}`), department: dept, academicYear: y, type: TYPES[(di + k + yi) % TYPES.length]!,
    title, date: day(y, 2 + ((di + k * 4) % 9), 5 + k * 10), participants: 12 + ((di * 7 + yi * 3 + k) % 40),
    summary: `${title} በ${y} ዓ.ም በተሳካ ሁኔታ ተከናውኗል።`,
  }))));

  const trends = SAMPLE_YEARS.map((y, i) => ({
    ...base, id: id("trend", y), academicYear: y, registrations: 120 + i * 18 + (i % 2) * 7, attendanceRate: 71 + i * 3,
    income: 85000 + i * 21000, expense: 64000 + i * 17500, leadershipChanges: 2 + (i % 3), departmentActivities: 20 + i * 4,
  }));

  return {
    ...buildMockPart2(tenantId, schoolSlug),
    academicYears: SAMPLE_YEARS.map((y) => ({ ...base, id: id("year", y), year: y, status: y === ACTIVE_YEAR ? "active" as const : "closed" as const })),
    students, education, leadership, departments, trends,
    counts: { financialReports: SAMPLE_YEARS.length * 4, archivedDocuments: 46 },
    countScope: { tenantId, schoolSlug },
  };
}
