import { z } from "zod";
import { MAX_ATTACHMENT_DATA_URI_LENGTH } from "@/lib/chat/attachments";

const DATA_URI = /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+)(;[a-z0-9=._+-]+)*;base64,[a-z0-9+/]+=*$/i;

/** Server-side check for an attachment from either composer: a real base64 data: URI, within the
 * upload cap, whose MIME type matches the kind it claims to be. */
export const AttachmentSchema = z
  .object({
    kind: z.enum(["IMAGE", "DOCUMENT", "VIDEO", "AUDIO"]),
    dataUri: z.string().max(MAX_ATTACHMENT_DATA_URI_LENGTH).regex(DATA_URI),
    fileName: z.string().max(200).optional(),
  })
  .refine((value) => {
    const mime = DATA_URI.exec(value.dataUri)?.[1]?.toLowerCase() ?? "";
    if (value.kind === "IMAGE") return mime.startsWith("image/") && mime !== "image/svg+xml";
    if (value.kind === "VIDEO") return mime.startsWith("video/");
    if (value.kind === "AUDIO") return mime.startsWith("audio/") || mime === "video/webm";
    // Never let a "document" be something a browser would render as a page if opened.
    return !/^(text\/html|image\/svg\+xml|application\/xhtml)/.test(mime);
  }, "Attachment type doesn't match its contents.");

export type ValidAttachment = z.infer<typeof AttachmentSchema>;
