// Assemble the full README card stack for one theme.

import { THEMES } from './theme.mjs';
import {
  buildAbout,
  buildFooter,
  buildHeader,
  buildLinkCard,
  buildProjectCard,
  buildProjectsHeading,
  buildStack,
  projectLayout,
} from './cards-core.mjs';
import { buildLanguages, buildStats, buildStreak } from './cards-data.mjs';

export function buildAllCards({ config, data, avatar, themeName }) {
  const theme = THEMES[themeName];
  if (!theme) throw new Error(`Unknown theme "${themeName}"`);
  const ctx = { config, data, avatar, theme, themeName };
  const layout = projectLayout(config);
  const links = Array.isArray(config.links) ? config.links : [];

  const cards = [
    { key: 'header', builder: buildHeader(ctx) },
    { key: 'about', builder: buildAbout(ctx) },
    { key: 'stack', builder: buildStack(ctx) },
    { key: 'stats', builder: buildStats(ctx) },
    { key: 'languages', builder: buildLanguages(ctx) },
    { key: 'streak', builder: buildStreak(ctx) },
    { key: 'projects-heading', builder: buildProjectsHeading(ctx) },
  ];

  layout.projects.forEach((project, index) => {
    cards.push({
      key: `project-${index + 1}`,
      href: project.url,
      builder: buildProjectCard({ ...ctx, index }),
    });
  });

  links.forEach((link, index) => {
    cards.push({
      key: `link-${index + 1}`,
      href: link.url,
      builder: buildLinkCard({ ...ctx, index }),
    });
  });

  cards.push({ key: 'footer', builder: buildFooter(ctx) });
  return cards;
}
