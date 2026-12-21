// Card builders driven by fetched GitHub data (or the labelled sample data):
// stats towers, language grid and the full-year contribution streak graph.

import { Animator } from './anim.mjs';
import { SvgBuilder, fitText, fmt } from './svg.mjs';
import { languagePalette, squareColors } from './theme.mjs';
import {
  MONTHS,
  addDaysISO,
  allocateLanguageCells,
  formatRange,
  parseISO,
} from './data.mjs';

// ---------------------------------------------------------------------------
// 4. Stats / git stats (630 x 456)
// ---------------------------------------------------------------------------

export function buildStats({ data, theme }) {
  const W = 630;
  const H = 456;
  const anim = new Animator({ loop: 12, clearAt: 10.4, clearDur: 0.5, prefix: 't' });
  const b = new SvgBuilder({ width: W, height: H, theme, anim, id: 'stats' });
  const sample = Boolean(data.statsSample);

  const items = [
    { key: 'commits', label: 'commits' },
    { key: 'pullRequests', label: 'PRs' },
    { key: 'issues', label: 'issues' },
    { key: 'stars', label: 'stars' },
    { key: 'repos', label: 'repos' },
  ];
  const values = items.map((item) => Math.max(0, Number(data.stats[item.key]) || 0));
  b.title =
    `Git stats: ${values[0]} commits, ${values[1]} pull requests, ${values[2]} issues, ` +
    `${values[3]} stars, ${values[4]} repositories.${sample ? ' Sample data.' : ''}`;

  b.cardRect({ rx: 22 });
  b.titleRow({
    command: 'git stats',
    x: 34,
    y: 46,
    dividerY: 66,
    sample,
    badgeTop: 24,
  });

  const baselineY = 390;
  const maxBlocks = 11;
  const pitchY = 20;
  const blockH = 16;
  const blockW = 18;
  const gapX = 4;
  const stepX = blockW + gapX; // 22
  const left = 34;
  const right = W - 34;
  const colW = (right - left) / items.length;
  const maxValue = Math.max(1, ...values);
  const logMax = Math.log10(maxValue + 1);
  const sq = squareColors(theme);

  b.add(
    `<line x1="${left}" y1="${baselineY + 1}" x2="${right}" y2="${baselineY + 1}" stroke="${theme.border}" stroke-width="1.5"/>`,
  );

  items.forEach((item, i) => {
    const cx = left + (i + 0.5) * colW;
    const value = values[i];
    const blocks =
      value <= 0 || maxValue <= 0
        ? 0
        : Math.max(1, Math.round((Math.log10(value + 1) / logMax) * maxBlocks));

    // Label under the baseline.
    const labelCls = anim.add({ at: 0.12 + i * 0.04, build: 0.32, kind: 'fade' });
    b.add(
      b.text(cx, 430, item.label, {
        size: 13,
        fill: theme.muted,
        anchor: 'middle',
        cls: labelCls,
      }),
    );

    // Three blocks wide, stacked bottom -> top so the tower rises.
    const columnOffsets = [-stepX, 0, stepX];
    for (let j = 0; j < blocks; j++) {
      const y = baselineY - j * pitchY - blockH;
      const level = 4 - Math.round((j / (blocks - 1 || 1)) * 2);
      const fill = sq[level];
      for (let k = 0; k < 3; k++) {
        const cls = anim.add({
          at: 0.28 + i * 0.13 + j * 0.048 + k * 0.02,
          build: 0.42,
          kind: 'drop',
        });
        b.add(
          `<rect class="${cls}" x="${fmt(cx + columnOffsets[k] - blockW / 2)}" y="${fmt(y)}" ` +
            `width="${blockW}" height="${blockH}" rx="4" fill="${fill}"/>`,
        );
      }
    }

    // Number floats just above the tower (or at the baseline when zero).
    const numberY = baselineY - blocks * pitchY + gapX * 1 - 8;
    const numCls = anim.add({
      at: 0.32 + i * 0.13 + blocks * 0.048 + 0.14,
      build: 0.4,
      kind: 'rise',
    });
    b.add(
      b.text(cx, numberY, String(value), {
        size: 21,
        weight: 700,
        fill: theme.text,
        anchor: 'middle',
        cls: numCls,
      }),
    );
  });

  return b;
}

// ---------------------------------------------------------------------------
// 5. Languages / cloc --languages (630 x 456)
// ---------------------------------------------------------------------------

export function buildLanguages({ data, theme }) {
  const W = 630;
  const H = 456;
  const anim = new Animator({ loop: 12, clearAt: 10.4, clearDur: 0.5, prefix: 'l' });
  const b = new SvgBuilder({ width: W, height: H, theme, anim, id: 'languages' });
  const sample = Boolean(data.languagesSample);
  const { entries, cells } = allocateLanguageCells(data.languages, 6);
  const palette = languagePalette(theme);

  b.title =
    `Language sizes as a 10x10 grid of 1% squares: ` +
    `${entries.map((entry) => `${entry.name} ${entry.cells}%`).join(', ')}.${sample ? ' Sample data.' : ''}`;

  b.cardRect({ rx: 22 });
  b.titleRow({
    command: 'cloc --languages',
    x: 34,
    y: 46,
    dividerY: 66,
    sample,
    badgeTop: 24,
  });

  const gridX = 34;
  const gridY = 100;
  const pitch = 30;
  const cell = 25;
  b.def(
    `<pattern id="langEmpty" x="${gridX}" y="${gridY}" width="${pitch}" height="${pitch}" patternUnits="userSpaceOnUse">` +
      `<rect width="${cell}" height="${cell}" rx="5" fill="${theme.empty}"/></pattern>`,
  );
  b.add(
    `<rect x="${gridX}" y="${gridY}" width="${pitch * 10 - (pitch - cell)}" height="${pitch * 10 - (pitch - cell)}" fill="url(#langEmpty)"/>`,
  );

  for (let i = 0; i < 100; i++) {
    const row = Math.floor(i / 10);
    const col = i % 10;
    const colorIndex = cells[i] ?? 0;
    const cls = anim.add({ at: 0.34 + i * 0.024, build: 0.28, kind: 'pop' });
    b.add(
      `<rect class="${cls}" x="${fmt(gridX + col * pitch)}" y="${fmt(gridY + row * pitch)}" ` +
        `width="${cell}" height="${cell}" rx="5" fill="${palette[colorIndex]}"/>`,
    );
  }

  const legendX = 354;
  const legendTop = 142;
  const rowH = 36;
  entries.forEach((entry, i) => {
    const y = legendTop + i * rowH;
    const swatchCls = anim.add({ at: 1.85 + i * 0.1, build: 0.38, kind: 'pop' });
    const nameCls = anim.add({ at: 1.95 + i * 0.1, build: 0.38, kind: 'rise' });
    const pctCls = anim.add({ at: 2.0 + i * 0.1, build: 0.38, kind: 'rise' });
    b.add(
      `<rect class="${swatchCls}" x="${legendX}" y="${fmt(y - 12)}" width="14" height="14" rx="3.5" fill="${palette[entry.colorIndex]}"/>`,
    );
    b.add(
      b.text(legendX + 23, y, fitText(entry.name, 22), {
        size: 14,
        fill: theme.text,
        cls: nameCls,
      }),
    );
    b.add(
      b.text(W - 34, y, `${entry.cells}%`, {
        size: 14,
        weight: 700,
        fill: theme.text,
        anchor: 'end',
        cls: pctCls,
      }),
    );
  });

  return b;
}

// ---------------------------------------------------------------------------
// 6. Streak / git log --since="1 year ago" (1280 x 332)
// ---------------------------------------------------------------------------

export function buildStreak({ data, theme }) {
  const W = 1280;
  const H = 332;
  const anim = new Animator({ loop: 13, clearAt: 11.4, clearDur: 0.55, prefix: 'r' });
  const b = new SvgBuilder({ width: W, height: H, theme, anim, id: 'streak' });
  const sample = Boolean(data.calendarSample);
  const { calendar, streaks } = data;
  const weeks = calendar.weeks;
  const weekCount = Math.max(1, weeks.length);
  const current = streaks.current;
  const longest = streaks.longest;
  const totalText = Number(streaks.total).toLocaleString('en-US');
  const dayWord = (n) => (n === 1 ? 'day' : 'days');
  const currentRange = current.length
    ? formatRange(current.start, current.end)
    : 'no active streak';
  const longestRange = longest.length
    ? formatRange(longest.start, longest.end)
    : 'no contributions yet';
  const totalRange = formatRange(calendar.range.start, calendar.range.end);

  b.title =
    `Contribution calendar, ${totalRange}: ${totalText} total contributions. ` +
    `Current streak: ${current.length} ${dayWord(current.length)}${current.length ? ` (${currentRange})` : ''}. ` +
    `Longest streak: ${longest.length} ${dayWord(longest.length)}${longest.length ? ` (${longestRange})` : ''}.` +
    `${sample ? ' Sample data.' : ''}`;

  b.cardRect({ rx: 24 });
  b.titleRow({
    command: 'git log --since="1 year ago"',
    x: 40,
    y: 46,
    dividerY: 66,
    sample,
    badgeTop: 25,
  });

  const graphX = 84;
  const statsX = 910;
  const maxGraphRight = statsX - 30;
  const pitchX = Math.min(15, Math.floor(((maxGraphRight - graphX) / weekCount) * 100) / 100);
  const cell = Math.min(12, pitchX - 2.5);
  const gridTop = 110;
  const monthY = 96;
  const sq = squareColors(theme);

  // Month labels above the week columns.
  const monthLabels = [];
  const pushMonthLabel = (col, month) => {
    const last = monthLabels[monthLabels.length - 1];
    if (!last) {
      monthLabels.push({ col, month });
    } else if (col > last.col) {
      if (col - last.col >= 2) monthLabels.push({ col, month });
    } else if (col === last.col) {
      last.month = month;
    }
  };
  const firstDay = weeks[0]?.days[0];
  if (firstDay) pushMonthLabel(0, parseISO(firstDay.date).getUTCMonth());
  weeks.forEach((week, wi) => {
    for (const day of week.days) {
      if (day.date.slice(8, 10) === '01') {
        pushMonthLabel(wi, parseISO(day.date).getUTCMonth());
      }
    }
  });
  for (const label of monthLabels) {
    b.add(
      b.text(graphX + label.col * pitchX, monthY, MONTHS[label.month], {
        size: 12,
        fill: theme.muted,
      }),
    );
  }

  // Weekday labels (Sunday is row 0, as in GitHub's contribution graph).
  ['Mon', 'Wed', 'Fri'].forEach((label, idx) => {
    const row = 1 + idx * 2;
    b.add(
      b.text(graphX - 10, gridTop + row * pitchX + cell / 2 + 4, label, {
        size: 11,
        fill: theme.muted,
        anchor: 'end',
      }),
    );
  });

  // Base contribution graph: every day pops in with a small weekly ripple.
  const cellByDate = new Map();
  weeks.forEach((week, wi) => {
    for (const day of week.days) {
      const row = parseISO(day.date).getUTCDay();
      const x = graphX + wi * pitchX;
      const y = gridTop + row * pitchX;
      cellByDate.set(day.date, { x, y });
      const cls = anim.add({
        at: 0.16 + wi * 0.024 + row * 0.008,
        build: 0.3,
        kind: 'pop',
      });
      b.add(
        `<rect class="${cls}" x="${fmt(x)}" y="${fmt(y)}" width="${fmt(cell)}" height="${fmt(cell)}" ` +
          `rx="2.5" fill="${sq[Math.max(0, Math.min(4, day.level))]}"/>`,
      );
    }
  });

  // Longest streak lights up one day at a time, outlined against the graph.
  if (longest.length > 0) {
    const startAt = 2.0;
    const step = Math.min(0.075, (11.4 - startAt - 0.5) / Math.max(1, longest.length - 1));
    for (let k = 0; k < longest.length; k++) {
      const date = addDaysISO(longest.start, k);
      const pos = cellByDate.get(date);
      if (!pos) continue;
      const cls = anim.add({ at: startAt + k * step, build: 0.3, kind: 'pop' });
      b.add(
        `<rect class="${cls}" x="${fmt(pos.x)}" y="${fmt(pos.y)}" width="${fmt(cell)}" height="${fmt(cell)}" ` +
          `rx="3" fill="${theme.accent}" stroke="${theme.bg}" stroke-width="2.4" paint-order="stroke"/>`,
      );
    }
  }

  // Legend under the graph.
  const captionY = 252;
  const legendIconY = captionY - 12;
  b.add(
    `<rect x="${graphX}" y="${legendIconY}" width="13" height="13" rx="3" fill="${theme.empty}" stroke="${theme.accent}" stroke-width="1.6"/>`,
    `<rect x="${fmt(graphX + 3.4)}" y="${fmt(legendIconY + 3.4)}" width="6.2" height="6.2" rx="1.5" fill="${theme.accent}"/>`,
  );
  b.add(
    b.text(graphX + 21, captionY, 'outlined squares = longest streak', {
      size: 12.5,
      fill: theme.muted,
    }),
  );

  // Summary column.
  const statBlocks = [
    {
      label: 'total contributions',
      value: totalText,
      detail: totalRange,
      labelY: 102,
      valueY: 134,
      detailY: 154,
      valueSize: 30,
      at: 0.62,
    },
    {
      label: 'current streak',
      value: `${current.length} ${dayWord(current.length)}`,
      detail: currentRange,
      labelY: 190,
      valueY: 219,
      detailY: 238,
      valueSize: 26,
      at: 0.82,
    },
    {
      label: 'longest streak',
      value: `${longest.length} ${dayWord(longest.length)}`,
      detail: longestRange,
      labelY: 266,
      valueY: 295,
      detailY: 314,
      valueSize: 26,
      at: 1.02,
    },
  ];
  const detailMax = Math.floor((W - 40 - statsX) / (12 * 0.6));
  statBlocks.forEach((block) => {
    const cls = anim.add({ at: block.at, build: 0.4, kind: 'rise' });
    b.add(
      `<g class="${cls}">` +
        b.text(statsX, block.labelY, block.label, { size: 12, weight: 700, fill: theme.muted }) +
        b.text(statsX, block.valueY, block.value, {
          size: block.valueSize,
          weight: 700,
          fill: theme.accent,
        }) +
        b.text(statsX, block.detailY, fitText(block.detail, detailMax), {
          size: 12,
          fill: theme.muted,
        }) +
        `</g>`,
    );
  });

  return b;
}
