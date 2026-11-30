export type LoremUnit = 'paragraphs' | 'sentences' | 'words';

export const LOREM_LIMITS: Record<LoremUnit, { min: number; max: number }> = {
  paragraphs: { min: 1, max: 50 },
  sentences: { min: 1, max: 100 },
  words: { min: 1, max: 500 },
};

const CLASSIC_FIRST_SENTENCE = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit';

const LATIN_SENTENCES: readonly string[] = [
  'Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua',
  'Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat',
  'Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur',
  'Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum',
  'Curabitur pretium tincidunt lacus, nulla gravida orci a odio',
  'Nullam varius, turpis et commodo pharetra, est eros bibendum elit, nec luctus magna felis sollicitudin mauris',
  'Integer in mauris eu nibh euismod gravida',
  'Duis ac tellus et risus vulputate vehicula',
  'Donec lobortis risus a elit, etiam tempor',
  'Ut ullamcorper, ligula eu tempor congue, eros est euismod turpis, id tincidunt sapien risus a quam',
  'Maecenas fermentum consequat mi, donec fermentum pellentesque malesuada nulla a mi',
  'Duis sapien sem, aliquet nec, commodo eget, consequat quis, neque',
  'Aliquam faucibus, elit ut dictum aliquet, felis nisl adipiscing sapien, sed malesuada diam lacus eget erat',
  'Cras mollis scelerisque nunc, donec vehicula cursus vestibulum',
  'Mauris nisi magna, faucibus at, adipiscing eu, vehicula eget, enim',
  'Praesent dapibus, neque id cursus faucibus, tortor neque egestas auguae, eu vulputate magna eros eu erat',
  'Aliquam erat volutpat, nam dui mi, tincidunt quis, accumsan porttitor, facilisis luctus, metus',
  'Phasellus ultrices nulla quis nibh, quisque a lectus',
  'Donec consectetuer ligula vulputate sem tristique cursus',
  'Nam nulla quam, gravida non, commodo a, sodales sit amet, nisi',
  'Pellentesque habitant morbi tristique senectus et netus et malesuada fames ac turpis egestas',
  'Vestibulum tortor quam, feugiat vitae, ultricies eget, tempor sit amet, ante',
  'Donec eu libero sit amet quam egestas semper, aenean ultricies mi vitae est',
  'Mauris placerat eleifend leo, quisque sit amet est et sapien ullamcorper pharetra',
];

function createPrng(seed: number): () => number {
  let state = (seed + 0x6d2b79f5) | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildSentenceOrder(seed: number): string[] {
  const pool = [...LATIN_SENTENCES];
  if (seed <= 0) return pool;

  const rand = createPrng(seed);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
}

export function parseLoremAmount(raw: string, unit: LoremUnit): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const val = Number(trimmed);
  const { min, max } = LOREM_LIMITS[unit];
  if (!Number.isInteger(val) || val < min || val > max) return null;
  return val;
}

export interface GenerateLoremOptions {
  amount: number;
  unit: LoremUnit;
  startWithClassic?: boolean;
  wrapHtml?: boolean;
  seed?: number;
}

/**
 * Generates classic or varied Lorem Ipsum text in paragraphs, sentences, or exact word counts
 * without trailing double periods or empty paragraphs.
 */
export function generateLoremIpsum({
  amount,
  unit,
  startWithClassic = true,
  wrapHtml = false,
  seed = 0,
}: GenerateLoremOptions): string {
  const { min, max } = LOREM_LIMITS[unit];
  const clamped = Math.min(max, Math.max(min, Math.round(amount)));
  const rotated = buildSentenceOrder(seed);
  const sentenceStream = startWithClassic
    ? [CLASSIC_FIRST_SENTENCE, ...rotated]
    : rotated;

  if (unit === 'words') {
    const wordPool = sentenceStream
      .join(' ')
      .replace(/[.,]/g, '')
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    const out: string[] = [];
    for (let i = 0; i < clamped; i++) {
      out.push(wordPool[i % wordPool.length]);
    }
    if (out.length > 0) {
      out[0] = out[0].charAt(0).toUpperCase() + out[0].slice(1);
    }
    const text = `${out.join(' ')}.`;
    return wrapHtml ? `<p>${text}</p>` : text;
  }

  if (unit === 'sentences') {
    const list: string[] = [];
    for (let i = 0; i < clamped; i++) {
      list.push(`${sentenceStream[i % sentenceStream.length]}.`);
    }
    const text = list.join(' ');
    return wrapHtml ? `<p>${text}</p>` : text;
  }

  // Paragraphs (4-5 distinct sentences per paragraph)
  const paragraphs: string[] = [];
  let cursor = 0;
  for (let p = 0; p < clamped; p++) {
    const sentenceCount = p === 0 ? 5 : 4 + ((p + seed) % 2);
    const chunk: string[] = [];
    for (let s = 0; s < sentenceCount; s++) {
      const idx = cursor === 0 && startWithClassic ? 0 : cursor % rotated.length + (startWithClassic ? 1 : 0);
      const sentence =
        cursor === 0 && startWithClassic
          ? CLASSIC_FIRST_SENTENCE
          : rotated[(cursor - (startWithClassic ? 1 : 0)) % rotated.length];
      void idx;
      chunk.push(`${sentence}.`);
      cursor++;
    }
    paragraphs.push(wrapHtml ? `<p>${chunk.join(' ')}</p>` : chunk.join(' '));
  }

  return paragraphs.join(wrapHtml ? '\n' : '\n\n');
}
