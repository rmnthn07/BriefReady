export type HighlightCategory = "confirmed" | "unclear";

export interface HighlightInputItem {
  requirementId: string;
  quote: string;
  category: HighlightCategory;
}

export interface HighlightSegment {
  text: string;
  requirementIds: string[];
  category: HighlightCategory | null;
}

export interface FindRangesResult {
  segments: HighlightSegment[];
  unmatchedIds: string[];
}

function unifyChar(ch: string): string {
  if (ch === "\u2018" || ch === "\u2019") return "'";
  if (ch === "\u201C" || ch === "\u201D") return '"';
  return ch.toLowerCase();
}

/**
 * Normalises text for quote matching (lowercase, collapsed whitespace, unified quotes)
 * while tracking exact [origStart, origEnd) offsets in the source string.
 */
function buildNormalisedIndex(src: string): {
  norm: string;
  origStart: number[];
  origEnd: number[];
} {
  let norm = "";
  const origStart: number[] = [];
  const origEnd: number[] = [];
  let inSpace = false;

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      if (norm.length > 0 && !inSpace) {
        norm += " ";
        origStart.push(i);
        origEnd.push(i + 1);
        inSpace = true;
      } else if (inSpace && origEnd.length > 0) {
        origEnd[origEnd.length - 1] = i + 1;
      }
      continue;
    }

    inSpace = false;
    norm += unifyChar(ch);
    origStart.push(i);
    origEnd.push(i + 1);
  }

  if (norm.endsWith(" ")) {
    norm = norm.slice(0, -1);
    origStart.pop();
    origEnd.pop();
  }

  return { norm, origStart, origEnd };
}

function normaliseQuote(quote: string): string {
  return buildNormalisedIndex(quote).norm;
}

/**
 * Matches verbatim quotes against `originalText` (normalised for case, whitespace,
 * and smart quotes), maps matches back to exact original offsets, splits overlaps
 * into non-overlapping segments, and guarantees concatenation === originalText.
 */
export function findRanges(
  originalText: string,
  items: HighlightInputItem[]
): FindRangesResult {
  if (originalText.length === 0) {
    return {
      segments: [],
      unmatchedIds: items.map((item) => item.requirementId),
    };
  }

  const { norm, origStart, origEnd } = buildNormalisedIndex(originalText);

  interface MatchedRange {
    requirementId: string;
    category: HighlightCategory;
    start: number;
    end: number;
  }

  const matched: MatchedRange[] = [];
  const unmatchedIds: string[] = [];

  for (const item of items) {
    const normQuote = normaliseQuote(item.quote);
    if (!normQuote) {
      unmatchedIds.push(item.requirementId);
      continue;
    }

    const idx = norm.indexOf(normQuote);
    if (idx === -1) {
      unmatchedIds.push(item.requirementId);
      continue;
    }

    const start = origStart[idx];
    const end = origEnd[idx + normQuote.length - 1];
    matched.push({
      requirementId: item.requirementId,
      category: item.category,
      start,
      end,
    });
  }

  if (matched.length === 0) {
    return {
      segments: [
        { text: originalText, requirementIds: [], category: null },
      ],
      unmatchedIds,
    };
  }

  const boundarySet = new Set<number>([0, originalText.length]);
  for (const m of matched) {
    boundarySet.add(m.start);
    boundarySet.add(m.end);
  }
  const boundaries = Array.from(boundarySet).sort((a, b) => a - b);

  const segments: HighlightSegment[] = [];
  for (let i = 0; i < boundaries.length - 1; i++) {
    const a = boundaries[i];
    const b = boundaries[i + 1];
    if (a >= b) continue;

    const covering = matched.filter((m) => m.start <= a && m.end >= b);
    const requirementIds = covering.map((m) => m.requirementId);
    const category: HighlightCategory | null =
      covering.length === 0
        ? null
        : covering.some((m) => m.category === "unclear")
          ? "unclear"
          : "confirmed";

    segments.push({
      text: originalText.slice(a, b),
      requirementIds,
      category,
    });
  }

  return { segments, unmatchedIds };
}
