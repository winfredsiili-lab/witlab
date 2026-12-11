import type { GenerationScope } from "@witlab/contracts";
import { GENERATION_MAX_SCOPE_CHARS } from "@witlab/contracts";

export const GENERATION_CHUNK_TARGET_CHARS = GENERATION_MAX_SCOPE_CHARS - 1500;
export const MAX_CHUNKS = 4;

/** Picks up to `max` items spread evenly across the list, so a long source is sampled from start to end. */
function spread<T>(items: T[], max: number): T[] {
  if (items.length <= max) return items;
  return Array.from({ length: max }, (_, i) => items[Math.floor((i * items.length) / max)]!);
}

/** Splits a long source into scopes that each fit one generation request. `pageLengths` is for PDFs. */
export function planChunks(contentLength: number, pageLengths: number[] | null): GenerationScope[] {
  if (contentLength <= GENERATION_MAX_SCOPE_CHARS) return [{ type: "all" }];
  if (pageLengths) {
    const ranges: GenerationScope[] = [];
    let start: number | null = null;
    let size = 0;
    const flush = (end: number) => {
      if (size > 0 && start !== null) ranges.push({ type: "pages", pageStart: start + 1, pageEnd: end });
      start = null;
      size = 0;
    };
    pageLengths.forEach((len, i) => {
      if (len > GENERATION_CHUNK_TARGET_CHARS) {
        flush(i);
        return;
      }
      if (size + len > GENERATION_CHUNK_TARGET_CHARS) flush(i);
      if (size === 0) start = i;
      size += len;
    });
    flush(pageLengths.length);
    return spread(ranges, MAX_CHUNKS);
  }
  const windows: GenerationScope[] = [];
  for (let s = 0; s < contentLength; s += GENERATION_CHUNK_TARGET_CHARS) {
    windows.push({ type: "chars", charStart: s, charEnd: Math.min(s + GENERATION_CHUNK_TARGET_CHARS, contentLength) });
  }
  return spread(windows, MAX_CHUNKS);
}
