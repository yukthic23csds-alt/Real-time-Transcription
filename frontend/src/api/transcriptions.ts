import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { apiFetch } from "./client";
import type {
  Transcription,
  TranscriptionCreate,
  TranscriptionPage,
  TranscriptionUpdate,
} from "../types/api";

const QUERY_KEY = ["transcriptions"] as const;

export function useTranscriptions(page: number, pageSize: number, q: string) {
  return useQuery({
    queryKey: [...QUERY_KEY, { page, pageSize, q }],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        page_size: String(pageSize),
      });
      if (q.trim()) {
        params.set("q", q.trim());
      }
      return apiFetch<TranscriptionPage>(
        `/api/transcriptions?${params.toString()}`,
      );
    },
  });
}

export function useCreateTranscription() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: TranscriptionCreate) =>
      apiFetch<Transcription>("/api/transcriptions", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
  });
}

export function useUpdateTranscription() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: TranscriptionUpdate }) =>
      apiFetch<Transcription>(`/api/transcriptions/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
  });
}

export function useDeleteTranscription() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<void>(`/api/transcriptions/${id}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
  });
}
