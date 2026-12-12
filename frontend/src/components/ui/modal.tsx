"use client";

import { useTranslations } from "next-intl";
import React from "react";
import { Dialog, DialogPanel, DialogTitle } from "@headlessui/react";
import { XMarkIcon } from "@heroicons/react/24/outline";

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Extra controls shown in the header, before the close button. */
  headerActions?: React.ReactNode;
  /** Content shown between the header and the body, such as a step indicator. */
  subheader?: React.ReactNode;
  maxWidth?: "sm" | "md" | "lg" | "xl" | "2xl" | "4xl" | "full";
  closeButtonDisabled?: boolean;
  showCloseButton?: boolean;
  unmountOnClose?: boolean;
  className?: string;
}

const maxWidthClasses = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-xl",
  "2xl": "max-w-2xl",
  "4xl": "max-w-4xl",
  full: "max-w-full",
};

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  children,
  footer,
  headerActions,
  subheader,
  maxWidth = "md",
  closeButtonDisabled = false,
  showCloseButton = true,
  unmountOnClose = true,
  className = "",
}) => {
  const t = useTranslations("common");
  return (
    <Dialog
      open={isOpen}
      unmount={unmountOnClose}
      onClose={() => { if (!closeButtonDisabled) onClose(); }}
      className="fixed inset-0 z-50"
    >
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4">
        <DialogPanel
          className={`bg-white rounded-lg shadow-xl ${maxWidthClasses[maxWidth]} w-full mx-4 ${className}`}
        >
          {(title || showCloseButton) && (
            <div className="flex items-center justify-between p-6 border-b border-gray-200">
              {title && (
                <DialogTitle className="text-xl font-semibold text-gray-900">{title}</DialogTitle>
              )}
              <div className="flex shrink-0 items-center gap-1">
              {headerActions}
              {showCloseButton && (
                <button
                  type="button"
                  onClick={onClose}
                  disabled={closeButtonDisabled}
                  className="text-gray-400 hover:text-gray-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  aria-label={t("closeModal")}
                >
                  <XMarkIcon className="w-5 h-5" />
                </button>
              )}
              </div>
            </div>
          )}
          {subheader}
          <div className="p-6 flex-1 flex flex-col min-h-0">{children}</div>
          {footer && (
            <div className="px-6 py-4 border-t border-gray-200">{footer}</div>
          )}
        </DialogPanel>
      </div>
    </Dialog>
  );
};
