"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Settings } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import LanguageSettings from "./LanguageSettings";

export default function SettingsButton() {
  const t = useTranslations("settings");
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="inline-flex min-h-10 items-center gap-2 rounded-md px-3 text-sm font-medium text-slate-600 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
      >
        <Settings className="h-4 w-4" aria-hidden="true" />
        {t("title")}
      </button>
      {open && (
        <Modal isOpen onClose={close} title={t("language.title")} maxWidth="sm" closeButtonDisabled={pending}>
          <LanguageSettings onSaved={close} onCancel={close} onPendingChange={setPending} />
        </Modal>
      )}
    </>
  );
}
