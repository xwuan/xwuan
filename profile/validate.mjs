#!/usr/bin/env node
// Validate every generated SVG and the README references.
//
//   node profile/validate.mjs

import { readFile, readdir, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { DOMParser } from '@xmldom/xmldom';

const PROFILE_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.dirname(PROFILE_DIR);
const CARDS_DIR = path.join(PROFILE_DIR, 'cards');
const CONFIG_PATH = path.join(PROFILE_DIR, 'config.json');
const README_PATH = path.join(ROOT_DIR, 'README.md');

const issues = [];
const fail = (message) => issues.push(message);

const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
const projects = Array.isArray(config.projects) ? config.projects : [];
const links = Array.isArray(config.links) ? config.links : [];

const expectedKeys = ['header', 'about', 'stack', 'stats', 'languages', 'streak'];
if (projects.length) {
  expectedKeys.push('projects-heading');
  projects.forEach((_, i) => expectedKeys.push(`project-${i + 1}`));
}
links.forEach((_, i) => expectedKeys.push(`link-${i + 1}`));
expectedKeys.push('footer');

const widthFor = (key) => {
  if (key === 'stats' || key === 'languages' || key.startsWith('project-')) return '49%';
  if (key.startsWith('link-')) return '23%';
  return '100%';
};

// ---------------------------------------------------------------------------
// 1. SVG files
// ---------------------------------------------------------------------------

const files = (await readdir(CARDS_DIR)).filter((file) => file.endsWith('.svg')).sort();
const expectedFiles = expectedKeys.flatMap((key) => [`${key}-dark.svg`, `${key}-light.svg`]).sort();

for (const file of expectedFiles) {
  if (!files.includes(file)) fail(`Missing generated SVG: profile/cards/${file}`);
}
for (const file of files) {
  if (!expectedFiles.includes(file)) fail(`Unexpected stale SVG: profile/cards/${file}`);
}

let animationCount = 0;
let fontCount = 0;

for (const file of files) {
  const fullPath = path.join(CARDS_DIR, file);
  const svg = await readFile(fullPath, 'utf8');
  const parseErrors = [];
  let doc;
  try {
    const parser = new DOMParser({
      onError(level, message) {
        if (level === 'error' || level === 'fatalError') parseErrors.push(`${level}: ${message}`);
      },
    });
    doc = parser.parseFromString(svg, 'application/xml');
  } catch (error) {
    parseErrors.push(`parse threw: ${error.message}`);
  }
  if (parseErrors.length) {
    fail(`${file}: invalid XML: ${parseErrors[0]}`);
    continue;
  }

  const root = doc.documentElement;
  if (!root || root.localName !== 'svg' || root.namespaceURI !== 'http://www.w3.org/2000/svg') {
    fail(`${file}: root is not an SVG element in the SVG namespace`);
  }
  const width = Number(root?.getAttribute('width'));
  const height = Number(root?.getAttribute('height'));
  const viewBox = root?.getAttribute('viewBox') || '';
  if (!(width > 0 && height > 0)) fail(`${file}: missing numeric width/height`);
  const vb = viewBox.split(/\s+/).map(Number);
  if (vb.length !== 4 || vb[0] !== 0 || vb[1] !== 0 || vb[2] !== width || vb[3] !== height) {
    fail(`${file}: viewBox "${viewBox}" does not match ${width}x${height}`);
  }
  if (file.startsWith('header-') && (width !== 1280 || height !== 420)) {
    fail(`${file}: header must be 1280x420`);
  }
  if ((file.startsWith('stats-') || file.startsWith('languages-')) && width !== 630) {
    fail(`${file}: ${file} must be 630 wide`);
  }
  if (file.startsWith('project-') && width !== 630) fail(`${file}: project cards must be 630 wide`);

  // Forbidden elements / attributes.
  for (const tag of ['script', 'foreignObject', 'iframe', 'image', 'use', 'a']) {
    if (doc.getElementsByTagName(tag).length) fail(`${file}: contains forbidden <${tag}> element`);
  }
  const allElements = [...doc.getElementsByTagName('*')];
  for (const el of allElements) {
    if (el.localName === 'text' && /NaN|undefined|Infinity/.test(el.textContent || '')) {
      fail(`${file}: visible text contains an invalid number: "${(el.textContent || '').slice(0, 40)}"`);
    }
    for (const attr of [...(el.attributes || [])]) {
      const name = String(attr.name || '').toLowerCase();
      const value = String(attr.value || '');
      if (name.startsWith('on')) fail(`${file}: event handler attribute "${attr.name}"`);
      if (['href', 'xlink:href', 'src'].includes(name) && /^(?:https?:|javascript:|data:text\/html)/i.test(value)) {
        fail(`${file}: external or unsafe "${attr.name}" on <${el.localName}>`);
      }
      if (/^javascript:/i.test(value)) fail(`${file}: javascript: URL in "${attr.name}"`);
      if (/url\(\s*['"]?https?:/i.test(value)) fail(`${file}: external CSS URL in "${attr.name}"`);
      if (/NaN|undefined|Infinity/.test(value)) {
        fail(`${file}: invalid numeric value in "${attr.name}" on <${el.localName}>: "${value.slice(0, 40)}"`);
      }
    }
  }

  const styleText = [...doc.getElementsByTagName('style')].map((node) => node.textContent || '').join('\n');
  if (!styleText) fail(`${file}: missing inline <style>`);
  if (/@import\b/i.test(styleText)) fail(`${file}: CSS @import is not allowed`);
  const cssCode = styleText.replace(/base64,[A-Za-z0-9+/=]+/g, 'base64,...');
  if (/NaN|undefined|Infinity/.test(cssCode)) fail(`${file}: invalid numeric value in inline CSS`);
  if (/\bhttps?:\/\//i.test(styleText)) fail(`${file}: external URL found in inline CSS`);
  // Every url(...) must be a local fragment or an embedded WOFF2 font.
  const urlMatches = [...styleText.matchAll(/url\(([^)]*)\)/g)];
  for (const match of urlMatches) {
    const target = match[1].replace(/["']/g, '').trim();
    if (!(target.startsWith('#') || target.startsWith('data:font/woff2;base64,'))) {
      fail(`${file}: non-embedded url(${match[1].slice(0, 40)}...) in CSS`);
    }
  }
  const faces = (styleText.match(/@font-face\{/g) || []).length;
  if (faces < 2) fail(`${file}: expected embedded regular + bold JetBrains Mono @font-face rules`);
  if (!styleText.includes('data:font/woff2;base64,')) fail(`${file}: embedded WOFF2 font missing`);
  if (!styleText.includes("@media (prefers-reduced-motion:reduce){*{animation:none!important")) {
    fail(`${file}: missing prefers-reduced-motion override`);
  }
  fontCount += (styleText.match(/@font-face\{/g) || []).length;

  // Every CSS animation must loop (infinite) inside the 10-14 second window.
  if (!/@keyframes\s/.test(styleText)) fail(`${file}: no @keyframes found`);
  const rules = [...styleText.matchAll(/animation:([a-zA-Z0-9_-]+)\s+([0-9.]+)s\s+([^;}]+)/g)];
  if (!rules.length) fail(`${file}: no animation shorthand rules found`);
  for (const [, name, durationText, rest] of rules) {
    const duration = Number(durationText);
    if (!(duration >= 10 && duration <= 14)) {
      fail(`${file}: animation ${name} has duration ${duration}s (must be 10-14s)`);
    }
    if (!/infinite/.test(rest)) fail(`${file}: animation ${name} does not loop (missing infinite)`);
    if (!styleText.includes(`@keyframes ${name}{`)) {
      fail(`${file}: animation ${name} has no matching @keyframes`);
    }
  }
  animationCount += rules.length;
}

// ---------------------------------------------------------------------------
// 2. README.md
// ---------------------------------------------------------------------------

const readme = await readFile(README_PATH, 'utf8');
const attrsOf = (tag) =>
  Object.fromEntries(
    [...tag.matchAll(/([a-zA-Z:-]+)="([^"]*)"/g)].map((match) => [match[1], match[2]]),
  );

const pictures = [...readme.matchAll(/<picture>([\s\S]*?)<\/picture>/g)];
if (pictures.length !== expectedKeys.length) {
  fail(`README.md: expected ${expectedKeys.length} <picture> blocks, found ${pictures.length}`);
}

const seenKeys = new Set();
for (const [index, match] of pictures.entries()) {
  const body = match[1];
  const sources = [...body.matchAll(/<source\b[^>]*>/g)].map((m) => attrsOf(m[0]));
  const imgs = [...body.matchAll(/<img\b[^>]*>/g)].map((m) => attrsOf(m[0]));
  if (imgs.length !== 1) {
    fail(`README.md: picture #${index + 1} must contain exactly one <img>`);
    continue;
  }
  if (sources.length !== 2) {
    fail(`README.md: picture #${index + 1} must contain light + dark <source> elements`);
    continue;
  }
  const dark = sources.find((s) => s.media === '(prefers-color-scheme: dark)');
  const light = sources.find((s) => s.media === '(prefers-color-scheme: light)');
  if (!dark || !light) {
    fail(`README.md: picture #${index + 1} must use prefers-color-scheme light and dark sources`);
    continue;
  }
  const img = imgs[0];
  if (!img.alt || !img.alt.trim()) fail(`README.md: picture #${index + 1} has empty alt text`);
  const keyMatch = String(img.src || '').match(/^profile\/cards\/([a-z0-9-]+)-light\.svg$/);
  if (!keyMatch) {
    fail(`README.md: unexpected img src "${img.src}"`);
    continue;
  }
  const key = keyMatch[1];
  if (seenKeys.has(key)) fail(`README.md: card "${key}" appears more than once`);
  seenKeys.add(key);
  if (img.src !== `profile/cards/${key}-light.svg`) fail(`README.md: ${key} fallback src mismatch`);
  if (dark.srcset !== `profile/cards/${key}-dark.svg`) fail(`README.md: ${key} dark srcset mismatch`);
  if (light.srcset !== `profile/cards/${key}-light.svg`) fail(`README.md: ${key} light srcset mismatch`);
  if (img.width !== widthFor(key)) {
    fail(`README.md: ${key} width is "${img.width}", expected "${widthFor(key)}"`);
  }
  for (const src of [img.src, dark.srcset, light.srcset]) {
    try {
      await access(path.join(ROOT_DIR, src));
    } catch {
      fail(`README.md: references missing file ${src}`);
    }
  }
}

for (const key of expectedKeys) {
  if (!seenKeys.has(key)) fail(`README.md: card "${key}" is not referenced`);
}

// Each project and link card must be wrapped in its own anchor with the config URL.
const anchors = [...readme.matchAll(/<a href="([^"]+)">\s*<picture>([\s\S]*?)<\/picture>\s*<\/a>/g)].map(
  (match) => ({ href: match[1], body: match[2] }),
);
const linked = [
  ...projects.map((project, i) => ({ key: `project-${i + 1}`, url: project.url })),
  ...links.map((link, i) => ({ key: `link-${i + 1}`, url: link.url })),
];
if (anchors.length !== linked.length) {
  fail(`README.md: expected ${linked.length} linked cards, found ${anchors.length}`);
}
for (const item of linked) {
  const anchor = anchors.find((a) => a.body.includes(`profile/cards/${item.key}-light.svg`));
  if (!anchor) {
    fail(`README.md: ${item.key} is not wrapped in its own <a> link`);
  } else if (anchor.href !== item.url.replaceAll('&', '&amp;')) {
    fail(`README.md: ${item.key} links to "${anchor.href}", expected "${item.url}"`);
  }
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

if (issues.length) {
  console.error(`Validation failed with ${issues.length} issue(s):`);
  for (const issue of issues) console.error(`  - ${issue}`);
  process.exitCode = 1;
} else {
  console.log(`OK: ${files.length} SVG files are well-formed XML and pass all card checks.`);
  console.log(
    `OK: ${expectedKeys.length} cards per theme, ${fontCount} embedded font faces, ${animationCount} CSS animations looping in 10-14s.`,
  );
  console.log(`OK: README.md references all ${expectedKeys.length} cards with picture/picture sources, alt text, widths and wrapped links.`);
}
