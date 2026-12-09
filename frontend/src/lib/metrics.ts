import type { Segment, Transcription } from "../types/api";

export const THRESHOLDS = {
  pace: {
    idealMin: 110,
    idealMax: 160,
    strengthMin: 120,
    strengthMax: 160,
    cautionLow: 80,
    cautionHigh: 180,
    focusLow: 100,
    scaleMax: 250,
    windowCapWpm: 240,
    penaltyPerWpm: 2,
  },
  pause: {
    targetMin: 0.05,
    targetMax: 0.25,
    cautionMax: 0.4,
    minGapMs: 300,
  },
  vocab: {
    idealMin: 0.45,
    cautionMin: 0.3,
  },
  segmentWords: {
    idealMin: 6,
    idealMax: 18,
    cautionMin: 3,
    cautionMax: 26,
  },
  languageBalance: {
    dominantMaxRatio: 0.8,
  },
} as const;

const STOPWORDS = new Set<string>([
  // English
  "the", "a", "an", "is", "are", "was", "were", "be", "been", "being",
  "to", "of", "and", "in", "on", "at", "for", "with", "it", "its",
  "this", "that", "these", "those", "i", "you", "we", "they", "he", "she",
  "my", "your", "our", "their", "his", "her", "me", "us", "them",
  "so", "but", "or", "as", "if", "not", "no", "yes", "do", "does", "did",
  "have", "has", "had", "can", "could", "will", "would", "should", "may",
  "just", "like", "uh", "um", "ah", "oh", "well", "from", "by", "about",
  // Hindi (Devanagari)
  "है", "हैं", "हूँ", "हो", "था", "थी", "थे", "को", "का", "की", "के",
  "में", "से", "पर", "और", "या", "यह", "वह", "ये", "वे", "नहीं", "ना",
  "तो", "भी", "ही", "कि", "एक", "इस", "उस", "इन", "उन", "हम", "आप",
  "मैं", "तुम", "क्या", "क्यों", "कब", "कहाँ", "जब", "तब", "जो", "कर",
  "रहा", "रही", "रहे", "गया", "गई", "गए", "लिए", "साथ", "तक", "ने",
]);

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export const wordsOf = (t: string): string[] => {
  if (!t || !t.trim()) return [];
  return t
    .trim()
    .split(/\s+/u)
    .map((token) => token.replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, ""))
    .filter((token) => token.length > 0);
};

export function computeWordCount(rec: Transcription): number {
  const maybeExisting = (rec as Transcription & { word_count?: unknown }).word_count;
  if (typeof maybeExisting === "number" && Number.isFinite(maybeExisting)) {
    return maybeExisting;
  }
  return wordsOf(rec.full_text ?? "").length;
}

export function computeWpm(segments: Segment[], durationMs: number): number | null {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return null;
  const totalWords = segments.reduce(
    (sum, seg) => sum + wordsOf(seg.text ?? "").length,
    0,
  );
  if (totalWords === 0) return null;
  const minutes = durationMs / 60000;
  return Math.round(totalWords / minutes);
}

export function getRecordWpm(rec: Transcription): number | null {
  const maybeExisting = (rec as Transcription & { wpm?: unknown }).wpm;
  if (typeof maybeExisting === "number" && Number.isFinite(maybeExisting)) {
    return maybeExisting;
  }
  if (rec.segments && rec.segments.length > 0) {
    return computeWpm(rec.segments, rec.duration_ms);
  }
  const wc = computeWordCount(rec);
  if (wc === 0 || !rec.duration_ms || rec.duration_ms <= 0) return null;
  return Math.round(wc / (rec.duration_ms / 60000));
}

export function paceSeries(segments: Segment[]): { t: number; wpm: number }[] {
  if (!segments || segments.length === 0) return [];
  const maxEndMs = Math.max(...segments.map((s) => Math.max(0, s.end_ms)), 0);
  if (maxEndMs <= 0) return [];

  const windowMs = maxEndMs < 40_000 ? 5_000 : 10_000;
  const numWindows = Math.max(1, Math.ceil(maxEndMs / windowMs));
  const series: { t: number; wpm: number }[] = [];

  for (let i = 0; i < numWindows; i++) {
    const wStart = i * windowMs;
    const wEnd = (i + 1) * windowMs;
    let windowWords = 0;

    for (const seg of segments) {
      const sStart = Math.max(0, seg.start_ms);
      const sEnd = Math.max(sStart, seg.end_ms);
      const overlap = Math.max(0, Math.min(sEnd, wEnd) - Math.max(sStart, wStart));
      if (overlap <= 0) continue;

      const segWords = wordsOf(seg.text ?? "").length;
      const segDur = sEnd - sStart;
      if (segDur > 0) {
        windowWords += segWords * (overlap / segDur);
      } else {
        windowWords += segWords;
      }
    }

    const rawWpm = Math.round(windowWords / (windowMs / 60_000));
    series.push({
      t: Math.round(wStart / 1000),
      wpm: Math.min(THRESHOLDS.pace.windowCapWpm, rawWpm),
    });
  }

  return series;
}

export function timelineSeries(
  segments: Segment[],
): { t: number; wpm: number; vocab: number; activity: number }[] {
  const pace = paceSeries(segments);
  if (pace.length === 0) return [];

  const maxEndMs = Math.max(...segments.map((s) => Math.max(0, s.end_ms)), 0);
  const windowMs = maxEndMs < 40_000 ? 5_000 : 10_000;

  const rawWindows = pace.map((p, idx) => {
    const wStart = idx * windowMs;
    const wEnd = (idx + 1) * windowMs;
    const tokens: string[] = [];
    for (const seg of segments) {
      const sStart = Math.max(0, seg.start_ms);
      const sEnd = Math.max(sStart, seg.end_ms);
      if (Math.min(sEnd, wEnd) > Math.max(sStart, wStart)) {
        tokens.push(...wordsOf(seg.text ?? ""));
      }
    }
    const vocab =
      tokens.length > 0
        ? Math.round((new Set(tokens.map((w) => w.toLowerCase())).size / tokens.length) * 100)
        : 0;
    return { t: p.t, wpm: p.wpm, vocab, wordCount: tokens.length };
  });

  const maxWords = Math.max(...rawWindows.map((w) => w.wordCount), 1);
  return rawWindows.map((w) => ({
    t: w.t,
    wpm: w.wpm,
    vocab: w.vocab,
    activity: Number((w.wordCount / maxWords).toFixed(2)),
  }));
}

function mergeSpeakingMs(segments: Segment[]): number {
  const intervals = segments
    .map((s) => [Math.max(0, s.start_ms), Math.max(0, s.end_ms)] as const)
    .filter(([start, end]) => end > start)
    .sort((a, b) => a[0] - b[0]);

  if (intervals.length === 0) return 0;

  let total = 0;
  let [curStart, curEnd] = intervals[0]!;
  for (let i = 1; i < intervals.length; i++) {
    const [nextStart, nextEnd] = intervals[i]!;
    if (nextStart <= curEnd) {
      curEnd = Math.max(curEnd, nextEnd);
    } else {
      total += curEnd - curStart;
      curStart = nextStart;
      curEnd = nextEnd;
    }
  }
  total += curEnd - curStart;
  return total;
}

export function pauseRatio(segments: Segment[], durationMs: number): number {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return 0;
  const speakingMs = mergeSpeakingMs(segments);
  return clamp(1 - speakingMs / durationMs, 0, 1);
}

export function computePauses(
  segments: Segment[],
  durationMs: number,
): { count: number; longestMs: number } {
  if (!segments || segments.length === 0) {
    return { count: 0, longestMs: 0 };
  }
  const sorted = [...segments]
    .filter((s) => s.end_ms >= s.start_ms)
    .sort((a, b) => a.start_ms - b.start_ms);

  let count = 0;
  let longestMs = 0;

  for (let i = 1; i < sorted.length; i++) {
    const gap = sorted[i]!.start_ms - sorted[i - 1]!.end_ms;
    if (gap >= THRESHOLDS.pause.minGapMs) {
      count += 1;
      if (gap > longestMs) longestMs = gap;
    }
  }

  const trailingGap = durationMs - (sorted[sorted.length - 1]?.end_ms ?? durationMs);
  if (trailingGap >= THRESHOLDS.pause.minGapMs) {
    count += 1;
    if (trailingGap > longestMs) longestMs = trailingGap;
  }

  return { count, longestMs };
}

function formatLangLabel(code: string | null): string {
  if (!code) return "Other";
  const normalized = code.trim().toLowerCase();
  if (normalized === "hi") return "Hindi";
  if (normalized === "en") return "English";
  return normalized.toUpperCase();
}

export function languageShare(
  segments: Segment[],
): { lang: string; pct: number }[] {
  if (!segments || segments.length === 0) return [];
  const counts = new Map<string, number>();
  for (const seg of segments) {
    const label = formatLangLabel(seg.language);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const total = segments.length;
  return Array.from(counts.entries())
    .map(([lang, count]) => ({
      lang,
      pct: Math.round((count / total) * 100),
    }))
    .sort((a, b) => b.pct - a.pct);
}

export function topWords(
  text: string,
  n = 8,
): { word: string; count: number }[] {
  const words = wordsOf(text);
  const counts = new Map<string, number>();

  for (const raw of words) {
    const normalized = raw.toLowerCase();
    if (normalized.length < 2 || STOPWORDS.has(normalized)) continue;
    counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word))
    .slice(0, n);
}

export function vocabVariety(text: string): number {
  const words = wordsOf(text);
  if (words.length === 0) return 0;
  const unique = new Set(words.map((w) => w.toLowerCase()));
  return clamp(unique.size / words.length, 0, 1);
}

export function radarScores(rec: Transcription): Record<string, number> {
  const segments = rec.segments ?? [];
  const wpm = getRecordWpm(rec);
  const pRatio = pauseRatio(segments, rec.duration_ms);
  const variety = vocabVariety(rec.full_text ?? "");
  const totalWords = computeWordCount(rec);
  const avgSegWords = segments.length > 0 ? totalWords / segments.length : totalWords;

  let paceScore = 50;
  if (wpm !== null) {
    if (wpm < THRESHOLDS.pace.idealMin) {
      paceScore = clamp(
        100 - (THRESHOLDS.pace.idealMin - wpm) * THRESHOLDS.pace.penaltyPerWpm,
        0,
        100,
      );
    } else if (wpm > THRESHOLDS.pace.idealMax) {
      paceScore = clamp(
        100 - (wpm - THRESHOLDS.pace.idealMax) * THRESHOLDS.pace.penaltyPerWpm,
        0,
        100,
      );
    } else {
      paceScore = 100;
    }
  }

  let fluencyScore = 100;
  if (pRatio < THRESHOLDS.pause.targetMin) {
    fluencyScore = clamp(Math.round(100 - (THRESHOLDS.pause.targetMin - pRatio) * 400), 40, 100);
  } else if (pRatio > THRESHOLDS.pause.targetMax) {
    fluencyScore = clamp(Math.round(100 - (pRatio - THRESHOLDS.pause.targetMax) * 200), 0, 100);
  }

  const vocabularyScore = clamp(Math.round(variety * 150), 0, 100);

  const shares = languageShare(segments);
  const maxPct = shares.length > 0 ? shares[0]!.pct / 100 : 1;
  const languageBalanceScore =
    shares.length <= 1
      ? 60
      : maxPct <= THRESHOLDS.languageBalance.dominantMaxRatio
        ? 100
        : clamp(
            Math.round(100 - (maxPct - THRESHOLDS.languageBalance.dominantMaxRatio) * 250),
            0,
            100,
          );

  let sentenceLengthScore = 100;
  if (avgSegWords < THRESHOLDS.segmentWords.idealMin) {
    sentenceLengthScore = clamp(
      Math.round(100 - (THRESHOLDS.segmentWords.idealMin - avgSegWords) * 14),
      0,
      100,
    );
  } else if (avgSegWords > THRESHOLDS.segmentWords.idealMax) {
    sentenceLengthScore = clamp(
      Math.round(100 - (avgSegWords - THRESHOLDS.segmentWords.idealMax) * 8),
      0,
      100,
    );
  }

  const coverageScore = clamp(Math.round((1 - pRatio) * 100), 0, 100);

  return {
    Pace: Math.round(paceScore),
    Fluency: fluencyScore,
    Vocabulary: vocabularyScore,
    "Language balance": languageBalanceScore,
    "Sentence length": sentenceLengthScore,
    Coverage: coverageScore,
  };
}

export function strengthsAndFocus(
  rec: Transcription,
): { strengths: string[]; focus: string[] } {
  const strengths: string[] = [];
  const focus: string[] = [];
  const segments = rec.segments ?? [];
  const wpm = getRecordWpm(rec);
  const pRatio = pauseRatio(segments, rec.duration_ms);
  const variety = vocabVariety(rec.full_text ?? "");
  const shares = languageShare(segments);
  const totalWords = computeWordCount(rec);
  const avgSegWords = segments.length > 0 ? totalWords / segments.length : totalWords;

  if (wpm !== null) {
    if (wpm >= THRESHOLDS.pace.strengthMin && wpm <= THRESHOLDS.pace.strengthMax) {
      strengths.push(`Steady conversational pace (${wpm} WPM, within 120–160 WPM).`);
    } else if (wpm > THRESHOLDS.pace.cautionHigh) {
      focus.push(`Speaking pace is fast (${wpm} WPM). Slow down slightly for clarity.`);
    } else if (wpm < THRESHOLDS.pace.focusLow) {
      focus.push(`Speaking pace is slow (${wpm} WPM). Try maintaining smoother momentum.`);
    }
  }

  if (pRatio >= THRESHOLDS.pause.targetMin && pRatio <= THRESHOLDS.pause.targetMax) {
    strengths.push(
      `Natural pausing (${Math.round(pRatio * 100)}% of total duration).`,
    );
  } else if (pRatio > THRESHOLDS.pause.cautionMax) {
    focus.push(
      `High pause time (${Math.round(pRatio * 100)}%). Aim for 5–25% pausing.`,
    );
  } else if (pRatio < THRESHOLDS.pause.targetMin && rec.duration_ms > 5000) {
    focus.push("Very few pauses detected. Brief breaths between phrases help listeners.");
  }

  if (variety >= THRESHOLDS.vocab.idealMin) {
    strengths.push(`Rich vocabulary variety (${Math.round(variety * 100)}% unique words).`);
  } else if (totalWords > 10 && variety < THRESHOLDS.vocab.cautionMin) {
    focus.push("High word repetition. Try varying your phrasing across segments.");
  }

  if (shares.length >= 2 && shares[0]!.pct <= THRESHOLDS.languageBalance.dominantMaxRatio * 100) {
    strengths.push("Balanced code-mixing across detected languages.");
  } else if (shares.length === 1 && shares[0]!.lang !== "Other") {
    focus.push(`Single-language delivery (${shares[0]!.lang}); no code-switching detected.`);
  }

  if (
    avgSegWords >= THRESHOLDS.segmentWords.idealMin &&
    avgSegWords <= THRESHOLDS.segmentWords.idealMax
  ) {
    strengths.push(`Clear phrase length (~${Math.round(avgSegWords)} words per segment).`);
  }

  return {
    strengths: strengths.slice(0, 4),
    focus: focus.slice(0, 4),
  };
}
