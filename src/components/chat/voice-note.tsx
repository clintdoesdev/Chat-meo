"use client";

import { Mic, Pause, Play } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatDuration } from "./use-voice-recorder";
import styles from "./voice-note.module.css";

const BARS = 34;

/** A deterministic, speech-looking waveform from the clip itself (no audio decoding needed). */
function waveform(seed: string): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 64) hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
  return Array.from({ length: BARS }, (_, index) => {
    hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
    const noise = ((hash >>> 0) % 1000) / 1000;
    const envelope = 0.55 + 0.45 * Math.sin((index / BARS) * Math.PI);
    return Math.max(0.18, Math.min(1, envelope * (0.35 + noise * 0.75)));
  });
}

/** WhatsApp-style voice message: mic avatar, play/pause, a waveform you can tap to seek, and the
 * length underneath. */
export function VoiceNote({ src }: { src: string }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const bars = useMemo(() => waveform(src), [src]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onMeta = () => {
      // Browser-recorded WebM often reports Infinity until it's been scanned once — seeking far
      // past the end makes the browser work out the real length.
      if (!Number.isFinite(audio.duration)) {
        audio.currentTime = 1e101;
        audio.addEventListener(
          "timeupdate",
          () => {
            setDuration(audio.duration);
            audio.currentTime = 0;
          },
          { once: true },
        );
      } else {
        setDuration(audio.duration);
      }
    };
    const onTime = () => setCurrent(audio.currentTime);
    const onEnd = () => {
      setPlaying(false);
      setCurrent(0);
    };
    audio.addEventListener("loadedmetadata", onMeta);
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("ended", onEnd);
    audio.addEventListener("pause", () => setPlaying(false));
    audio.addEventListener("play", () => setPlaying(true));
    return () => {
      audio.removeEventListener("loadedmetadata", onMeta);
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("ended", onEnd);
    };
  }, [src]);

  const progress = duration > 0 && Number.isFinite(duration) ? Math.min(1, current / duration) : 0;

  function toggle() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) void audio.play();
    else audio.pause();
  }

  function seek(event: React.MouseEvent<HTMLDivElement>) {
    const audio = audioRef.current;
    if (!audio || !duration || !Number.isFinite(duration)) return;
    const rect = event.currentTarget.getBoundingClientRect();
    audio.currentTime = ((event.clientX - rect.left) / rect.width) * duration;
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.note}>
        <span className={styles.avatar} aria-hidden="true">
          <Mic size={22} strokeWidth={2.4} />
        </span>
        <button type="button" className={styles.play} onClick={toggle} aria-label={playing ? "Pause" : "Play voice message"}>
          {playing ? <Pause size={26} fill="currentColor" /> : <Play size={26} fill="currentColor" />}
        </button>
        <div className={styles.track} onClick={seek} role="slider" aria-label="Seek" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
          {bars.map((height, index) => (
            <span
              key={index}
              className={`${styles.bar} ${index / BARS < progress ? styles.barPlayed : ""}`}
              style={{ height: `${Math.round(height * 100)}%` }}
            />
          ))}
          <span className={styles.knob} style={{ left: `${progress * 100}%` }} />
        </div>
      </div>
      <span className={styles.duration}>{formatDuration(playing || current > 0 ? current : duration)}</span>
      <audio ref={audioRef} src={src} preload="metadata" />
    </div>
  );
}
