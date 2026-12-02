"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Modal } from "../ui/modal";
import AgentChat from "./AgentChat";
import type { AgentChatContext } from "./agentChatContexts";

export interface AgentChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  context: AgentChatContext;
  contextDetails?: string;
  title?: string;
}

export default function AgentChatModal({
  isOpen,
  onClose,
  context,
  contextDetails,
  title,
}: AgentChatModalProps) {
  const t = useTranslations("assistant");
  const [hasOpened, setHasOpened] = useState(isOpen);
  useEffect(() => { if (isOpen) setHasOpened(true); }, [isOpen]);

  // Keep the conversation while Settings is open, without starting hidden chats.
  if (!hasOpened && !isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      unmountOnClose={false}
      onClose={onClose}
      title={title ?? t("title")}
      maxWidth="xl"
      className="flex h-[90vh] flex-col"
    >
      <div className="flex h-full flex-col">
        <AgentChat
          context={context}
          contextDetails={contextDetails}
          hideHeader
        />
      </div>
    </Modal>
  );
}
