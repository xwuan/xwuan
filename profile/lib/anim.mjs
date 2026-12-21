// Loop-aligned CSS animation generator.
//
// Every element shares the same loop duration. A staggered element gets a
// negative animation-delay of -(loop - offset), which places it at phase 0 at
// global time = offset. Its hold-end percentage is shifted by the same offset,
// so every element finishes building at its own offset and then EVERY element
// clears together at clearAt. On the next loop, each element starts building
// again at its offset. No JavaScript is needed at runtime.

export function roundTo(value, step = 0.01) {
  return Math.round((value + Number.EPSILON) / step) * step;
}

export function num(value, digits = 2) {
  const fixed = Number(value).toFixed(digits);
  return fixed.replace(/\.?0+$/, '') || '0';
}

const FRAMES = {
  pop: {
    from: 'opacity:0;transform:scale(.08)',
    hit: 'opacity:1;transform:scale(1.14)',
    rest: 'opacity:1;transform:scale(1)',
    out: 'opacity:0;transform:scale(.08)',
  },
  drop: {
    from: 'opacity:0;transform:translateY(-46px) scale(.94)',
    hit: 'opacity:1;transform:translateY(3px) scale(1)',
    rest: 'opacity:1;transform:translateY(0) scale(1)',
    out: 'opacity:0;transform:translateY(-20px) scale(.94)',
  },
  flip: {
    from: 'opacity:0;transform:scaleX(.04)',
    hit: 'opacity:1;transform:scaleX(1.08)',
    rest: 'opacity:1;transform:scaleX(1)',
    out: 'opacity:0;transform:scaleX(.04)',
  },
  rise: {
    from: 'opacity:0;transform:translateY(12px)',
    hit: 'opacity:1;transform:translateY(-2px)',
    rest: 'opacity:1;transform:translateY(0)',
    out: 'opacity:0;transform:translateY(8px)',
  },
  fade: {
    from: 'opacity:0',
    hit: 'opacity:1',
    rest: 'opacity:1',
    out: 'opacity:0',
  },
};

export class Animator {
  constructor({ loop, clearAt, clearDur = 0.5, prefix = 'a' }) {
    if (!(loop >= 10 && loop <= 14)) {
      throw new Error(`Animator loop must be 10-14s, received ${loop}`);
    }
    if (!(clearAt > 1 && clearAt + clearDur < loop)) {
      throw new Error(`Animator clearAt/clearDur must finish inside the loop (${loop}s)`);
    }
    this.loop = loop;
    this.clearAt = clearAt;
    this.clearDur = clearDur;
    this.prefix = prefix;
    this.cache = new Map();
    this.rules = [];
    this.count = 0;
  }

  pct(seconds) {
    return roundTo((seconds / this.loop) * 100, 0.001);
  }

  /**
   * @param {object} options
   * @param {number} options.at      global time when the element starts building
   * @param {number} options.build   how long the build takes
   * @param {string} options.kind    pop | drop | flip | rise | fade | sweep | draw
   * @param {string} options.ease    CSS timing function
   * @returns {string} class name to put on the element
   */
  add({ at = 0, build = 0.42, kind = 'pop', ease = 'ease-out' } = {}) {
    const start = Math.max(0, roundTo(at, 0.01));
    const dur = Math.max(0.1, roundTo(build, 0.01));
    const key = `${start}|${dur}|${kind}|${ease}`;
    if (this.cache.has(key)) return this.cache.get(key);

    if (start + dur >= this.clearAt - 0.02) {
      throw new Error(
        `Animation "${kind}" at ${start}s + ${dur}s collides with clearAt ${this.clearAt}s`,
      );
    }

    const cls = `${this.prefix}${this.count++}`;
    const kf = `k_${cls}`;
    // The negative delay makes phase 0% land on global time = start, so the
    // build keyframes are plain offsets from zero; only the hold-end/clear
    // keyframes need shifting relative to the global clearAt time.
    const p1 = this.pct(dur * 0.65);
    const p2 = this.pct(dur);
    const p3 = this.pct(this.clearAt - start);
    const p4 = this.pct(this.clearAt + this.clearDur - start);

    let frames;

    if (kind === 'sweep') {
      // A soft one-shot pulse that does not depend on the hold/clear phases.
      const peak = this.pct(dur * 0.5);
      frames =
        `0%{opacity:0}` +
        `${peak}%{opacity:.6}` +
        `${p2}%{opacity:0}` +
        `100%{opacity:0}`;
    } else if (kind === 'draw') {
      const appear = this.pct(Math.min(0.12, dur * 0.2));
      frames =
        `0%{opacity:0;stroke-dashoffset:1}` +
        `${appear}%{opacity:1;stroke-dashoffset:.98}` +
        `${p2}%{opacity:1;stroke-dashoffset:0}` +
        `${p3}%{opacity:1;stroke-dashoffset:0}` +
        `${p4}%{opacity:0;stroke-dashoffset:0}` +
        `100%{opacity:0;stroke-dashoffset:1}`;
    } else {
      const f = FRAMES[kind];
      if (!f) throw new Error(`Unknown animation kind: ${kind}`);
      frames =
        `0%{${f.from}}` +
        `${p1}%{${f.hit}}` +
        `${p2}%{${f.rest}}` +
        `${p3}%{${f.rest}}` +
        `${p4}%{${f.out}}` +
        `100%{${f.out}}`;
    }

    const delay = -(this.loop - start);
    this.rules.push(
      `@keyframes ${kf}{${frames}}` +
        `.${cls}{animation:${kf} ${this.loop}s ${ease} ${num(delay, 2)}s infinite both;` +
        `transform-box:fill-box;transform-origin:center}`,
    );
    this.cache.set(key, cls);
    return cls;
  }

  /** Animates a group with no stagger starting at phase 0. */
  css() {
    return this.rules.join('\n');
  }
}
