// Attachments sent from either chat composer (customer chat app/widget, seller Inbox): photos,
// camera shots, documents, videos and voice notes. Stored the way every media message already is
// in this app — a data: URI in Message.content (no blob storage; see Message.content's doc).

export type AttachmentKind = "IMAGE" | "DOCUMENT" | "VIDEO" | "AUDIO";

export type OutgoingAttachment = {
  kind: AttachmentKind;
  dataUri: string;
  fileName?: string;
};

/** Raw-file cap. Base64 adds a third, and Vercel rejects request bodies over 4.5MB, so ~3MB of
 * file is the most that can safely make it through in one request. Photos get re-encoded well
 * under this first. */
export const MAX_ATTACHMENT_BYTES = 3 * 1024 * 1024;
/** Server-side check on the encoded size (base64 ≈ 4/3 of the file, plus the data: prefix). */
export const MAX_ATTACHMENT_DATA_URI_LENGTH = Math.ceil((MAX_ATTACHMENT_BYTES * 4) / 3) + 256;

const IMAGE_MAX_EDGE = 1600;
const IMAGE_QUALITY = 0.82;

export function attachmentKindFor(mime: string): AttachmentKind {
  if (mime.startsWith("image/")) return "IMAGE";
  if (mime.startsWith("video/")) return "VIDEO";
  if (mime.startsWith("audio/")) return "AUDIO";
  return "DOCUMENT";
}

function readAsDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Couldn't read that file."));
    reader.readAsDataURL(blob);
  });
}

/** Re-encodes a photo to a JPEG no larger than 1600px on its long edge — phone photos are often
 * 4–12MB, which would blow straight past the upload limit; this lands them around 200–500KB with
 * no visible loss at chat size. GIFs are left alone so they keep animating. */
async function compressImage(file: File): Promise<Blob> {
  if (file.type === "image/gif") return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, IMAGE_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) return file;
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", IMAGE_QUALITY));
  return blob && blob.size < file.size ? blob : file;
}

/** Turns a picked/captured file into an attachment ready to send, or throws a message that can be
 * shown to the person as-is. */
export async function prepareAttachment(file: File): Promise<OutgoingAttachment> {
  const kind = attachmentKindFor(file.type);
  const blob = kind === "IMAGE" ? await compressImage(file) : file;
  if (blob.size > MAX_ATTACHMENT_BYTES) {
    throw new Error(`That file is too big to send (max ${Math.round(MAX_ATTACHMENT_BYTES / 1024 / 1024)}MB).`);
  }
  return { kind, dataUri: await readAsDataUri(blob), fileName: kind === "DOCUMENT" || kind === "VIDEO" ? file.name : undefined };
}

export async function prepareVoiceNote(blob: Blob): Promise<OutgoingAttachment> {
  if (blob.size > MAX_ATTACHMENT_BYTES) throw new Error("That voice note is too long to send.");
  return { kind: "AUDIO", dataUri: await readAsDataUri(blob) };
}

/** Short text standing in for an attachment wherever only text fits — notifications, list
 * previews. */
export function attachmentLabel(kind: AttachmentKind, fileName?: string | null): string {
  if (kind === "IMAGE") return "📷 Photo";
  if (kind === "VIDEO") return "🎥 Video";
  if (kind === "AUDIO") return "🎤 Voice message";
  return `📄 ${fileName || "Document"}`;
}
