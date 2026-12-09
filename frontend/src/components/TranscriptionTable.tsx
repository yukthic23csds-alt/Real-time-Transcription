import { useState } from "react";
import { ChevronRight, Pencil, Trash2 } from "lucide-react";
import { computeWordCount, getRecordWpm } from "../lib/metrics";
import type { Transcription } from "../types/api";
import { Button } from "./ui/Button";

interface TranscriptionTableProps {
  items: Transcription[];
  onSelect?: (item: Transcription) => void;
  onEdit: (item: Transcription) => void;
  onDelete: (id: string) => void;
  isDeletingId: string | null;
}

export function TranscriptionTable({
  items,
  onSelect,
  onEdit,
  onDelete,
  isDeletingId,
}: TranscriptionTableProps) {
  const [confirmId, setConfirmId] = useState<string | null>(null);

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-[#1F2937] bg-[#121828] p-12 text-center text-sm text-slate-400">
        No transcripts yet
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {items.map((item) => {
        const wordCount = computeWordCount(item);
        const wpm = getRecordWpm(item);

        return (
          <div
            key={item.id}
            role="button"
            tabIndex={0}
            onClick={() => onSelect?.(item)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect?.(item);
              }
            }}
            className="group flex flex-col gap-3 rounded-2xl border border-[#1F2937] bg-[#121828] p-5 transition-colors hover:border-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 sm:flex-row sm:items-center sm:justify-between cursor-pointer"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate text-base font-semibold text-white">
                  {item.title || "Untitled"}
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-amber-400" />
              </div>
              <div className="mt-1 text-xs text-slate-400">
                {new Date(item.created_at).toLocaleString()}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 sm:gap-6">
              <div className="text-left sm:text-right">
                <div className="text-xs text-slate-400">Pace</div>
                <div className="text-sm font-semibold text-white">
                  {wpm !== null ? `${wpm} WPM` : "—"}
                </div>
              </div>

              <div className="text-left sm:text-right">
                <div className="text-xs text-slate-400">Words</div>
                <div className="text-sm font-semibold text-white">
                  {wordCount}
                </div>
              </div>

              <div
                className="flex items-center gap-1.5"
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
              >
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onEdit(item)}
                  aria-label={`Edit ${item.title}`}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </Button>
                {confirmId === item.id ? (
                  <div className="flex items-center gap-1">
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={isDeletingId === item.id}
                      onClick={() => {
                        onDelete(item.id);
                        setConfirmId(null);
                      }}
                    >
                      Confirm
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirmId(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setConfirmId(item.id)}
                    title="Delete"
                    aria-label={`Delete ${item.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                  </Button>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
