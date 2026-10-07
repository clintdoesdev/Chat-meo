"use client";

import { Camera, FileText, Mic, Paperclip, SendHorizontal, Smile, Trash2, X, Keyboard } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { EmojiPicker } from "@/components/chat/emoji-picker";
import { formatDuration, isVoiceRecordingSupported, useVoiceRecorder } from "@/components/chat/use-voice-recorder";
import { prepareAttachment, prepareVoiceNote, type OutgoingAttachment } from "@/lib/chat/attachments";
import styles from "./chat-composer.module.css";

const ATTACH_ACCEPT =
  "image/*,video/*,audio/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.rtf,.odt";

/**
 * The message bar shared by the customer chat (widget + installable app) and the seller's Inbox:
 * emoji picker, attach (photos, videos, documents, audio), camera, and voice notes, WhatsApp-style.
 * Controlled for its text (`value`/`onChange`) so the parent keeps owning drafts and sending.
 */
export function ChatComposer({
  value,
  onChange,
  onSendText,
  onSendAttachment,
  disabled = false,
  busy = false,
  placeholder = "Message",
  above,
  error: externalError,
}: {
  value: string;
  onChange: (value: string) => void;
  onSendText: () => void;
  /** Sends a picked/captured file or a recorded voice note; `caption` is the text in the box. */
  onSendAttachment: (attachment: OutgoingAttachment, caption: string) => Promise<void> | void;
  disabled?: boolean;
  busy?: boolean;
  placeholder?: string;
  /** Rendered inside the pill above the text — e.g. the Inbox's "replying to" quote. */
  above?: ReactNode;
  error?: string | null;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pending, setPending] = useState<OutgoingAttachment | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const recorder = useVoiceRecorder();
  const [canRecord, setCanRecord] = useState(false);

  useEffect(() => setCanRecord(isVoiceRecordingSupported()), []);

  // Grow the box with its content, up to the CSS max-height.
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = "auto";
    input.style.height = `${input.scrollHeight}px`;
  }, [value]);

  const hasText = value.trim().length > 0;
  const error = localError ?? recorder.error ?? externalError ?? null;

  function insertEmoji(emoji: string) {
    const input = inputRef.current;
    const start = input?.selectionStart ?? value.length;
    const end = input?.selectionEnd ?? value.length;
    const next = value.slice(0, start) + emoji + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      if (!input) return;
      const caret = start + emoji.length;
      input.setSelectionRange(caret, caret);
    });
  }

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setLocalError(null);
    setPreparing(true);
    try {
      setPending(await prepareAttachment(file));
      setPickerOpen(false);
      inputRef.current?.focus();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Couldn't attach that file.");
    } finally {
      setPreparing(false);
    }
  }

  async function send() {
    if (disabled || busy) return;
    setLocalError(null);
    if (pending) {
      const attachment = pending;
      setPending(null);
      await onSendAttachment(attachment, value.trim());
      return;
    }
    if (hasText) onSendText();
  }

  async function sendVoice(blob: Blob) {
    try {
      await onSendAttachment(await prepareVoiceNote(blob), "");
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Couldn't send that voice note.");
    }
  }

  async function handleRound() {
    if (recorder.recording) {
      const blob = await recorder.stop();
      if (blob) await sendVoice(blob);
      return;
    }
    if (hasText || pending) {
      await send();
      return;
    }
    if (canRecord) {
      setPickerOpen(false);
      await recorder.start((blob) => void sendVoice(blob));
    }
  }

  const showSend = hasText || pending !== null || recorder.recording || !canRecord;

  return (
    <div className={`${styles.composer} ${pickerOpen ? styles.composerWithPicker : ""}`}>
      {error && <div className={styles.error}>{error}</div>}
      <div className={styles.row}>
        <div className={styles.pill}>
          {above}
          {pending && (
            <div className={styles.preview}>
              {pending.kind === "IMAGE" ? (
                // eslint-disable-next-line @next/next/no-img-element -- local data: URI preview
                <img src={pending.dataUri} alt="" className={styles.previewThumb} />
              ) : (
                <span className={styles.previewFile}>
                  <FileText size={22} />
                </span>
              )}
              <span className={styles.previewText}>
                <span className={styles.previewName}>
                  {pending.kind === "IMAGE" ? "Photo" : pending.kind === "AUDIO" ? "Audio" : (pending.fileName ?? "File")}
                </span>
                <span className={styles.previewSub}>Add a caption below, then send</span>
              </span>
              <button type="button" className={styles.icon} onClick={() => setPending(null)} aria-label="Remove attachment">
                <X size={20} />
              </button>
            </div>
          )}
          <div className={styles.pillRow}>
            {recorder.recording ? (
              <div className={styles.recording}>
                <button type="button" className={styles.icon} onClick={recorder.cancel} aria-label="Discard voice note">
                  <Trash2 size={21} />
                </button>
                <span className={styles.recDot} aria-hidden="true" />
                <span>{formatDuration(recorder.seconds)}</span>
                <span className={styles.recHint}>Recording…</span>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  className={`${styles.icon} ${pickerOpen ? styles.iconActive : ""}`}
                  onClick={() => {
                    setPickerOpen((open) => !open);
                    if (pickerOpen) inputRef.current?.focus();
                  }}
                  aria-label={pickerOpen ? "Show keyboard" : "Emoji"}
                  aria-expanded={pickerOpen}
                  disabled={disabled}
                >
                  {pickerOpen ? <Keyboard size={23} /> : <Smile size={23} />}
                </button>
                <textarea
                  ref={inputRef}
                  rows={1}
                  className={styles.input}
                  value={value}
                  placeholder={pending ? "Add a caption" : placeholder}
                  aria-label="Message"
                  disabled={disabled}
                  enterKeyHint="send"
                  onChange={(event) => onChange(event.target.value)}
                  onFocus={() => setPickerOpen(false)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      void send();
                    }
                  }}
                />
                <button
                  type="button"
                  className={styles.icon}
                  onClick={() => fileRef.current?.click()}
                  aria-label="Attach a file"
                  disabled={disabled || preparing}
                >
                  <Paperclip size={21} className={preparing ? "animate-pulse" : undefined} />
                </button>
                {!hasText && !pending && (
                  <button
                    type="button"
                    className={styles.icon}
                    onClick={() => cameraRef.current?.click()}
                    aria-label="Take a photo"
                    disabled={disabled || preparing}
                  >
                    <Camera size={22} />
                  </button>
                )}
              </>
            )}
          </div>
        </div>
        <button
          type="button"
          className={styles.round}
          onClick={() => void handleRound()}
          disabled={disabled || busy || preparing || (showSend && !hasText && !pending && !recorder.recording)}
          aria-label={showSend ? "Send" : "Record a voice note"}
        >
          {showSend ? <SendHorizontal size={22} /> : <Mic size={23} />}
        </button>
      </div>
      {pickerOpen && <EmojiPicker onPick={insertEmoji} />}

      <input
        ref={fileRef}
        type="file"
        accept={ATTACH_ACCEPT}
        className={styles.hidden}
        onChange={(event) => {
          void handleFile(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className={styles.hidden}
        onChange={(event) => {
          void handleFile(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
    </div>
  );
}
