import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, Gauge, Globe2, Type } from "lucide-react";
import { useCreateTranscription } from "../api/transcriptions";
import { LiveTranscript } from "../components/LiveTranscript";
import { RecorderPanel } from "../components/RecorderPanel";
import { PaceGauge } from "../components/report/PaceGauge";
import { Badge } from "../components/ui/Badge";
import { useLiveTranscription } from "../hooks/useLiveTranscription";
import { wordsOf } from "../lib/metrics";

export function RecordPage() {
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const pendingSaveRef = useRef(false);

  const {
    status,
    partial,
    partialLanguage,
    finals,
    error,
    elapsedMs,
    start,
    stop,
    reset,
  } = useLiveTranscription();

  const createMutation = useCreateTranscription();

  const handleStopAndSave = async () => {
    setSaveNotice(null);
    pendingSaveRef.current = true;
    await stop();
  };

  useEffect(() => {
    if (!pendingSaveRef.current || status !== "idle") {
      return;
    }
    pendingSaveRef.current = false;

    if (finals.length === 0) {
      setSaveNotice("No speech was detected, so nothing was saved.");
      return;
    }

    const durationMs = Math.max(
      elapsedMs,
      finals[finals.length - 1]?.end_ms ?? 0,
    );

    void createMutation
      .mutateAsync({
        title: title.trim() || "Untitled",
        provider: "faster-whisper",
        duration_ms: durationMs,
        segments: finals.map((f, idx) => ({
          seq: idx,
          text: f.text,
          language: f.language,
          start_ms: f.start_ms,
          end_ms: f.end_ms,
        })),
      })
      .then(() => {
        navigate("/history");
      })
      .catch((err: unknown) => {
        setSaveNotice(
          err instanceof Error ? err.message : "Failed to save transcript.",
        );
      });
  }, [createMutation, elapsedMs, finals, navigate, status, title]);

  const liveMetrics = useMemo(() => {
    const totalWords =
      finals.reduce((sum, f) => sum + wordsOf(f.text).length, 0) +
      wordsOf(partial).length;

    const latestEndMs = finals[finals.length - 1]?.end_ms ?? elapsedMs;
    const windowStartMs = Math.max(0, latestEndMs - 45_000);
    const windowFinals = finals.filter((f) => f.end_ms >= windowStartMs);
    const windowWords = windowFinals.reduce(
      (sum, f) => sum + wordsOf(f.text).length,
      0,
    );
    const windowDurationMs = Math.max(1, latestEndMs - windowStartMs);
    const rollingWpm =
      windowFinals.length > 0 && windowDurationMs >= 2000
        ? Math.min(250, Math.round(windowWords / (windowDurationMs / 60_000)))
        : null;

    const currentLang =
      partialLanguage ?? finals[finals.length - 1]?.language ?? null;

    return { totalWords, rollingWpm, currentLang };
  }, [elapsedMs, finals, partial, partialLanguage]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">
          Real-Time Hinglish Transcription
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Speak naturally in Hindi, English, or code-mixed Hinglish. Partial
          results appear live and finalize automatically on pauses.
        </p>
      </div>

      {(error || saveNotice) && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{error ?? saveNotice}</span>
        </div>
      )}

      <RecorderPanel
        status={status}
        elapsedMs={elapsedMs}
        title={title}
        onTitleChange={setTitle}
        onStart={() => {
          setSaveNotice(null);
          void start();
        }}
        onStop={() => void handleStopAndSave()}
        onReset={() => {
          setSaveNotice(null);
          reset();
        }}
        isSaving={createMutation.isPending}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#1F2937] bg-[#121828] p-5">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-400">
            <Gauge className="h-4 w-4 text-amber-400" />
            <span>Rolling Pace (45s)</span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Words per minute from recent finalized utterances
          </p>
          <div className="mt-3 flex justify-center">
            <PaceGauge wpm={liveMetrics.rollingWpm} compact />
          </div>
        </div>

        <div className="rounded-2xl border border-[#1F2937] bg-[#121828] p-5">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-400">
            <Type className="h-4 w-4 text-cyan-400" />
            <span>Word Count</span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Live total across finalized and partial text
          </p>
          <div className="mt-6 text-4xl font-bold text-white">
            {liveMetrics.totalWords}
          </div>
          <div className="mt-1 text-xs text-slate-400">words captured</div>
        </div>

        <div className="rounded-2xl border border-[#1F2937] bg-[#121828] p-5">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-400">
            <Globe2 className="h-4 w-4 text-purple-400" />
            <span>Current Language</span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Auto-detected language of the active utterance
          </p>
          <div className="mt-6 flex items-center gap-2">
            {liveMetrics.currentLang ? (
              <Badge
                tone={
                  liveMetrics.currentLang === "hi"
                    ? "indigo"
                    : liveMetrics.currentLang === "en"
                      ? "emerald"
                      : "default"
                }
              >
                {liveMetrics.currentLang.toUpperCase()}
              </Badge>
            ) : (
              <span className="text-2xl font-bold text-slate-500">—</span>
            )}
          </div>
        </div>
      </div>

      <LiveTranscript
        finals={finals}
        partial={partial}
        partialLanguage={partialLanguage}
        isRecording={status === "recording"}
      />
    </div>
  );
}
