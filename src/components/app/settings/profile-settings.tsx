"use client";

import { Camera, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { SavedNote, SettingsSection } from "@/components/app/settings/settings-section";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Field, FieldError, Input } from "@/components/ui/field";
import { updateProfileImage } from "@/lib/actions/account";
import { updateProfileName } from "@/lib/actions/profile";
import { useHydrated } from "@/lib/use-hydrated";

const PHOTO_SIZE = 256;

/** Centre-crops any picked image to a 256px square JPEG, so a multi-megabyte phone photo ends up
 * as a few kilobytes — small enough to store with the account and send on every page. */
async function toSquareDataUri(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = PHOTO_SIZE;
  canvas.height = PHOTO_SIZE;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Couldn't process that image.");
  context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.86);
}

export function ProfileSettings({
  name,
  email,
  image,
  memberSince,
  signInMethod,
}: {
  name: string;
  email: string;
  image: string | null;
  /** ISO date the account was created. */
  memberSince: string;
  signInMethod: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState(name);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [photo, setPhoto] = useState(image);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // Dates are written out in the viewer's own locale, so only once we're in their browser.
  const hydrated = useHydrated();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    setSaved(false);
    const result = await updateProfileName({ name: value });
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setSaved(true);
    router.refresh();
  }

  async function savePhoto(next: string | null) {
    setPhotoBusy(true);
    setPhotoError(null);
    const result = await updateProfileImage(next);
    setPhotoBusy(false);
    if (result.error) {
      setPhotoError(result.error);
      return;
    }
    setPhoto(next);
    router.refresh();
  }

  async function handleFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setPhotoError("Please choose an image file.");
      return;
    }
    try {
      await savePhoto(await toSquareDataUri(file));
    } catch {
      setPhotoError("Couldn't read that image — try another one.");
    }
  }

  const dirty = value.trim() !== name.trim();
  const displayName = value.trim() || email;

  return (
    <>
      <SettingsSection title="Photo" description="Shown in the sidebar and account menu. Only you see it.">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar name={displayName} src={photo} seed={email} size={64} />
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(event) => {
                void handleFile(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
            <Button icon={<Camera size={15} />} loading={photoBusy} onClick={() => fileRef.current?.click()}>
              {photo ? "Change photo" : "Upload photo"}
            </Button>
            {photo && (
              <Button variant="danger-ghost" icon={<Trash2 size={15} />} disabled={photoBusy} onClick={() => void savePhoto(null)}>
                Remove
              </Button>
            )}
          </div>
        </div>
        <FieldError>{photoError}</FieldError>
      </SettingsSection>

      <form onSubmit={handleSubmit}>
        <SettingsSection
          title="Your details"
          description="Your name appears in the dashboard greeting and in emails we send you."
          footer={
            <>
              <SavedNote show={saved && !dirty} />
              <Button type="submit" variant="primary" loading={pending} disabled={!dirty || !value.trim()}>
                Save changes
              </Button>
            </>
          }
        >
          <div className="grid gap-4 min-[640px]:grid-cols-2">
            <Field label="Name" htmlFor="profile-name" error={error}>
              <Input
                id="profile-name"
                value={value}
                maxLength={80}
                required
                autoComplete="name"
                onChange={(event) => {
                  setValue(event.target.value);
                  setSaved(false);
                }}
              />
            </Field>
            <Field label="Email" htmlFor="profile-email" hint="Your sign-in address can't be changed here.">
              <Input id="profile-email" value={email} disabled readOnly />
            </Field>
          </div>
        </SettingsSection>
      </form>

      <SettingsSection title="Account">
        <dl className="grid gap-x-8 gap-y-3 text-[13.5px] min-[640px]:grid-cols-2">
          <div>
            <dt className="text-[12.5px] text-muted">Member since</dt>
            <dd className="mt-0.5 font-medium">
              {hydrated ? new Date(memberSince).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }) : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[12.5px] text-muted">Sign-in method</dt>
            <dd className="mt-0.5 font-medium">{signInMethod}</dd>
          </div>
        </dl>
      </SettingsSection>
    </>
  );
}
