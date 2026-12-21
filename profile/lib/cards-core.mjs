// Card builders that draw from config.json: header, about, stack, projects,
// links and footer.

import { Animator } from './anim.mjs';
import { SvgBuilder, fitText, fmt, wrapLines } from './svg.mjs';
import { iconMarkup } from './icons.mjs';
import { languageColor, squareColors } from './theme.mjs';
import { mulberry32, shortHash } from './data.mjs';

// ---------------------------------------------------------------------------
// 5x7 pixel font for the name in the header
// ---------------------------------------------------------------------------

export const PIXEL_FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  3: ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  9: ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
};

export function pixelName(value) {
  const cleaned = String(value || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
  return cleaned || 'XWUAN';
}

// ---------------------------------------------------------------------------
// 1. Header (1280 x 420)
// ---------------------------------------------------------------------------

export function buildHeader({ config, theme, avatar }) {
  const W = 1280;
  const H = 420;
  const anim = new Animator({ loop: 12.5, clearAt: 10.8, clearDur: 0.5, prefix: 'h' });
  const b = new SvgBuilder({ width: W, height: H, theme, anim, id: 'header' });
  b.title = `${config.name} - ${config.role}. ${config.location}. Mosaic portrait and pixel-square name.`;

  // Empty photo-grid squares come from one pattern; only filled pixels animate.
  const px = 38;
  const py = 30;
  const photoPitch = 9;
  const photoCell = 7.5;
  const photoOffset = (photoPitch - photoCell) / 2;
  b.def(
    `<pattern id="photoEmpty" x="${px}" y="${py}" width="${photoPitch}" height="${photoPitch}" patternUnits="userSpaceOnUse">` +
      `<rect width="${photoCell}" height="${photoCell}" rx="2" fill="${theme.empty}"/></pattern>`,
  );
  b.cardRect({ rx: 26 });
  b.add(
    `<rect x="${px}" y="${py}" width="${photoPitch * 40}" height="${photoPitch * 40}" fill="url(#photoEmpty)"/>`,
  );

  for (const cell of avatar.cells) {
    const cls = anim.add({
      at: 0.16 + cell.col * 0.042 + (cell.row % 4) * 0.035,
      build: 0.34,
      kind: 'pop',
    });
    const x = px + cell.col * photoPitch + photoOffset;
    const y = py + cell.row * photoPitch + photoOffset;
    b.add(
      `<rect class="${cls}" x="${fmt(x)}" y="${fmt(y)}" width="${photoCell}" height="${photoCell}" rx="2" fill="${theme.photoRamp[cell.d]}"/>`,
    );
  }

  // --- Pixel name on a random-contribution grid ---------------------------
  const rightX = 432;
  const rightW = 810;
  const centerX = rightX + rightW / 2;
  const name = pixelName(config.name);
  const cols = name.length * 6 + 1;
  const rows = 9;
  const pitch = Math.min(18, Math.floor((rightW - 14) / cols) * 10 / 10);
  const cell = pitch - 4;
  const rx = Math.max(2.2, cell * 0.24);
  const gridX = rightX + (rightW - cols * pitch) / 2;
  const gridY = 72;

  const isLetter = Array.from({ length: rows }, () => Array(cols).fill(false));
  [...name].forEach((char, letterIndex) => {
    const glyph = PIXEL_FONT[char];
    if (!glyph) return;
    for (let gy = 0; gy < 7; gy++) {
      for (let gx = 0; gx < 5; gx++) {
        if (glyph[gy][gx] === '1') {
          isLetter[gy + 1][1 + letterIndex * 6 + gx] = true;
        }
      }
    }
  });

  const sq = squareColors(theme);
  const rng = mulberry32(0x51a7 + name.length * 131);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const r = rng();
      const level = r < 0.5 ? 0 : r < 0.8 ? 1 : r < 0.94 ? 2 : 3;
      const x = gridX + col * pitch + 2;
      const y = gridY + row * pitch + 2;
      // Background contribution cell.
      b.add(
        `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(cell)}" height="${fmt(cell)}" rx="${fmt(rx)}" fill="${sq[level]}"/>`,
      );
      if (isLetter[row][col]) {
        const litCls = anim.add({
          at: 0.42 + col * 0.05,
          build: 0.34,
          kind: 'pop',
        });
        b.add(
          `<rect class="${litCls}" x="${fmt(x)}" y="${fmt(y)}" width="${fmt(cell)}" height="${fmt(cell)}" rx="${fmt(rx)}" fill="${theme.accent}"/>`,
        );
        // Soft white light sweeps across the lit cells after the name is built.
        const sweepCls = anim.add({
          at: 2.3 + col * 0.04,
          build: 0.5,
          kind: 'sweep',
          ease: 'ease-in-out',
        });
        b.add(
          `<rect class="${sweepCls}" x="${fmt(x)}" y="${fmt(y)}" width="${fmt(cell)}" height="${fmt(cell)}" rx="${fmt(rx)}" fill="#FFFFFF" opacity="0"/>`,
        );
      }
    }
  }

  // Role, wrapped and centered under the name grid.
  const roleLines = wrapLines(config.role || '', 36);
  const roleTop = 284;
  roleLines.forEach((line, i) => {
    const cls = anim.add({ at: 1.5 + i * 0.1, build: 0.4, kind: 'rise' });
    b.add(
      b.text(centerX, roleTop + i * 28, line, {
        size: 21,
        weight: 700,
        anchor: 'middle',
        cls,
      }),
    );
  });

  const locY = roleTop + Math.max(0, roleLines.length - 1) * 28 + 44;
  if (config.location) {
    const locText = config.location;
    const locWidth = locText.length * 15 * 0.6;
    const total = locWidth + 22;
    const startX = centerX - total / 2;
    const pinX = startX;
    const pinY = locY - 13;
    const locCls = anim.add({ at: 1.82, build: 0.4, kind: 'rise' });
    b.add(
      `<g class="${locCls}">` +
        `<g transform="translate(${fmt(pinX)} ${fmt(pinY)}) scale(.62)" fill="none" stroke="${theme.muted}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">` +
        `<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.4"/></g>` +
        b.text(startX + 22, locY, locText, { size: 15, fill: theme.muted }) +
        `</g>`,
    );
  }

  return b;
}

// ---------------------------------------------------------------------------
// 2. About / git log --graph (1280 x dynamic)
// ---------------------------------------------------------------------------

export function buildAbout({ config, theme }) {
  const W = 1280;
  const commits = Array.isArray(config.about) ? config.about : [];
  const n = Math.max(1, commits.length);
  const firstY = 112;
  const pitch = 46;
  const H = firstY + (n - 1) * pitch + 42;
  const anim = new Animator({ loop: 12, clearAt: 10.5, clearDur: 0.5, prefix: 'g' });
  const b = new SvgBuilder({ width: W, height: H, theme, anim, id: 'about' });
  b.title = `Git log graph with ${commits.length} entries: ${commits.map((c) => `${c.message} (${c.date})`).join('; ')}`;
  b.cardRect({ rx: 24 });
  b.titleRow({ command: 'git log --graph', x: 40, y: 48, dividerY: 66 });

  const nodeX = 52;
  const lineY1 = firstY - 6;
  const lineY2 = firstY + (n - 1) * pitch - 6;
  if (commits.length > 1) {
    const lineCls = anim.add({
      at: 0.2,
      build: 0.2 + (n - 1) * 0.48 + 0.24,
      kind: 'draw',
      ease: 'linear',
    });
    b.add(
      `<line class="${lineCls}" x1="${nodeX}" y1="${lineY1}" x2="${nodeX}" y2="${lineY2}" ` +
        `stroke="${theme.accent}" stroke-width="2.5" stroke-linecap="round" stroke-opacity=".65" ` +
        `pathLength="1" stroke-dasharray="1" stroke-dashoffset="0"/>`,
    );
  }

  commits.forEach((commit, i) => {
    const at = 0.2 + i * 0.48;
    const y = firstY + i * pitch;
    const nodeCls = anim.add({ at, build: 0.36, kind: 'pop' });
    const textCls = anim.add({ at: at + 0.05, build: 0.36, kind: 'rise' });
    const nodeSize = 12;
    b.add(
      `<rect class="${nodeCls}" x="${fmt(nodeX - nodeSize / 2)}" y="${fmt(y - 6 - nodeSize / 2)}" ` +
        `width="${nodeSize}" height="${nodeSize}" rx="3" fill="${theme.accent}"/>`,
    );

    const message = String(commit.message || '');
    const date = String(commit.date || '');
    const hash = shortHash(message);
    const hashX = 78;
    const hasHead = i === 0;
    const deco = '(HEAD -> main)';
    let msgX = hashX + 7 * 15 * 0.6 + 14;
    const parts = [];
    parts.push(b.text(hashX, y, hash, { size: 15, weight: 700, fill: theme.accent }));
    if (hasHead) {
      parts.push(b.text(msgX, y, deco, { size: 14, weight: 700, fill: theme.accent }));
      msgX += deco.length * 14 * 0.6 + 10;
    }

    const dateWidth = date.length * 14 * 0.6;
    const msgSize = 15.5;
    const maxMsgChars = Math.max(
      12,
      Math.floor((W - 40 - dateWidth - 24 - msgX) / (msgSize * 0.6)),
    );
    const shown = fitText(message, maxMsgChars);
    parts.push(b.text(msgX, y, shown, { size: msgSize, fill: theme.text }));
    parts.push(b.text(W - 40, y, date, { size: 14, fill: theme.muted, anchor: 'end' }));

    b.add(`<g class="${textCls}">${parts.join('')}</g>`);
  });

  return b;
}

// ---------------------------------------------------------------------------
// 3. Stack / ls stack/ (1280 x 316 for two rows)
// ---------------------------------------------------------------------------

export function buildStack({ config, theme }) {
  const W = 1280;
  const stack = Array.isArray(config.stack) ? config.stack.slice(0, 16) : [];
  const cols = 8;
  const padX = 40;
  const gap = 16;
  const tileH = 92;
  const rowGap = 16;
  const top = 88;
  const rows = Math.max(1, Math.ceil(stack.length / cols));
  const H = top + rows * tileH + (rows - 1) * rowGap + 28;
  const anim = new Animator({ loop: 13, clearAt: 11.4, clearDur: 0.55, prefix: 's' });
  const b = new SvgBuilder({ width: W, height: H, theme, anim, id: 'stack' });
  b.title = `Stack: ${stack.map((item) => item.name).join(', ') || 'empty'}`;
  b.cardRect({ rx: 24 });
  b.titleRow({ command: 'ls stack/', x: 40, y: 46, dividerY: 66 });

  const tileW = (W - padX * 2 - gap * (cols - 1)) / cols;
  stack.forEach((item, i) => {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const x = padX + col * (tileW + gap);
    const y = top + row * (tileH + rowGap);
    const cls = anim.add({ at: 0.24 + i * 0.115, build: 0.55, kind: 'flip' });
    const label = fitText(item.name, Math.floor((tileW - 12) / (13.5 * 0.6)));
    b.add(
      `<g class="${cls}">` +
        `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(tileW)}" height="${tileH}" rx="16" fill="${theme.tile}"/>` +
        iconMarkup({
          slug: item.icon || item.name,
          x: x + tileW / 2 - 18,
          y: y + 14,
          size: 36,
          color: theme.text,
        }) +
        b.text(x + tileW / 2, y + 76, label, {
          size: 13.5,
          weight: 700,
          fill: theme.text,
          anchor: 'middle',
        }) +
        `</g>`,
    );
  });

  return b;
}

// ---------------------------------------------------------------------------
// 7a. Projects heading (1280 x 86)
// ---------------------------------------------------------------------------

export function buildProjectsHeading({ theme }) {
  const W = 1280;
  const H = 86;
  const anim = new Animator({ loop: 11, clearAt: 9.6, clearDur: 0.45, prefix: 'p' });
  const b = new SvgBuilder({ width: W, height: H, theme, anim, id: 'projects-heading' });
  b.title = 'Projects heading with a small strip of contribution squares.';
  b.cardRect({ rx: 20 });
  b.titleRow({ command: 'ls projects/', x: 40, y: 52, dividerY: null, size: 22 });

  const sq = squareColors(theme);
  const count = 22;
  const size = 10;
  const gap = 5;
  const startX = W - 40 - (count * (size + gap) - gap);
  const rng = mulberry32(0x5151);
  for (let i = 0; i < count; i++) {
    const r = rng();
    const level = r < 0.22 ? 1 : r < 0.5 ? 2 : r < 0.82 ? 3 : 4;
    const cls = anim.add({ at: 0.22 + i * 0.032, build: 0.3, kind: 'pop' });
    b.add(
      `<rect class="${cls}" x="${fmt(startX + i * (size + gap))}" y="38" width="${size}" height="${size}" rx="2.5" fill="${sq[level]}"/>`,
    );
  }
  return b;
}

// ---------------------------------------------------------------------------
// 7b. Project cards (630 x dynamic, uniform across all projects)
// ---------------------------------------------------------------------------

export function projectLayout(config) {
  const projects = Array.isArray(config.projects) ? config.projects : [];
  const descSize = 15;
  const maxChars = 60;
  const wrapped = projects.map((project) => wrapLines(project.description || '', maxChars));
  const maxLines = Math.max(2, ...wrapped.map((lines) => lines.length));
  const descFirst = 90;
  const lineH = 24;
  const tagsTop = descFirst + (maxLines - 1) * lineH + 12;
  const langBase = tagsTop + 26 + 36;
  const height = langBase + 34;
  return { projects, wrapped, maxLines, descFirst, lineH, tagsTop, langBase, height, descSize };
}

export function buildProjectCard({ config, theme, index }) {
  const layout = projectLayout(config);
  const project = layout.projects[index];
  const lines = layout.wrapped[index];
  const W = 630;
  const H = layout.height;
  const anim = new Animator({ loop: 12, clearAt: 10.6, clearDur: 0.5, prefix: 'j' });
  const b = new SvgBuilder({ width: W, height: H, theme, anim, id: `project-${index + 1}` });
  const tags = Array.isArray(project.tags) ? project.tags.slice(0, 3) : [];
  b.title = `${project.name}: ${project.description} Main language: ${project.language}. Tags: ${tags.join(', ')}.`;
  b.cardRect({ rx: 22 });

  // Accent square + repo name.
  const bulletCls = anim.add({ at: 0.18, build: 0.34, kind: 'pop' });
  b.add(
    `<rect class="${bulletCls}" x="30" y="31" width="12" height="12" rx="3" fill="${theme.accent}"/>`,
  );
  const nameCls = anim.add({ at: 0.22, build: 0.42, kind: 'rise' });
  const maxNameChars = Math.floor((W - 30 - 54) / (22 * 0.6));
  b.add(
    b.text(54, 46, fitText(project.name, maxNameChars), {
      size: 22,
      weight: 700,
      fill: theme.text,
      cls: nameCls,
    }),
  );

  // Wrapped description.
  lines.forEach((line, i) => {
    const cls = anim.add({ at: 0.42 + i * 0.11, build: 0.4, kind: 'rise' });
    b.add(
      b.text(30, layout.descFirst + i * layout.lineH, line, {
        size: layout.descSize,
        fill: theme.text,
        cls,
      }),
    );
  });

  // Tag pills.
  const tagSize = 12;
  const tagPad = 11;
  const tagH = 26;
  let tagX = 30;
  tags.forEach((tag, i) => {
    const label = fitText(tag, 18);
    const width = Math.ceil(label.length * tagSize * 0.6 + tagPad * 2);
    const cls = anim.add({ at: 0.74 + i * 0.09, build: 0.34, kind: 'pop' });
    b.add(
      `<g class="${cls}">` +
        `<rect x="${fmt(tagX)}" y="${fmt(layout.tagsTop)}" width="${width}" height="${tagH}" rx="7" fill="${theme.empty}"/>` +
        b.text(tagX + tagPad, layout.tagsTop + 17.5, label, {
          size: tagSize,
          weight: 700,
          fill: theme.muted,
        }) +
        `</g>`,
    );
    tagX += width + 8;
  });

  // Language dot + name.
  const langColor = languageColor(project.language, theme.name);
  const dotCls = anim.add({ at: 1.04, build: 0.32, kind: 'pop' });
  const langCls = anim.add({ at: 1.08, build: 0.38, kind: 'rise' });
  b.add(
    `<rect class="${dotCls}" x="30" y="${fmt(layout.langBase - 11)}" width="11" height="11" rx="2.5" fill="${langColor}"/>`,
  );
  b.add(
    b.text(50, layout.langBase, fitText(project.language, 24), {
      size: 14,
      weight: 700,
      fill: theme.text,
      cls: langCls,
    }),
  );

  return b;
}

// ---------------------------------------------------------------------------
// 8. Link buttons (300 x 76 each)
// ---------------------------------------------------------------------------

export function buildLinkCard({ config, theme, index }) {
  const link = config.links[index];
  const W = 300;
  const H = 76;
  const anim = new Animator({ loop: 12, clearAt: 10.4, clearDur: 0.5, prefix: 'l' });
  const b = new SvgBuilder({ width: W, height: H, theme, anim, id: `link-${index + 1}` });
  b.title = `Link: ${link.label}`;
  b.cardRect({ rx: 20 });
  const cls = anim.add({ at: 0.22 + index * 0.12, build: 0.5, kind: 'flip' });
  b.add(
    `<g class="${cls}">` +
      iconMarkup({
        slug: link.icon || link.label,
        x: 25,
        y: 25,
        size: 26,
        color: theme.text,
      }) +
      b.text(63, 45, fitText(link.label, 22), { size: 16, weight: 700, fill: theme.text }) +
      `</g>`,
  );
  return b;
}

// ---------------------------------------------------------------------------
// 9. Footer / git push (1280 x 152)
// ---------------------------------------------------------------------------

export function buildFooter({ config, theme }) {
  const W = 1280;
  const H = 152;
  const anim = new Animator({ loop: 12, clearAt: 10.5, clearDur: 0.5, prefix: 'f' });
  const b = new SvgBuilder({ width: W, height: H, theme, anim, id: 'footer' });
  const command = config.footer?.command || 'git push origin main';
  const message = config.footer?.message || 'Everything up-to-date';
  b.title = `${command}: a bar of squares fills up, then "${message}".`;
  b.cardRect({ rx: 24 });
  b.titleRow({ command, x: 40, y: 46, dividerY: null, size: 20 });

  const count = 60;
  const size = 14;
  const gap = 6;
  const pitch = size + gap;
  const barW = count * pitch - gap;
  const x0 = (W - barW) / 2;
  const y = 68;
  const sq = squareColors(theme);
  b.def(
    `<pattern id="barEmpty" x="${fmt(x0)}" y="${y}" width="${pitch}" height="${pitch}" patternUnits="userSpaceOnUse">` +
      `<rect width="${size}" height="${size}" rx="3.5" fill="${theme.empty}"/></pattern>`,
  );
  b.add(`<rect x="${fmt(x0)}" y="${y}" width="${barW}" height="${size}" fill="url(#barEmpty)"/>`);

  for (let i = 0; i < count; i++) {
    const frac = i / (count - 1);
    const fill = frac < 0.16 ? sq[1] : frac < 0.38 ? sq[2] : frac < 0.7 ? sq[3] : sq[4];
    const cls = anim.add({ at: 0.28 + i * 0.034, build: 0.32, kind: 'pop' });
    b.add(
      `<rect class="${cls}" x="${fmt(x0 + i * pitch)}" y="${y}" width="${size}" height="${size}" rx="3.5" fill="${fill}"/>`,
    );
  }

  const msgAt = 0.28 + (count - 1) * 0.034 + 0.38;
  const msgCls = anim.add({ at: msgAt, build: 0.4, kind: 'rise' });
  b.add(
    b.text(x0, 124, fitText(message, 70), {
      size: 16,
      fill: theme.muted,
      cls: msgCls,
    }),
  );
  return b;
}
