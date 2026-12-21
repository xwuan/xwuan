#!/usr/bin/env node
// Fetch public GitHub data for the profile cards through the GraphQL API.
//
//   GITHUB_TOKEN=... node profile/fetch.mjs
//
// Without a token this prints a message and exits 0 without touching any
// files; render.mjs then falls back to sample data (clearly labelled).

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = path.join(HERE, 'config.json');
const OUTPUT_PATH = path.join(HERE, 'data', 'github.json');
const API_URL = 'https://api.github.com/graphql';

const PROFILE_QUERY = `
  query ProfileCards($login: String!, $after: String) {
    user(login: $login) {
      login
      name
      avatarUrl
      followers {
        totalCount
      }
      contributionsCollection {
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              contributionLevel
            }
          }
        }
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        totalPullRequestReviewContributions
      }
      repositories(
        first: 50
        after: $after
        ownerAffiliations: OWNER
        privacy: PUBLIC
        isFork: false
        orderBy: { field: PUSHED_AT, direction: DESC }
      ) {
        totalCount
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          name
          stargazerCount
          languages(first: 20, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
              }
            }
          }
        }
      }
    }
  }
`;

const LEVELS = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4,
};

async function graphql(token, variables) {
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'xwuan-profile-cards',
      Accept: 'application/vnd.github+json',
    },
    body: JSON.stringify({ query: PROFILE_QUERY, variables }),
  });

  const text = await response.text();
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new Error(`GitHub GraphQL returned HTTP ${response.status} with non-JSON body`);
  }
  if (!response.ok) {
    const detail = payload?.message || payload?.errors?.map((e) => e.message).join('; ') || text.slice(0, 200);
    throw new Error(`GitHub GraphQL HTTP ${response.status}: ${detail}`);
  }
  if (Array.isArray(payload.errors) && payload.errors.length) {
    throw new Error(`GitHub GraphQL error: ${payload.errors.map((e) => e.message).join('; ')}`);
  }
  return payload.data;
}

async function main() {
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    console.log(
      'GITHUB_TOKEN is not set - skipping GitHub fetch (exit 0). ' +
        'render.mjs will use sample data, labelled "Sample data" on the cards that need it.',
    );
    return;
  }

  const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
  const login = config.username;
  if (!login) throw new Error('profile/config.json is missing "username"');

  let after = null;
  let user = null;
  const repos = [];
  let totalRepos = 0;

  for (let page = 0; page < 40; page++) {
    const data = await graphql(token, { login, after });
    const current = data?.user;
    if (!current) throw new Error(`GitHub user "${login}" was not found`);
    user = current;
    totalRepos = current.repositories.totalCount;
    repos.push(...(current.repositories.nodes || []));
    const pageInfo = current.repositories.pageInfo;
    if (!pageInfo?.hasNextPage) break;
    after = pageInfo.endCursor;
  }

  const calendar = user.contributionsCollection.contributionCalendar;
  const weeks = calendar.weeks.map((week) => ({
    days: week.contributionDays.map((day) => ({
      date: day.date,
      count: day.contributionCount,
      level: LEVELS[day.contributionLevel] ?? 0,
    })),
  }));

  const languageSizes = new Map();
  let stars = 0;
  for (const repo of repos) {
    stars += Number(repo.stargazerCount) || 0;
    for (const edge of repo.languages?.edges || []) {
      const name = edge?.node?.name;
      const size = Number(edge?.size) || 0;
      if (!name || size <= 0) continue;
      languageSizes.set(name, (languageSizes.get(name) || 0) + size);
    }
  }
  const languages = [...languageSizes.entries()]
    .map(([name, size]) => ({ name, size }))
    .sort((a, b) => b.size - a.size || a.name.localeCompare(b.name));

  const followers = user.followers.totalCount;
  const contributions = user.contributionsCollection;

  const output = {
    source: 'github-graphql',
    fetchedAt: new Date().toISOString(),
    login: user.login,
    profile: {
      name: user.name || null,
      avatarUrl: user.avatarUrl || null,
      followers,
    },
    stats: {
      // Last-year authored contribution counts reported by GitHub; shows that
      // these are rolling-window numbers rather than all-time totals.
      commits: Number(contributions.totalCommitContributions) || 0,
      pullRequests: Number(contributions.totalPullRequestContributions) || 0,
      issues: Number(contributions.totalIssueContributions) || 0,
      reviewPullRequests: Number(contributions.totalPullRequestReviewContributions) || 0,
      stars,
      repos: Number(totalRepos) || 0,
      followers,
    },
    languages,
    contributions: {
      total: Number(calendar.totalContributions) || 0,
      weeks,
    },
  };

  await mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await writeFile(OUTPUT_PATH, `${JSON.stringify(output, null, 2)}\n`, 'utf8');
  console.log(
    `Saved ${path.relative(process.cwd(), OUTPUT_PATH)}: ` +
      `${output.stats.commits} commits, ${output.stats.pullRequests} PRs, ${output.stats.issues} issues, ` +
      `${stars} stars, ${totalRepos} repos, ${followers} followers, ` +
      `${languages.length} languages, ${output.contributions.total} contributions.`,
  );
}

main().catch((error) => {
  console.error(`fetch.mjs failed: ${error.message}`);
  process.exitCode = 1;
});
