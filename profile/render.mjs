#!/usr/bin/env node
// Draw every profile card in light and dark mode, subset and embed JetBrains
// Mono in each SVG, and write README.md. No framework, no runtime JS in SVGs.
//
//   node profile/render.mjs

import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';
import subsetFont from 'subset-font';

import { THEME_NAMES, THEMES } from './lib/theme.mjs';
import { resolveData } from './lib/data.mjs';
import { buildAllCards } from './lib/cards.mjs';
import { pixelName } from './lib/cards-core.mjs';

const PROFILE_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.dirname(PROFILE_DIR);
const CARDS_DIR = path.join(PROFILE_DIR, 'cards');
const DATA_PATH = path.join(PROFILE_DIR, 'data', 'github.json');
const CONFIG_PATH = path.join(PROFILE_DIR, 'config.json');
const README_PATH = path.join(ROOT_DIR, 'README.md');
const FONT_REGULAR = path.join(PROFILE_DIR, 'assets', 'fonts', 'JetBrainsMono-Regular.ttf');
const FONT_BOLD = path.join(PROFILE_DIR, 'assets', 'fonts', 'JetBrainsMono-Bold.ttf');

function validateConfig(config) {
  const need = (condition, message) => {
    if (!condition) throw new Error(`profile/config.json: ${message}`);
  };
  need(config && typeof config === 'object', 'must be a JSON object');
  need(typeof config.username === 'string' && config.username.trim(), '"username" is required');
  need(typeof config.name === 'string' && pixelName(config.name).length > 0, '"name" is required');
  need(typeof config.role === 'string' && config.role.trim(), '"role" is required');
  need(typeof config.location === 'string', '"location" is required');
  need(typeof config.photo === 'string' && config.photo.trim(), '"photo" is required');
  need(Array.isArray(config.about) && config.about.length >= 1, '"about" needs at least one commit');
  config.about.forEach((item, i) => {
    need(item && item.message, `about[${i}] needs a "message"`);
    need(item && item.date, `about[${i}] needs a "date"`);
  });
  need(Array.isArray(config.stack), '"stack" must be an array');
  config.stack.forEach((item, i) => need(item && item.name, `stack[${i}] needs a "name"`));
  need(Array.isArray(config.projects), '"projects" must be an array');
  config.projects.forEach((project, i) => {
    need(project && project.name, `projects[${i}] needs a "name"`);
    need(project && project.url, `projects[${i}] needs a "url"`);
    need(project && project.description, `projects[${i}] needs a "description"`);
    need(project && project.language, `projects[${i}] needs a "language"`);
    need(Array.isArray(project.tags), `projects[${i}].tags must be an array`);
  });
  need(Array.isArray(config.links), '"links" must be an array');
  config.links.forEach((link, i) => {
    need(link && link.label, `links[${i}] needs a "label"`);
    need(link && link.url, `links[${i}] needs a "url"`);
  });
  need(config.footer && config.footer.command, '"footer.command" is required');
  need(config.footer && config.footer.message, '"footer.message" is required');
}

async function readFetchedData() {
  let text;
  try {
    text = await readFile(DATA_PATH, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
  try {
    const parsed = JSON.parse(text);
    if (parsed?.source !== 'github-graphql') {
      console.warn('profile/data/github.json is not a github-graphql dump - ignoring it.');
      return null;
    }
    return parsed;
  } catch (error) {
    console.warn(`profile/data/github.json is not valid JSON (${error.message}) - using sample data.`);
    return null;
  }
}

/**
 * Read the photo with sharp, crop/resize it to 40x40, then turn it into a
 * mosaic. Pixels close to the plain background colour are omitted (they stay
 * empty grid squares). Foreground pixels are contrast-stretched and mapped to
 * 7 accent shades. The returned `d` is 0 (lightest source pixel) .. 6 (darkest).
 */
async function loadAvatarMosaic(photoPath, size = 40) {
  const { data, info } = await sharp(photoPath)
    .flatten({ background: '#f0f0f0' })
    .resize(size, size, { fit: 'cover', position: sharp.strategy.attention })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  if (info.width !== size || info.height !== size) {
    throw new Error(`Avatar resize produced ${info.width}x${info.height}, expected ${size}x${size}`);
  }
  const channels = info.channels;
  const rgbAt = (x, y) => {
    const i = (y * size + x) * channels;
    return [data[i], data[i + 1], data[i + 2]];
  };

  // Average the four 2x2 corners to estimate the plain background colour.
  const bg = [0, 0, 0];
  let bgCount = 0;
  for (const [cx, cy] of [[0, 0], [size - 2, 0], [0, size - 2], [size - 2, size - 2]]) {
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 2; dx++) {
        const rgb = rgbAt(cx + dx, cy + dy);
        bg[0] += rgb[0];
        bg[1] += rgb[1];
        bg[2] += rgb[2];
        bgCount++;
      }
    }
  }
  bg[0] /= bgCount;
  bg[1] /= bgCount;
  bg[2] /= bgCount;

  const foreground = [];
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const rgb = rgbAt(col, row);
      const dist = Math.hypot(rgb[0] - bg[0], rgb[1] - bg[1], rgb[2] - bg[2]);
      if (dist <= 24) continue; // plain background -> empty square
      const lum = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
      foreground.push({ col, row, lum });
    }
  }
  if (!foreground.length) {
    throw new Error(
      `No foreground pixels found in ${photoPath}. Use a photo with a plain background ` +
        'so it can be turned into the square mosaic.',
    );
  }

  const lums = foreground.map((cell) => cell.lum);
  const minLum = Math.min(...lums);
  const maxLum = Math.max(...lums);
  const hasRange = maxLum - minLum >= 8;
  const cells = foreground.map((cell) => {
    const darkness = hasRange ? (maxLum - cell.lum) / (maxLum - minLum) : 1;
    return {
      col: cell.col,
      row: cell.row,
      d: Math.max(0, Math.min(6, Math.round(darkness * 6))),
    };
  });
  return { cells, background: bg.map((n) => Math.round(n)), size };
}

async function subsetFonts(regularFont, boldFont, chars) {
  const text = [...chars].sort().join('');
  const [regular, bold] = await Promise.all([
    subsetFont(regularFont, text, { targetFormat: 'woff2' }),
    subsetFont(boldFont, text, { targetFormat: 'woff2' }),
  ]);
  const regular64 = Buffer.from(regular).toString('base64');
  const bold64 = Buffer.from(bold).toString('base64');
  return [
    `@font-face{font-family:"JetBrains Mono";font-style:normal;font-weight:400;font-display:block;src:url(data:font/woff2;base64,${regular64}) format("woff2")}`,
    `@font-face{font-family:"JetBrains Mono";font-style:normal;font-weight:700;font-display:block;src:url(data:font/woff2;base64,${bold64}) format("woff2")}`,
  ].join('\n');
}

function escapeAttr(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function pictureMarkup(card) {
  const alt = escapeAttr(card.builder.title);
  const lines = [
    '<picture>',
    `  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${card.key}-dark.svg">`,
    `  <source media="(prefers-color-scheme: light)" srcset="profile/cards/${card.key}-light.svg">`,
    `  <img src="profile/cards/${card.key}-light.svg" alt="${alt}" width="${card.widthAttr}">`,
    '</picture>',
  ];
  const picture = lines.join('\n');
  return card.href ? `<a href="${escapeAttr(card.href)}">\n${picture}\n</a>` : picture;
}

function rowBlock(items) {
  return ['<p align="center">', ...items, '</p>'].join('\n');
}

function chunk(list, size) {
  const chunks = [];
  for (let i = 0; i < list.length; i += size) chunks.push(list.slice(i, i + size));
  return chunks;
}

function renderReadme(config, lightCards) {
  const projects = lightCards.filter((card) => card.key.startsWith('project-'));
  const links = lightCards.filter((card) => card.key.startsWith('link-'));
  const byKey = new Map(lightCards.map((card) => [card.key, card]));

  const full = (key) => {
    const card = byKey.get(key);
    if (!card) throw new Error(`README layout is missing card "${key}"`);
    return pictureMarkup({ ...card, widthAttr: '100%' });
  };
  const half = (card) => pictureMarkup({ ...card, widthAttr: '49%' });
  const quarter = (card) => pictureMarkup({ ...card, widthAttr: '23%' });

  const blocks = [
    '<!-- Generated by profile/render.mjs. Edit profile/config.json, then run `npm run build`. -->',
    rowBlock([full('header')]),
    rowBlock([full('about')]),
    rowBlock([full('stack')]),
    rowBlock([half(byKey.get('stats')), half(byKey.get('languages'))]),
    rowBlock([full('streak')]),
  ];

  if (projects.length) {
    blocks.push(rowBlock([full('projects-heading')]));
    for (const pair of chunk(projects, 2)) {
      blocks.push(rowBlock(pair.map(half)));
    }
  }

  if (links.length) {
    for (const group of chunk(links, 4)) {
      blocks.push(rowBlock(group.map(quarter)));
    }
  }

  blocks.push(rowBlock([full('footer')]));
  // Keep the config argument in the signature so callers can extend the README
  // with config-driven sections later without changing the call site.
  void config;
  return `${blocks.join('\n\n')}\n`;
}

async function main() {
  const started = Date.now();
  const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
  validateConfig(config);

  const fetched = await readFetchedData();
  const data = resolveData(fetched, new Date().toISOString().slice(0, 10));

  const photoPath = path.resolve(PROFILE_DIR, config.photo);
  const avatar = await loadAvatarMosaic(photoPath, 40);

  const [regularFont, boldFont] = await Promise.all([
    readFile(FONT_REGULAR),
    readFile(FONT_BOLD),
  ]);

  const cardsByTheme = {};
  for (const themeName of THEME_NAMES) {
    cardsByTheme[themeName] = buildAllCards({
      config,
      data,
      avatar,
      themeName,
    });
  }

  await mkdir(CARDS_DIR, { recursive: true });
  for (const file of await readdir(CARDS_DIR)) {
    if (file.endsWith('.svg')) await rm(path.join(CARDS_DIR, file), { force: true });
  }

  const lightCards = cardsByTheme.light;
  const darkCards = cardsByTheme.dark;
  if (lightCards.length !== darkCards.length) {
    throw new Error('Light and dark card lists have different lengths');
  }

  const written = [];
  for (let i = 0; i < lightCards.length; i++) {
    const light = lightCards[i];
    const dark = darkCards[i];
    if (light.key !== dark.key) {
      throw new Error(`Card order mismatch: ${light.key} vs ${dark.key}`);
    }
    const chars = new Set([...light.builder.chars, ...dark.builder.chars]);
    const fontCss = await subsetFonts(regularFont, boldFont, chars);

    for (const [themeName, card] of [['light', light], ['dark', dark]]) {
      if (!themesHas(themeName)) throw new Error(`Unknown theme ${themeName}`);
      const svg = card.builder.render({ fontCss });
      const file = path.join(CARDS_DIR, `${card.key}-${themeName}.svg`);
      await writeFile(file, svg, 'utf8');
      written.push({ file, bytes: Buffer.byteLength(svg) });
    }
  }

  const readme = renderReadme(config, lightCards);
  await writeFile(README_PATH, readme, 'utf8');

  const sampleSections = [
    data.statsSample ? 'stats' : null,
    data.languagesSample ? 'languages' : null,
    data.calendarSample ? 'streak' : null,
  ].filter(Boolean);

  console.log(
    `Rendered ${lightCards.length} cards x 2 themes = ${written.length} SVGs into ` +
      `${path.relative(process.cwd(), CARDS_DIR)}${path.sep}`,
  );
  console.log(
    `Embedded fonts: ${written.length} subsets (${Math.round(written.reduce((sum, f) => sum + f.bytes, 0) / 1024)} KB total SVG output)`,
  );
  console.log(
    `Data source: ${sampleSections.length ? `sample data for ${sampleSections.join(', ')} (labelled on those cards)` : 'fetched GitHub GraphQL data'}`,
  );
  console.log(`Wrote ${path.relative(process.cwd(), README_PATH)} in ${((Date.now() - started) / 1000).toFixed(1)}s`);
}

function themesHas(themeName) {
  return Object.hasOwn(THEMES, themeName);
}

main().catch((error) => {
  console.error(`render.mjs failed: ${error.message}`);
  process.exitCode = 1;
});
