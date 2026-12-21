// Palette and small theme helpers shared by every card.

export const THEME_NAMES = ['light', 'dark'];

export const THEMES = {
  light: {
    name: 'light',
    bg: '#FBF3EC',
    border: '#EAD3CC',
    text: '#1E0B0C',
    muted: '#7A5E5A',
    empty: '#F1E2DD',
    q1: '#F7C6BF',
    q2: '#F08A80',
    q3: '#E1141A',
    q4: '#9A0B10',
    accent: '#E1141A',
    accentStrong: '#9A0B10',
    accentSoft: '#F7C6BF',
    onAccent: '#FBF3EC',
    neutralA: '#A98F8B',
    neutralB: '#D9C2BC',
    // 7 shades of the accent, lightest source pixel -> darkest source pixel.
    photoRamp: ['#FDE9E5', '#F9CDC7', '#F5A9A1', '#EF7F76', '#E9504F', '#D5191F', '#9A0B10'],
    tile: '#F1E2DD',
    tileHover: '#EAD3CC',
    shadow: '#EAD3CC',
  },
  dark: {
    name: 'dark',
    bg: '#140A0B',
    border: '#2E1A1C',
    text: '#FBF3EC',
    muted: '#A98F8B',
    empty: '#24100F',
    q1: '#5A0D12',
    q2: '#9A1218',
    q3: '#E1141A',
    q4: '#FF5A5E',
    accent: '#FF5A5E',
    accentStrong: '#E1141A',
    accentSoft: '#5A0D12',
    onAccent: '#140A0B',
    neutralA: '#A98F8B',
    neutralB: '#4A3032',
    // Same 7 accent steps, flipped so dark pixels glow and light pixels recede.
    photoRamp: ['#2E0A0C', '#4A0C10', '#6B0E13', '#8F1016', '#B81218', '#E1141A', '#FF5A5E'],
    tile: '#24100F',
    tileHover: '#2E1A1C',
    shadow: '#2E1A1C',
  },
};

export function squareColors(theme) {
  return [theme.empty, theme.q1, theme.q2, theme.q3, theme.q4];
}

export function languagePalette(theme) {
  return [theme.q4, theme.q3, theme.q2, theme.q1, theme.neutralA, theme.neutralB];
}

const LANGUAGE_COLORS = {
  light: {
    JavaScript: '#C99A0A',
    TypeScript: '#3178C6',
    Python: '#3572A5',
    HTML: '#E34C26',
    CSS: '#663399',
    Shell: '#4E9A06',
    Swift: '#F05138',
    DNS: '#E1141A',
    Mobileconfig: '#E1141A',
  },
  dark: {
    JavaScript: '#F1E05A',
    TypeScript: '#5AA0EE',
    Python: '#5CA8E0',
    HTML: '#F07A4B',
    CSS: '#B48CE0',
    Shell: '#89E051',
    Swift: '#FF7A5C',
    DNS: '#FF5A5E',
    Mobileconfig: '#FF5A5E',
  },
};

const LANGUAGE_ALIASES = {
  JS: 'JavaScript',
  TS: 'TypeScript',
  Py: 'Python',
  'Jupyter Notebook': 'Python',
  SCSS: 'CSS',
  Bash: 'Shell',
};

export function languageColor(name, themeName) {
  const key = LANGUAGE_ALIASES[name] || name;
  return LANGUAGE_COLORS[themeName][key] || (THEMES[themeName].muted);
}
