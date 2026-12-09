export interface Segment {
  id: string;
  seq: number;
  text: string;
  language: string | null;
  start_ms: number;
  end_ms: number;
}

export interface Transcription {
  id: string;
  title: string;
  full_text: string;
  languages: string[];
  duration_ms: number;
  provider: string;
  created_at: string;
  updated_at: string;
  segments: Segment[];
}

export interface TranscriptionPage {
  items: Transcription[];
  total: number;
  page: number;
  page_size: number;
}

export interface TranscriptionCreate {
  title?: string;
  provider: "faster-whisper" | "gemini-live";
  duration_ms: number;
  segments: Omit<Segment, "id">[];
}

export interface TranscriptionUpdate {
  title?: string;
  full_text?: string;
}

export type ServerEvent =
  | { type: "session.ready"; session_id: string }
  | {
      type: "transcript.partial";
      utterance_id: number;
      text: string;
      language: string | null;
    }
  | {
      type: "transcript.final";
      utterance_id: number;
      text: string;
      language: string | null;
      start_ms: number;
      end_ms: number;
    }
  | { type: "session.ended" }
  | { type: "error"; code: string; message: string };
