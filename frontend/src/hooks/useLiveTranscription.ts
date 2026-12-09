import { useCallback, useEffect, useRef, useState } from "react";
import { useMicStream } from "../audio/useMicStream";
import type { ServerEvent } from "../types/api";

export interface FinalUtterance {
  utterance_id: number;
  text: string;
  language: string | null;
  start_ms: number;
  end_ms: number;
}

export type LiveStatus =
  | "idle"
  | "connecting"
  | "recording"
  | "stopping"
  | "error";

export function useLiveTranscription() {
  const [status, setStatus] = useState<LiveStatus>("idle");
  const [partial, setPartial] = useState<string>("");
  const [partialLanguage, setPartialLanguage] = useState<string | null>(null);
  const [finals, setFinals] = useState<FinalUtterance[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [elapsedMs, setElapsedMs] = useState<number>(0);

  const wsRef = useRef<WebSocket | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const stopResolveRef = useRef<(() => void) | null>(null);

  const { permission, errorMessage: micError, startMic, stopMic } = useMicStream();

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const cleanup = useCallback(async () => {
    clearTimer();
    await stopMic();
    if (wsRef.current) {
      if (
        wsRef.current.readyState === WebSocket.OPEN ||
        wsRef.current.readyState === WebSocket.CONNECTING
      ) {
        wsRef.current.close();
      }
      wsRef.current = null;
    }
  }, [clearTimer, stopMic]);

  const start = useCallback(async () => {
    setError(null);
    setPartial("");
    setPartialLanguage(null);
    setFinals([]);
    setElapsedMs(0);
    setStatus("connecting");

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws/transcribe`;

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onmessage = (event: MessageEvent<string>) => {
      try {
        const msg = JSON.parse(event.data) as ServerEvent;
        if (msg.type === "session.ready") {
          ws.send(
            JSON.stringify({
              type: "start",
              sample_rate: 16000,
              language_hint: null,
            }),
          );
        } else if (msg.type === "transcript.partial") {
          setPartial(msg.text);
          setPartialLanguage(msg.language);
        } else if (msg.type === "transcript.final") {
          setPartial("");
          setPartialLanguage(null);
          setFinals((prev) => [
            ...prev,
            {
              utterance_id: msg.utterance_id,
              text: msg.text,
              language: msg.language,
              start_ms: msg.start_ms,
              end_ms: msg.end_ms,
            },
          ]);
        } else if (msg.type === "session.ended") {
          setStatus("idle");
          if (stopResolveRef.current) {
            stopResolveRef.current();
            stopResolveRef.current = null;
          }
        } else if (msg.type === "error") {
          setError(`${msg.code}: ${msg.message}`);
          setStatus("error");
        }
      } catch {
        setError("Received malformed event from server.");
      }
    };

    ws.onerror = () => {
      setError("WebSocket connection error. Check that the backend is running.");
      setStatus("error");
      void cleanup();
    };

    ws.onclose = () => {
      if (stopResolveRef.current) {
        stopResolveRef.current();
        stopResolveRef.current = null;
      }
      clearTimer();
      void stopMic();
    };

    await new Promise<void>((resolve, reject) => {
      ws.addEventListener("open", () => resolve(), { once: true });
      ws.addEventListener(
        "error",
        () => reject(new Error("WebSocket failed to connect")),
        { once: true },
      );
    }).catch(() => {
      setStatus("error");
      return;
    });

    if (ws.readyState !== WebSocket.OPEN) {
      return;
    }

    const micStarted = await startMic((pcm16) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(pcm16);
      }
    });

    if (!micStarted) {
      setStatus("error");
      await cleanup();
      return;
    }

    startTimeRef.current = Date.now();
    timerRef.current = window.setInterval(() => {
      if (startTimeRef.current !== null) {
        setElapsedMs(Date.now() - startTimeRef.current);
      }
    }, 200);
    setStatus("recording");
  }, [cleanup, clearTimer, startMic, stopMic]);

  const stop = useCallback(async () => {
    if (status !== "recording" && status !== "connecting") {
      return;
    }
    setStatus("stopping");
    clearTimer();
    await stopMic();

    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      await new Promise<void>((resolve) => {
        stopResolveRef.current = resolve;
        ws.send(JSON.stringify({ type: "stop" }));
        window.setTimeout(() => {
          if (stopResolveRef.current) {
            stopResolveRef.current();
            stopResolveRef.current = null;
          }
        }, 15000);
      });
    }
    await cleanup();
    setStatus("idle");
  }, [cleanup, clearTimer, status, stopMic]);

  const reset = useCallback(() => {
    void cleanup();
    setStatus("idle");
    setPartial("");
    setPartialLanguage(null);
    setFinals([]);
    setError(null);
    setElapsedMs(0);
  }, [cleanup]);

  useEffect(() => {
    return () => {
      void cleanup();
    };
  }, [cleanup]);

  return {
    status,
    partial,
    partialLanguage,
    finals,
    error: error ?? micError,
    permission,
    elapsedMs,
    start,
    stop,
    reset,
  };
}
