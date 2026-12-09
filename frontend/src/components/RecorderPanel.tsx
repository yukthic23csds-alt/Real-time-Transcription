import { Mic, RotateCcw, Square } from "lucide-react";
import type { LiveStatus } from "../hooks/useLiveTranscription";
import { Button } from "./ui/Button";

interface RecorderPanelProps {
  status: LiveStatus;
  elapsedMs: number;
  title: string;
  onTitleChange: (value: string) => void;
  onStart: () => void;
  onStop: () => void;
  onReset: () => void;
  isSaving: boolean;
}

function formatElapsed(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function RecorderPanel({
  status,
  elapsedMs,
  title,
  onTitleChange,
  onStart,
  onStop,
  onReset,
  isSaving,
}: RecorderPanelProps) {
  const isRecording = status === "recording";
  const isBusy = status === "connecting" || status === "stopping" || isSaving;

  return (
    <div className="rounded-2xl border border-[#1F2937] bg-[#121828] p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex-1">
          <label
            htmlFor="transcript-title"
            className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-400"
          >
            Session Title
          </label>
          <input
            id="transcript-title"
            type="text"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder="e.g., Hinglish Sprint Standup"
            maxLength={200}
            disabled={isRecording || isBusy}
            className="w-full rounded-xl border border-[#1F2937] bg-[#0B0F1A] px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none disabled:opacity-60"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 self-end sm:self-center">
          <div className="flex items-center gap-2 rounded-xl border border-[#1F2937] bg-[#0B0F1A] px-3.5 py-2 font-mono text-sm text-white">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                isRecording
                  ? "animate-pulse bg-rose-500"
                  : status === "connecting" || status === "stopping"
                    ? "bg-amber-400"
                    : "bg-slate-600"
              }`}
            />
            <span>{formatElapsed(elapsedMs)}</span>
          </div>

          {!isRecording ? (
            <Button
              onClick={onStart}
              disabled={isBusy}
              size="lg"
              aria-label="Start Recording"
            >
              <Mic className="h-4 w-4" />
              {status === "connecting" ? "Connecting..." : "Start Recording"}
            </Button>
          ) : (
            <Button
              onClick={onStop}
              variant="danger"
              size="lg"
              aria-label="Stop and Save"
            >
              <Square className="h-4 w-4" />
              Stop & Save
            </Button>
          )}

          <Button
            onClick={onReset}
            variant="secondary"
            size="lg"
            disabled={isRecording || isBusy}
            title="Clear transcript"
            aria-label="Clear transcript"
          >
            <RotateCcw className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
