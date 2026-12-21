#!/usr/bin/env node
// Tiny zero-dependency local preview server for the generated cards.
//
//   node profile/preview-server.mjs   ->  http://localhost:4173/
//
// It shows the README cards in light and dark mode at GitHub's README content
// width (896px), either side by side or one theme at a time.

import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const PROFILE_DIR = path.dirname(fileURLToPath(import.meta.url));
const CARDS_DIR = path.join(PROFILE_DIR, 'cards');
const CONFIG_PATH = path.join(PROFILE_DIR, 'config.json');
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';
const README_WIDTH = 896;

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function decodeXml(value) {
  return String(value)
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&amp;', '&');
}

async function readTitle(key) {
  try {
    const svg = await readFile(path.join(CARDS_DIR, `${key}-light.svg`), 'utf8');
    const match = svg.match(/<title>([\s\S]*?)<\/title>/);
    return match ? decodeXml(match[1]) : key;
  } catch {
    return key;
  }
}

async function buildPage() {
  const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
  const projects = Array.isArray(config.projects) ? config.projects : [];
  const links = Array.isArray(config.links) ? config.links : [];

  const keys = ['header', 'about', 'stack', 'stats', 'languages', 'streak'];
  if (projects.length) {
    keys.push('projects-heading');
    projects.forEach((_, i) => keys.push(`project-${i + 1}`));
  }
  links.forEach((_, i) => keys.push(`link-${i + 1}`));
  keys.push('footer');

  const altByKey = new Map();
  await Promise.all(keys.map(async (key) => altByKey.set(key, await readTitle(key))));

  const hrefByKey = new Map();
  projects.forEach((project, i) => hrefByKey.set(`project-${i + 1}`, project.url));
  links.forEach((link, i) => hrefByKey.set(`link-${i + 1}`, link.url));

  const widthFor = (key) => {
    if (key === 'stats' || key === 'languages' || key.startsWith('project-')) return '49%';
    if (key.startsWith('link-')) return '23%';
    return '100%';
  };

  const img = (key, theme) => {
    const alt = escapeHtml(altByKey.get(key) || key);
    // GitHub turns percentage width attributes into a width of the README
    // column; mirror that with an explicit style so the preview is accurate.
    const width = widthFor(key);
    const tag = `<img src="/cards/${key}-${theme}.svg" alt="${alt}" width="${width}" style="width:${width};height:auto">`;
    const href = hrefByKey.get(key);
    return href
      ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${tag}</a>`
      : tag;
  };

  const rows = (theme) => {
    const out = [];
    out.push(img('header', theme));
    out.push(img('about', theme));
    out.push(img('stack', theme));
    out.push(`${img('stats', theme)}${img('languages', theme)}`);
    out.push(img('streak', theme));
    if (projects.length) {
      out.push(img('projects-heading', theme));
      for (let i = 0; i < projects.length; i += 2) {
        out.push(
          [projects[i], projects[i + 1]]
            .filter(Boolean)
            .map((_, offset) => img(`project-${i + offset + 1}`, theme))
            .join(''),
        );
      }
    }
    for (let i = 0; i < links.length; i += 4) {
      out.push(
        links
          .slice(i, i + 4)
          .map((_, offset) => img(`link-${i + offset + 1}`, theme))
          .join(''),
      );
    }
    out.push(img('footer', theme));
    return out.map((row) => `<div class="row">${row}</div>`).join('\n');
  };

  const sampleKeys = ['stats', 'languages', 'streak'].filter((key) =>
    (altByKey.get(key) || '').includes('Sample data.'),
  );
  const dataNote = sampleKeys.length
    ? `<span class="warn">Sample data</span> shown on ${sampleKeys.join(', ')}. Run <code>GITHUB_TOKEN=... npm run fetch &amp;&amp; npm run render</code> for live GitHub numbers.`
    : '<span class="ok">Live data</span> fetched from the GitHub GraphQL API.';
  const totalCards = keys.length;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(config.username)} · GitHub README preview</title>
<style>
  :root {
    color-scheme: dark;
    --bar: #0d1117;
    --bar-border: #30363d;
    --bar-text: #e6edf3;
    --bar-muted: #8b949e;
    --accent: #ff5a5e;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body {
    background: #010409;
    color: var(--bar-text);
    font: 14px/1.45 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
    min-height: 100vh;
  }
  .topbar {
    position: sticky;
    top: 0;
    z-index: 10;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 18px;
    padding: 12px 18px;
    background: rgba(13, 17, 23, .96);
    border-bottom: 1px solid var(--bar-border);
    backdrop-filter: blur(8px);
  }
  .brand { display: flex; align-items: center; gap: 10px; font-weight: 700; letter-spacing: .01em; }
  .brand .squares { display: inline-flex; gap: 3px; }
  .brand .squares i { width: 8px; height: 8px; border-radius: 2px; display: block; }
  .brand small { color: var(--bar-muted); font-weight: 500; }
  .controls { display: inline-flex; border: 1px solid var(--bar-border); border-radius: 8px; overflow: hidden; }
  .controls label {
    padding: 5px 12px;
    cursor: pointer;
    color: var(--bar-muted);
    font-size: 12.5px;
    font-weight: 600;
    border-right: 1px solid var(--bar-border);
    user-select: none;
  }
  .controls label:last-of-type { border-right: 0; }
  .controls label:hover { color: var(--bar-text); }
  .view { position: absolute; opacity: 0; pointer-events: none; }
  #view-both:checked ~ .topbar label[for="view-both"],
  #view-light:checked ~ .topbar label[for="view-light"],
  #view-dark:checked ~ .topbar label[for="view-dark"] {
    background: #1f6feb;
    color: #fff;
  }
  .meta { display: flex; flex-wrap: wrap; gap: 6px 14px; color: var(--bar-muted); font-size: 12px; }
  .meta strong { color: var(--bar-text); font-weight: 600; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-left: auto; }
  .chip {
    border: 1px solid var(--bar-border);
    border-radius: 999px;
    padding: 3px 9px;
    color: var(--bar-muted);
    font-size: 11.5px;
    white-space: nowrap;
  }
  .chip b { color: var(--bar-text); }
  .notice {
    padding: 7px 18px;
    border-bottom: 1px solid var(--bar-border);
    background: #0b0f14;
    color: var(--bar-muted);
    font-size: 12px;
  }
  .notice code {
    color: #e6edf3;
    background: #161b22;
    border: 1px solid #30363d;
    border-radius: 4px;
    padding: 1px 5px;
    font: 11px ui-monospace, SFMono-Regular, Consolas, monospace;
  }
  .notice .warn { color: #ffb86b; font-weight: 700; }
  .notice .ok { color: #56d364; font-weight: 700; }
  .stage {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: flex-start;
    gap: 24px;
    margin: 0 auto;
    padding: 12px;
  }
  #view-light:checked ~ .stage .panel.dark { display: none; }
  #view-dark:checked ~ .stage .panel.light { display: none; }
  .panel {
    width: ${README_WIDTH + 32}px;
    padding: 16px;
    border-radius: 12px;
    border: 1px solid;
  }
  .panel.light { background: #ffffff; border-color: #d0d7de; color: #1f2328; }
  .panel.dark { background: #0d1117; border-color: #30363d; color: #e6edf3; }
  .panel-head {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0 0 12px;
    padding: 0 2px 10px;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: .04em;
    text-transform: uppercase;
  }
  .panel.light .panel-head { color: #57606a; border-bottom: 1px solid #d8dee4; }
  .panel.dark .panel-head { color: #8b949e; border-bottom: 1px solid #21262d; }
  .panel-head .dot { width: 9px; height: 9px; border-radius: 3px; background: var(--accent); display: inline-block; }
  .panel-head span:last-child { margin-left: auto; font-weight: 500; text-transform: none; letter-spacing: 0; opacity: .8; }
  .readme { width: ${README_WIDTH}px; }
  .row { margin: 0 0 16px; text-align: center; font-size: 0; line-height: 0; white-space: nowrap; }
  .row:last-child { margin-bottom: 0; }
  .row img { display: inline-block; vertical-align: top; margin: 0 2px; height: auto; }
  .row a { text-decoration: none; }
</style>
</head>
<body>
<input class="view" type="radio" name="view" id="view-both" checked>
<input class="view" type="radio" name="view" id="view-light">
<input class="view" type="radio" name="view" id="view-dark">
<header class="topbar">
  <div class="brand">
    <span class="squares" aria-hidden="true"><i style="background:#7a0d12"></i><i style="background:#e1141a"></i><i style="background:#ff5a5e"></i></span>
    ${escapeHtml(config.username)} <small>/ README preview</small>
  </div>
  <div class="controls" role="group" aria-label="Preview theme">
    <label for="view-both">Both</label>
    <label for="view-light">Light</label>
    <label for="view-dark">Dark</label>
  </div>
  <div class="meta">
    <span><strong>${README_WIDTH}px</strong> GitHub README width</span>
    <span><strong>${totalCards}</strong> cards per theme · <strong>${totalCards * 2}</strong> SVGs</span>
    <span>CSS-only animation</span>
  </div>
  <div class="chips">
    <span class="chip"><b>100%</b> full</span>
    <span class="chip"><b>49%</b> pairs</span>
    <span class="chip"><b>23%</b> links</span>
  </div>
</header>
<div class="notice">${dataNote}</div>
<div class="stage">
  <section class="panel light" aria-label="Light mode preview">
    <div class="panel-head"><span class="dot"></span>Light mode<span>prefers-color-scheme: light</span></div>
    <div class="readme">
${rows('light')}
    </div>
  </section>
  <section class="panel dark" aria-label="Dark mode preview">
    <div class="panel-head"><span class="dot"></span>Dark mode<span>prefers-color-scheme: dark</span></div>
    <div class="readme">
${rows('dark')}
    </div>
  </section>
</div>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8', Allow: 'GET, HEAD' });
      res.end('Method Not Allowed');
      return;
    }
    if (url.pathname === '/' || url.pathname === '/preview' || url.pathname === '/index.html') {
      const html = await buildPage();
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(req.method === 'HEAD' ? undefined : html);
      return;
    }
    if (url.pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('ok');
      return;
    }
    const cardMatch = url.pathname.match(/^\/cards\/([a-z0-9-]+)\.svg$/);
    if (cardMatch) {
      const file = path.join(CARDS_DIR, `${cardMatch[1]}.svg`);
      try {
        const svg = await readFile(file);
        res.writeHead(200, {
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(req.method === 'HEAD' ? undefined : svg);
      } catch {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Card not found. Run "npm run render" first.');
      }
      return;
    }
    if (url.pathname === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  } catch (error) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(`Preview error: ${error.message}\n\nRun "npm run build" first, then reload.`);
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Profile cards preview: http://localhost:${PORT}/`);
  console.log(`Serving cards from ${path.relative(process.cwd(), CARDS_DIR)} (${README_WIDTH}px README width, light + dark)`);
});
