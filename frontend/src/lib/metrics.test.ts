import assert from "node:assert/strict";
import test from "node:test";
import type { Segment, Transcription } from "../types/api";
import {
  computeWpm,
  languageShare,
  paceSeries,
  pauseRatio,
  radarScores,
  strengthsAndFocus,
  topWords,
  vocabVariety,
  wordsOf,
} from "./metrics.ts";

test("wordsOf splits Latin and Devanagari text cleanly", () => {
  assert.deepEqual(
    wordsOf("नमस्ते team, आज का sprint कैसा रहा?"),
    ["नमस्ते", "team", "आज", "का", "sprint", "कैसा", "रहा"],
  );
  assert.deepEqual(wordsOf("   "), []);
});

test("paceSeries uses 5s windows for clips < 40s and caps each window at 240 WPM", () => {
  const denseText = Array.from({ length: 40 }, () => "hello").join(" ");
  const segments: Segment[] = [
    {
      id: "1",
      seq: 0,
      text: denseText,
      language: "en",
      start_ms: 0,
      end_ms: 5000,
    },
    {
      id: "2",
      seq: 1,
      text: "world test",
      language: "en",
      start_ms: 6000,
      end_ms: 10000,
    },
  ];
  const series = paceSeries(segments);
  assert.equal(series.length, 2);
  assert.equal(series[0]?.t, 0);
  assert.equal(series[0]?.wpm, 240);
  assert.equal(series[1]?.t, 5);
  assert.equal(series[1]?.wpm, 24);
});

test("pauseRatio clamps between 0 and 1", () => {
  const segments: Segment[] = [
    { id: "1", seq: 0, text: "a", language: "en", start_ms: 0, end_ms: 4000 },
    { id: "2", seq: 1, text: "b", language: "hi", start_ms: 5000, end_ms: 8000 },
  ];
  assert.equal(Number(pauseRatio(segments, 10000).toFixed(2)), 0.3);
  assert.equal(pauseRatio(segments, 5000), 0);
  assert.equal(pauseRatio([], 10000), 1);
});

test("languageShare computes segment percentages", () => {
  const segments: Segment[] = [
    { id: "1", seq: 0, text: "hi", language: "hi", start_ms: 0, end_ms: 1000 },
    { id: "2", seq: 1, text: "hi", language: "hi", start_ms: 1000, end_ms: 2000 },
    { id: "3", seq: 2, text: "en", language: "en", start_ms: 2000, end_ms: 3000 },
    { id: "4", seq: 3, text: "other", language: null, start_ms: 3000, end_ms: 4000 },
  ];
  assert.deepEqual(languageShare(segments), [
    { lang: "Hindi", pct: 50 },
    { lang: "English", pct: 25 },
    { lang: "Other", pct: 25 },
  ]);
});

test("topWords filters English and Hindi stopwords", () => {
  const words = topWords("और यह sprint review है, the sprint review was great");
  assert.deepEqual(words.slice(0, 2), [
    { word: "review", count: 2 },
    { word: "sprint", count: 2 },
  ]);
});

test("radarScores and strengthsAndFocus apply pace and balance thresholds", () => {
  const rec: Transcription = {
    id: "t1",
    title: "Test",
    full_text: Array.from({ length: 140 }, (_, i) => `word${i}`).join(" "),
    languages: ["hi", "en"],
    duration_ms: 60_000,
    provider: "faster-whisper",
    created_at: "2026-12-09T10:00:00Z",
    updated_at: "2026-12-09T10:00:00Z",
    segments: [
      {
        id: "s1",
        seq: 0,
        text: Array.from({ length: 70 }, (_, i) => `word${i}`).join(" "),
        language: "hi",
        start_ms: 0,
        end_ms: 25_000,
      },
      {
        id: "s2",
        seq: 1,
        text: Array.from({ length: 70 }, (_, i) => `word${i + 70}`).join(" "),
        language: "en",
        start_ms: 30_000,
        end_ms: 55_000,
      },
    ],
  };

  assert.equal(computeWpm(rec.segments, rec.duration_ms), 140);
  assert.equal(vocabVariety(rec.full_text), 1);
  const scores = radarScores(rec);
  assert.equal(scores.Pace, 100);
  assert.equal(scores["Language balance"], 100);

  const feedback = strengthsAndFocus(rec);
  assert.ok(feedback.strengths.some((s) => s.includes("140 WPM")));
});
