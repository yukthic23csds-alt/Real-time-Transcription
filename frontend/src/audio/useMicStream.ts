import { useCallback, useEffect, useRef, useState } from "react";
import { createPcmWorkletUrl } from "./pcm-worklet";

export type MicPermissionState = "prompt" | "granted" | "denied" | "error";

export function useMicStream() {
  const [permission, setPermission] = useState<MicPermissionState>("prompt");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const workletUrlRef = useRef<string | null>(null);

  const stopMic = useCallback(async () => {
    if (workletNodeRef.current) {
      workletNodeRef.current.port.onmessage = null;
      workletNodeRef.current.disconnect();
      workletNodeRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (audioContextRef.current) {
      await audioContextRef.current.close().catch(() => undefined);
      audioContextRef.current = null;
    }
    if (workletUrlRef.current) {
      URL.revokeObjectURL(workletUrlRef.current);
      workletUrlRef.current = null;
    }
  }, []);

  const startMic = useCallback(
    async (onAudioFrame: (pcm16: ArrayBuffer) => void): Promise<boolean> => {
      setErrorMessage(null);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        streamRef.current = stream;
        setPermission("granted");

        const audioContext = new AudioContext();
        audioContextRef.current = audioContext;
        if (audioContext.state === "suspended") {
          await audioContext.resume();
        }

        const workletUrl = createPcmWorkletUrl();
        workletUrlRef.current = workletUrl;
        await audioContext.audioWorklet.addModule(workletUrl);

        const source = audioContext.createMediaStreamSource(stream);
        const workletNode = new AudioWorkletNode(audioContext, "pcm16-worklet", {
          processorOptions: { targetSampleRate: 16000 },
        });
        workletNode.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
          onAudioFrame(event.data);
        };

        // Connect through a muted GainNode so browsers always pull the AudioWorklet graph
        const silentGain = audioContext.createGain();
        silentGain.gain.value = 0;

        source.connect(workletNode);
        workletNode.connect(silentGain);
        silentGain.connect(audioContext.destination);
        workletNodeRef.current = workletNode;
        return true;
      } catch (err) {
        await stopMic();
        if (err instanceof DOMException && err.name === "NotAllowedError") {
          setPermission("denied");
          setErrorMessage(
            "Microphone access was denied. Please allow microphone permissions in your browser.",
          );
        } else {
          setPermission("error");
          setErrorMessage(
            err instanceof Error ? err.message : "Failed to access microphone.",
          );
        }
        return false;
      }
    },
    [stopMic],
  );

  useEffect(() => {
    return () => {
      void stopMic();
    };
  }, [stopMic]);

  return {
    permission,
    errorMessage,
    startMic,
    stopMic,
  };
}
