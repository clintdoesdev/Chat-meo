"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Long enough for any real voice note, short enough to stay under the upload size cap. */
const MAX_SECONDS = 180;

function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  // Opus in WebM everywhere that has it (Chrome, Firefox, Android); Safari records AAC in MP4.
  return ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find((type) =>
    MediaRecorder.isTypeSupported(type),
  );
}

export function isVoiceRecordingSupported(): boolean {
  return typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== "undefined";
}

/**
 * WhatsApp-style voice notes: start() asks for the microphone and records; stop() resolves with the
 * recording; cancel() throws it away. `seconds` ticks while recording, and recording stops itself
 * at MAX_SECONDS (the clip is kept, as if stop() had been pressed).
 */
export function useVoiceRecorder() {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const resolveRef = useRef<((blob: Blob | null) => void) | null>(null);
  const autoStopRef = useRef<(() => void) | null>(null);

  const cleanup = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    recorderRef.current = null;
    setRecording(false);
  }, []);

  useEffect(() => cleanup, [cleanup]);

  const start = useCallback(
    async (onAutoStop?: (blob: Blob) => void) => {
      setError(null);
      if (!isVoiceRecordingSupported()) {
        setError("Voice notes aren't supported in this browser.");
        return false;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mimeType = pickMimeType();
        const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
        chunksRef.current = [];
        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) chunksRef.current.push(event.data);
        };
        recorder.onstop = () => {
          const blob = chunksRef.current.length ? new Blob(chunksRef.current, { type: recorder.mimeType || mimeType || "audio/webm" }) : null;
          cleanup();
          resolveRef.current?.(blob);
          resolveRef.current = null;
        };
        streamRef.current = stream;
        recorderRef.current = recorder;
        recorder.start(250);
        setSeconds(0);
        setRecording(true);
        autoStopRef.current = onAutoStop
          ? () => {
              resolveRef.current = (blob) => blob && onAutoStop(blob);
              recorder.stop();
            }
          : null;
        timerRef.current = setInterval(() => {
          setSeconds((value) => {
            if (value + 1 >= MAX_SECONDS) autoStopRef.current?.();
            return value + 1;
          });
        }, 1000);
        return true;
      } catch (err) {
        cleanup();
        const name = err instanceof DOMException ? err.name : "";
        setError(
          name === "NotAllowedError" || name === "SecurityError"
            ? "Microphone access is blocked. Allow it in your browser settings to send voice notes."
            : name === "NotFoundError"
              ? "No microphone found on this device."
              : "Couldn't start recording.",
        );
        return false;
      }
    },
    [cleanup],
  );

  const stop = useCallback((): Promise<Blob | null> => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") return Promise.resolve(null);
    return new Promise((resolve) => {
      resolveRef.current = resolve;
      recorder.stop();
    });
  }, []);

  const cancel = useCallback(() => {
    const recorder = recorderRef.current;
    resolveRef.current = null;
    if (recorder && recorder.state !== "inactive") {
      recorder.onstop = () => cleanup();
      recorder.stop();
    } else {
      cleanup();
    }
  }, [cleanup]);

  return { recording, seconds, error, setError, start, stop, cancel };
}

export function formatDuration(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) ? Math.max(0, Math.round(totalSeconds)) : 0;
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}
