import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import {
  useDeleteTranscription,
  useTranscriptions,
  useUpdateTranscription,
} from "../api/transcriptions";
import { TranscriptionEditDialog } from "../components/TranscriptionEditDialog";
import { TranscriptionTable } from "../components/TranscriptionTable";
import { Button } from "../components/ui/Button";
import type { Transcription } from "../types/api";

const PAGE_SIZE = 10;

export function HistoryPage() {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [editingItem, setEditingItem] = useState<Transcription | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const { data, isLoading, isError, error } = useTranscriptions(
    page,
    PAGE_SIZE,
    search,
  );
  const updateMutation = useUpdateTranscription();
  const deleteMutation = useDeleteTranscription();

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  const handleSaveEdit = (id: string, title: string, fullText: string) => {
    void updateMutation
      .mutateAsync({ id, data: { title, full_text: fullText } })
      .then(() => {
        setEditingItem(null);
      });
  };

  const handleDelete = (id: string) => {
    setDeletingId(id);
    void deleteMutation.mutateAsync(id).finally(() => {
      setDeletingId(null);
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Progress over time
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Select any session to open its full delivery and language report.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search transcripts..."
            className="w-full rounded-xl border border-[#1F2937] bg-[#121828] py-2 pr-3 pl-9 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-20 animate-pulse rounded-2xl border border-[#1F2937] bg-[#121828]"
            />
          ))}
        </div>
      ) : isError ? (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-sm text-rose-200">
          Failed to load transcripts:{" "}
          {error instanceof Error ? error.message : "Unknown error"}
        </div>
      ) : (
        <>
          <TranscriptionTable
            items={data?.items ?? []}
            onSelect={(item) =>
              navigate(`/history/${item.id}`, { state: { item } })
            }
            onEdit={setEditingItem}
            onDelete={handleDelete}
            isDeletingId={deletingId}
          />

          {data && data.total > PAGE_SIZE && (
            <div className="flex items-center justify-between text-sm text-slate-400">
              <span>
                Page {page} of {totalPages} ({data.total} total)
              </span>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <TranscriptionEditDialog
        item={editingItem}
        isSaving={updateMutation.isPending}
        onClose={() => setEditingItem(null)}
        onSave={handleSaveEdit}
      />
    </div>
  );
}
