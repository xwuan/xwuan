// Data helpers shared by fetch.mjs, render.mjs and the preview server:
// calendar normalisation, streak maths, language-cell allocation and the
// clearly-labelled sample data used when no GraphQL data is available.

export const SAMPLE_STATS = {
  commits: 128,
  pullRequests: 6,
  issues: 4,
  stars: 12,
  repos: 8,
  followers: 3,
};

export const SAMPLE_LANGUAGES = [
  { name: 'TypeScript', size: 34816 },
  { name: 'Python', size: 27648 },
  { name: 'JavaScript', size: 20480 },
  { name: 'HTML', size: 9216 },
  { name: 'CSS', size: 6144 },
  { name: 'Other', size: 4096 },
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_INDEX = new Map(MONTHS.map((name, index) => [name, index]));

export function toISO(date) {
  return date.toISOString().slice(0, 10);
}

export function parseISO(iso) {
  const [year, month, day] = String(iso).split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function addDaysISO(iso, amount) {
  const date = parseISO(iso);
  date.setUTCDate(date.getUTCDate() + amount);
  return toISO(date);
}

export function todayISO() {
  return toISO(new Date());
}

export function formatShortDate(iso) {
  if (!iso) return '';
  const date = parseISO(iso);
  return `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;
}

export function formatRange(start, end) {
  if (!start || !end) return '';
  return `${formatShortDate(start)} - ${formatShortDate(end)}`;
}

/** Small deterministic PRNG so sample-looking data is stable across runs. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a 32-bit hash, formatted as the 7-character git-style short hash. */
export function shortHash(text) {
  let hash = 0x811c9dc5;
  for (const ch of String(text)) {
    hash ^= ch.codePointAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0').slice(0, 7);
}

function levelsFor(counts) {
  const positive = counts.filter((n) => n > 0).sort((a, b) => a - b);
  if (!positive.length) return counts.map(() => 0);
  const q = (p) => positive[Math.min(positive.length - 1, Math.floor(p * positive.length))];
  const t1 = q(0.25);
  const t2 = q(0.5);
  const t3 = q(0.75);
  return counts.map((count) => {
    if (count <= 0) return 0;
    if (count <= t1) return 1;
    if (count <= t2) return 2;
    if (count <= t3) return 3;
    return 4;
  });
}

/**
 * Build a realistic, deterministic sample contribution calendar ending today.
 * It always contains a 5-day current streak and a 21-day longest streak.
 */
export function buildSampleCalendar(endDate = todayISO()) {
  const end = parseISO(endDate);
  const rawStart = parseISO(addDaysISO(endDate, -364));
  // Back up to Sunday so the calendar has GitHub-style full weeks.
  rawStart.setUTCDate(rawStart.getUTCDate() - rawStart.getUTCDay());
  const startISO = toISO(rawStart);
  const n = Math.round((end - rawStart) / 86400000) + 1;
  const seed = 0x5eed + rawStart.getUTCFullYear() * 97 + end.getUTCFullYear() * 13;
  const rng = mulberry32(seed);

  const counts = [];
  for (let i = 0; i < n; i++) {
    const iso = addDaysISO(startISO, i);
    const dow = parseISO(iso).getUTCDay();
    const weekend = dow === 0 || dow === 6;
    const quietWeek = Math.floor(i / 7) % 9 === 4;
    const zeroChance = quietWeek ? 0.7 : weekend ? 0.5 : 0.34;
    if (rng() < zeroChance) {
      counts.push(0);
    } else {
      counts.push(1 + Math.floor(rng() * (weekend ? 5 : 11)));
    }
  }

  // An intentional longest streak, isolated by zeroes on both sides.
  const longestLen = 21;
  const longestStart = Math.floor(n * 0.64);
  counts[Math.max(0, longestStart - 1)] = 0;
  for (let i = 0; i < longestLen; i++) {
    counts[longestStart + i] = 3 + Math.floor(rng() * 8);
  }
  counts[Math.min(n - 1, longestStart + longestLen)] = 0;

  // A short current streak ending today.
  const currentLen = 5;
  const currentStart = n - currentLen;
  counts[currentStart - 1] = 0;
  for (let i = currentStart; i < n; i++) {
    counts[i] = 2 + Math.floor(rng() * 8);
  }

  const levels = levelsFor(counts);
  const days = counts.map((count, i) => ({
    date: addDaysISO(startISO, i),
    count,
    level: levels[i],
  }));

  const weeks = [];
  for (const day of days) {
    const dow = parseISO(day.date).getUTCDay();
    if (dow === 0 || weeks.length === 0) weeks.push({ days: [] });
    weeks[weeks.length - 1].days.push(day);
  }

  return {
    total: counts.reduce((sum, n) => sum + n, 0),
    weeks,
    range: { start: startISO, end: toISO(end) },
  };
}

/** Accepts the stored github.json shape or raw GraphQL weeks. */
export function normalizeCalendar(calendar) {
  const weeksIn = Array.isArray(calendar?.weeks) ? calendar.weeks : [];
  const weeks = weeksIn
    .map((week) => ({
      days: (week.days || [])
        .map((day) => ({
          date: day.date,
          count: Number(day.count ?? day.contributionCount ?? 0),
          level: normalizeLevel(day.level ?? day.contributionLevel),
        }))
        .filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day.date || ''))
        .sort((a, b) => a.date.localeCompare(b.date)),
    }))
    .filter((week) => week.days.length > 0)
    .sort((a, b) => a.days[0].date.localeCompare(b.days[0].date));

  const days = weeks.flatMap((week) => week.days);
  return {
    total: Number.isFinite(calendar?.total) ? calendar.total : days.reduce((sum, d) => sum + d.count, 0),
    weeks,
    days,
    range: {
      start: days[0]?.date || null,
      end: days[days.length - 1]?.date || null,
    },
  };
}

function normalizeLevel(level) {
  if (typeof level === 'number' && Number.isFinite(level)) return Math.max(0, Math.min(4, Math.round(level)));
  const map = {
    NONE: 0,
    FIRST_QUARTILE: 1,
    SECOND_QUARTILE: 2,
    THIRD_QUARTILE: 3,
    FOURTH_QUARTILE: 4,
  };
  return map[level] ?? 0;
}

/**
 * Longest streak: longest run of consecutive days with count > 0.
 * Current streak: run ending on the latest day, or yesterday when today's
 * square is still empty (the current day may not be over yet).
 */
export function computeStreaks(calendar) {
  const days = calendar.days || calendar.weeks.flatMap((week) => week.days);
  let longest = { length: 0, start: null, end: null };
  let runStart = 0;
  for (let i = 0; i <= days.length; i++) {
    const active = i < days.length && days[i].count > 0;
    if (active) continue;
    const length = i - runStart;
    if (length > longest.length) {
      longest = { length, start: days[runStart].date, end: days[i - 1].date };
    }
    runStart = i + 1;
  }

  let endIdx = days.length - 1;
  if (endIdx >= 0 && days[endIdx].count === 0 && endIdx > 0 && days[endIdx - 1].count > 0) {
    endIdx -= 1;
  }
  let startIdx = endIdx;
  while (startIdx >= 0 && days[startIdx].count > 0) startIdx -= 1;
  const currentLength = endIdx >= 0 && days[endIdx].count > 0 ? endIdx - startIdx : 0;
  const current =
    currentLength > 0
      ? { length: currentLength, start: days[startIdx + 1].date, end: days[endIdx].date }
      : { length: 0, start: null, end: null };

  const counts = days.filter((d) => d.count > 0).map((d) => d.count);
  const info = {
    total: Number.isFinite(calendar.total) ? calendar.total : days.reduce((sum, d) => sum + d.count, 0),
    current,
    longest,
    days,
    maxCount: counts.length ? Math.max(...counts) : 0,
  };
  return info;
}

/**
 * Turn language byte sizes into a list of legend entries plus a 100-cell
 * allocation (largest-remainder method), so the 10x10 grid is exactly 100%.
 */
export function allocateLanguageCells(languages, maxRows = 6) {
  const cleaned = (languages || [])
    .map((lang) => ({ name: String(lang.name || 'Unknown'), size: Number(lang.size) || 0 }))
    .filter((lang) => lang.size > 0)
    .sort((a, b) => b.size - a.size);

  if (!cleaned.length) return { entries: [], cells: [], total: 0 };

  let grouped;
  if (cleaned.length > maxRows) {
    const top = cleaned.slice(0, maxRows - 1);
    const restSize = cleaned.slice(maxRows - 1).reduce((sum, lang) => sum + lang.size, 0);
    grouped = [...top, { name: 'Other', size: restSize }];
  } else {
    grouped = cleaned;
  }

  const total = grouped.reduce((sum, lang) => sum + lang.size, 0);
  const exact = grouped.map((lang) => (lang.size / total) * 100);
  const floors = exact.map((p) => Math.floor(p));
  let remaining = Math.max(0, 100 - floors.reduce((sum, n) => sum + n, 0));
  const order = exact
    .map((p, i) => ({ i, frac: p - Math.floor(p) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; k < order.length && remaining > 0; k++, remaining--) floors[order[k].i] += 1;

  // Languages that round down to zero whole squares are left out of the
  // legend; keeping only visible entries also keeps the colour order compact.
  const entries = grouped
    .map((lang, i) => ({
      name: lang.name,
      size: lang.size,
      percent: exact[i],
      cells: floors[i],
    }))
    .filter((entry) => entry.cells > 0)
    .map((entry, i) => ({ ...entry, colorIndex: i % 6 }));
  const cells = [];
  for (const entry of entries) {
    for (let k = 0; k < entry.cells; k++) cells.push(entry.colorIndex);
  }
  // Guard against unexpected float edge cases: the grid must always hold 100 cells.
  while (cells.length < 100) cells.push(entries[entries.length - 1].colorIndex);
  cells.length = 100;
  return { entries, cells, total };
}

/** Resolve fetched vs. sample sections, keeping sample flags per card. */
export function resolveData(fetched = null, today = todayISO()) {
  const statsKeys = ['commits', 'pullRequests', 'issues', 'stars', 'repos'];
  const statsOk =
    fetched?.stats && statsKeys.every((key) => Number.isFinite(Number(fetched.stats[key])));
  const languagesOk =
    Array.isArray(fetched?.languages) &&
    fetched.languages.some((lang) => Number(lang.size) > 0);
  const calendarOk =
    Array.isArray(fetched?.contributions?.weeks) &&
    fetched.contributions.weeks.some((week) => Array.isArray(week.days) && week.days.length > 0);

  const calendar = calendarOk
    ? normalizeCalendar(fetched.contributions)
    : normalizeCalendar(buildSampleCalendar(today));

  return {
    fetched,
    stats: statsOk
      ? Object.fromEntries(statsKeys.concat('followers').map((key) => [key, Number(fetched.stats[key] ?? 0)]))
      : { ...SAMPLE_STATS },
    statsSample: !statsOk,
    languages: languagesOk ? fetched.languages : SAMPLE_LANGUAGES,
    languagesSample: !languagesOk,
    calendar,
    calendarSample: !calendarOk,
    streaks: computeStreaks(calendar),
  };
}

export { MONTH_INDEX, MONTHS };
