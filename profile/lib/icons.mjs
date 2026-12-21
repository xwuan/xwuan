import * as simpleIcons from 'simple-icons';
import { fmt } from './svg.mjs';

/** Convert a simple-icons slug ("gnubash", "html5") to its export name. */
function exportName(slug) {
  const pascal = String(slug)
    .trim()
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join('');
  return `si${pascal}`;
}

export function findSimpleIcon(slug) {
  const icon = simpleIcons[exportName(slug)];
  if (!icon || typeof icon.path !== 'string') return null;
  return icon;
}

// Simple line icons drawn on a 24x24 grid for things simple-icons has no mark
// for (website, email, the twin node, and a generic fallback tile).
const LINE_ICONS = {
  globe:
    '<circle cx="12" cy="12" r="9"/>' +
    '<ellipse cx="12" cy="12" rx="4" ry="9"/>' +
    '<path d="M3.2 12h17.6"/>',
  mail:
    '<rect x="2.8" y="5.2" width="18.4" height="13.6" rx="2.6"/>' +
    '<path d="M4.4 7.6 12 13l7.6-5.4"/>',
  terminal:
    '<rect x="2.6" y="4" width="18.8" height="16" rx="3"/>' +
    '<path d="m7 9 3.2 3L7 15M12.6 15H17"/>',
  fallback:
    '<rect x="4" y="4" width="16" height="16" rx="3.2"/>' +
    '<rect x="9.2" y="9.2" width="5.6" height="5.6" rx="1.2"/>' +
    '<path d="M12 4v5.2M12 14.8V20M4 12h5.2M14.8 12H20"/>',
};

export function hasLineIcon(slug) {
  return Object.hasOwn(LINE_ICONS, slug);
}

/**
 * Returns SVG markup for a logo on a 24x24 design grid, scaled to `size` and
 * placed at (x, y). Falls back to a simple line icon if simple-icons lacks it.
 */
export function iconMarkup({ slug, x, y, size, color, line = false }) {
  const scale = size / 24;
  const transform = `translate(${fmt(x)} ${fmt(y)}) scale(${fmt(scale, 5)})`;

  if (line || hasLineIcon(slug)) {
    const paths = LINE_ICONS[slug] || LINE_ICONS.fallback;
    return (
      `<g transform="${transform}" fill="none" stroke="${color}" stroke-width="1.85" ` +
      `stroke-linecap="round" stroke-linejoin="round">${paths}</g>`
    );
  }

  const icon = findSimpleIcon(slug);
  if (!icon) {
    return (
      `<g transform="${transform}" fill="none" stroke="${color}" stroke-width="1.85" ` +
      `stroke-linecap="round" stroke-linejoin="round">${LINE_ICONS.fallback}</g>`
    );
  }
  return `<g transform="${transform}"><path d="${icon.path}" fill="${color}"/></g>`;
}
