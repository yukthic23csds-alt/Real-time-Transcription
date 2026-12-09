import { MessageSquareText } from "lucide-react";
import type { FinalUtterance } from "../hooks/useLiveTranscription";
import { Badge } from "./ui/Badge";

interface LiveTranscriptProps {
  finals: FinalUtterance[];
  partial: string;
  partialLanguage: string | null;
  isRecording: boolean;
}

function formatMs(ms: number): string {
  const sec = Math.floor(ms / 1000);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function languageTone(lang: string | null): "indigo" | "emerald" | "default" {
  if (lang === "hi") return "indigo";
  if (lang === "en") return "emerald";
  return "default";
}

export function LiveTranscript({
  finals,
  partial,
  partialLanguage,
  isRecording,
}: LiveTranscriptProps) {
  const hasContent = finals.length > 0 || partial.trim().length > 0;

  return (
    <div className="min-h-[300px] rounded-2xl border border-[#1F2937] bg-[#121828] p-5">
      <div className="mb-4 flex items-center justify-between border-b border-[#1F2937] pb-3">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <MessageSquareText className="h-4 w-4 text-cyan-400" />
            <span>Live Transcript</span>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Partial speech streams in grey; finalized utterances lock in below.
          </p>
        </div>
        <span className="text-xs text-slate-400">
          {finals.length} finalized {finals.length === 1 ? "segment" : "segments"}
        </span>
      </div>

      {!hasContent ? (
        <div className="flex h-48 items-center justify-center text-center text-sm text-slate-400">
          {isRecording
            ? "Listening... speak in Hindi, English, or Hinglish."
            : 'Click "Start Recording" and speak into your microphone.'}
        </div>
      ) : (
        <div className="space-y-2.5">
          {finals.map((item) => (
            <div
              key={item.utterance_id}
              className="flex items-start gap-3 rounded-xl border border-[#1F2937] bg-[#0B0F1A] p-3"
            >
              <span className="mt-0.5 shrink-0 font-mono text-xs text-slate-500">
                {formatMs(item.start_ms)}
              </span>
              <p className="flex-1 text-base leading-relaxed text-slate-100">
                {item.text}
              </p>
              {item.language && (
                <Badge tone={languageTone(item.language)}>
                  {item.language.toUpperCase()}
                </Badge>
              )}
            </div>
          ))}

          {partial.trim().length > 0 && (
            <div className="flex items-start gap-3 rounded-xl border border-dashed border-slate-700 bg-[#0B0F1A]/60 p-3">
              <span className="mt-0.5 shrink-0 font-mono text-xs text-amber-400">
                live
              </span>
              <p className="flex-1 text-base italic leading-relaxed text-slate-400">
                {partial}
              </p>
              {partialLanguage && (
                <Badge tone={languageTone(partialLanguage)}>
                  {partialLanguage.toUpperCase()}
                </Badge>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
