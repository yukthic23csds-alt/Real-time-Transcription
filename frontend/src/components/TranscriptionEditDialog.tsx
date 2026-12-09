import { useEffect, useState } from "react";
import type { Transcription } from "../types/api";
import { Button } from "./ui/Button";

interface TranscriptionEditDialogProps {
  item: Transcription | null;
  isSaving: boolean;
  onClose: () => void;
  onSave: (id: string, title: string, fullText: string) => void;
}

export function TranscriptionEditDialog({
  item,
  isSaving,
  onClose,
  onSave,
}: TranscriptionEditDialogProps) {
  const [title, setTitle] = useState("");
  const [fullText, setFullText] = useState("");

  useEffect(() => {
    if (item) {
      setTitle(item.title);
      setFullText(item.full_text);
    }
  }, [item]);

  if (!item) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl rounded-2xl border border-[#1F2937] bg-[#121828] p-5 shadow-xl">
        <h3 className="text-lg font-semibold text-white">
          Edit Transcription
        </h3>
        <div className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="edit-title"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-400"
            >
              Title
            </label>
            <input
              id="edit-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
              className="w-full rounded-xl border border-[#1F2937] bg-[#0B0F1A] px-3 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="edit-full-text"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-400"
            >
              Transcript Text
            </label>
            <textarea
              id="edit-full-text"
              rows={8}
              value={fullText}
              onChange={(e) => setFullText(e.target.value)}
              className="w-full rounded-xl border border-[#1F2937] bg-[#0B0F1A] px-3 py-2 text-sm leading-relaxed text-slate-100 focus:border-amber-400 focus:outline-none"
            />
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button
            onClick={() => onSave(item.id, title, fullText)}
            disabled={isSaving || !fullText.trim()}
          >
            {isSaving ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      </div>
    </div>
  );
}
