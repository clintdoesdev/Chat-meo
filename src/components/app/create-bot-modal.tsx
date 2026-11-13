"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ColorPicker } from "@/components/color-picker";
import { Button, type ButtonSize } from "@/components/ui/button";
import { Field, FieldError, Input, Label, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { createBot } from "@/lib/actions/bots";

const DEFAULT_COLOR = "#FF5C16";

export function CreateBotButton({ size = "md" }: { size?: ButtonSize }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="primary" size={size} icon={<Plus size={16} />} onClick={() => setOpen(true)}>
        New bot
      </Button>
      {open && <CreateBotModal onClose={() => setOpen(false)} />}
    </>
  );
}

function CreateBotModal({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [color, setColor] = useState(DEFAULT_COLOR);
  const [pending, startTransition] = useTransition();

  function handleSubmit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const result = await createBot(formData);
      if (result.error) {
        setError(result.error);
        return;
      }
      onClose();
      // Straight into the new bot's flow — that's the next thing anyone does with it.
      if (result.slug) router.push(`/app/studio/${result.slug}`);
      else router.refresh();
    });
  }

  return (
    <Modal
      title="New bot"
      description="You can change all of this later in the bot's settings."
      onClose={onClose}
      busy={pending}
      footer={
        <>
          <Button onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="create-bot-form" loading={pending}>
            Create bot
          </Button>
        </>
      }
    >
      <form id="create-bot-form" action={handleSubmit} className="flex flex-col gap-4">
        <Field label="Name" htmlFor="new-bot-name">
          <Input id="new-bot-name" name="name" required autoFocus maxLength={60} placeholder="Support bot" />
        </Field>

        <div>
          <Label>Accent colour</Label>
          <input type="hidden" name="primaryColor" value={color} />
          <div className="flex items-center gap-2.5">
            <ColorPicker value={color} onChange={setColor} />
            <Input value={color} onChange={(event) => setColor(event.target.value)} spellCheck={false} aria-label="Accent colour hex" className="w-28 font-mono" />
          </div>
        </div>

        <Field label="Welcome message" htmlFor="new-bot-welcome" hint="Optional — the first thing customers see when they open the chat.">
          <Textarea id="new-bot-welcome" name="welcomeMessage" rows={2} placeholder="Hey! How can I help?" />
        </Field>

        <FieldError>{error}</FieldError>
      </form>
    </Modal>
  );
}
