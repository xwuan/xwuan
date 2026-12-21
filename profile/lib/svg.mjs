import { num } from './anim.mjs';

export function esc(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export const fmt = (value, digits = 2) => num(value, digits);

/** Wrap words to a maximum character count, preserving word boundaries. */
export function wrapLines(text, maxChars) {
  const words = String(text).trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

/** Truncate a label by characters, ASCII-safe. */
export function fitText(text, maxChars) {
  const str = String(text);
  if (str.length <= maxChars) return str;
  return `${str.slice(0, Math.max(0, maxChars - 2)).trimEnd()}..`;
}

/** Strip trailing zeros for compact CSS numbers. */
export function cssNum(value, digits = 3) {
  return num(value, digits);
}

/**
 * Per-card SVG builder. It collects defs/body and every character handed to
 * text(), so render.mjs can subset JetBrains Mono to exactly those glyphs.
 */
export class SvgBuilder {
  constructor({ width, height, theme, anim, id }) {
    this.width = width;
    this.height = height;
    this.theme = theme;
    this.anim = anim;
    this.id = id;
    this.defs = [];
    this.parts = [];
    this.chars = new Set([' ', '\u00a0']);
  }

  def(markup) {
    this.defs.push(markup);
    return this;
  }

  add(...markup) {
    for (const item of markup) {
      if (item !== undefined && item !== null && item !== '') this.parts.push(item);
    }
    return this;
  }

  text(x, y, str, options = {}) {
    const {
      size = 14,
      fill = this.theme.text,
      weight = 400,
      anchor = 'start',
      opacity = 1,
      cls = '',
      extra = '',
    } = options;
    const value = String(str);
    for (const ch of value) this.chars.add(ch);
    const attrs = [
      `x="${fmt(x)}"`,
      `y="${fmt(y)}"`,
      `font-size="${fmt(size, 2)}"`,
      `fill="${fill}"`,
    ];
    if (weight && weight !== 400) attrs.push(`font-weight="${weight}"`);
    if (anchor && anchor !== 'start') attrs.push(`text-anchor="${anchor}"`);
    if (opacity !== 1) attrs.push(`opacity="${fmt(opacity, 2)}"`);
    if (cls) attrs.push(`class="${cls}"`);
    if (extra) attrs.push(extra);
    return `<text ${attrs.join(' ')}>${esc(value)}</text>`;
  }

  /** Rounded card background with the 1px-ish border from the palette. */
  cardRect({ rx = 22, fill = this.theme.bg, stroke = this.theme.border } = {}) {
    this.add(
      `<rect x="1.5" y="1.5" width="${fmt(this.width - 3)}" height="${fmt(this.height - 3)}" ` +
        `rx="${fmt(rx)}" fill="${fill}" stroke="${stroke}" stroke-width="2.5"/>`,
    );
    return this;
  }

  /**
   * `$ command` header with divider and optional "Sample data" badge.
   * Returns the y coordinate of the divider.
   */
  titleRow({ command, x = 40, y = 48, size = 20, dividerY = y + 18, sample = false, badgeTop = 25 }) {
    const theme = this.theme;
    const promptX = x;
    const cmdX = x + size * 1.2;
    this.add(this.text(promptX, y, '$', { size, fill: theme.accent, weight: 700 }));
    this.add(this.text(cmdX, y, command, { size, fill: theme.text, weight: 700 }));
    if (dividerY) {
      this.add(
        `<line x1="${fmt(x)}" y1="${fmt(dividerY)}" x2="${fmt(this.width - x)}" y2="${fmt(dividerY)}" ` +
          `stroke="${theme.border}" stroke-width="1.5"/>`,
      );
    }
    if (sample) this.sampleBadge(this.width - x, badgeTop);
    return dividerY;
  }

  sampleBadge(right, top = 25) {
    const theme = this.theme;
    const label = 'Sample data';
    const size = 11;
    const width = Math.ceil(label.length * size * 0.6 + 38);
    const height = 24;
    const x = right - width;
    this.add(
      `<g>` +
        `<rect x="${fmt(x)}" y="${fmt(top)}" width="${width}" height="${height}" rx="8" ` +
        `fill="${theme.empty}" stroke="${theme.border}" stroke-width="1.5"/>` +
        `<rect x="${fmt(x + 12)}" y="${fmt(top + 9)}" width="6" height="6" rx="1.5" fill="${theme.accent}"/>` +
        this.text(x + 25, top + 16.5, label, { size, fill: theme.muted, weight: 700 }) +
        `</g>`,
    );
  }

  render({ fontCss = '' } = {}) {
    const baseCss = [
      'text{font-family:"JetBrains Mono",ui-monospace,"Cascadia Mono",Consolas,monospace;font-variant-ligatures:none;font-kerning:none}',
      '@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}',
    ].join('\n');
    const css = [baseCss, fontCss, this.anim.css()].filter(Boolean).join('\n');
    const title = esc(this.title || this.id);
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${this.width}" height="${this.height}" ` +
      `viewBox="0 0 ${this.width} ${this.height}" role="img" aria-label="${title}">` +
      `<title>${title}</title>` +
      `<defs><style><![CDATA[\n${css}\n]]></style>${this.defs.join('')}</defs>` +
      `<g>${this.parts.join('\n')}</g>` +
      `</svg>`
    );
  }
}
