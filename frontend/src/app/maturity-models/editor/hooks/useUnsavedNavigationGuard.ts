import { useEffect } from "react";

export function useUnsavedNavigationGuard(dirty: boolean, leaveMessage: string) {
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => {
    if (!dirty) return;
    const guardLinks = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const link = target?.closest("a");
      if (!link || link.hasAttribute("download") || link.target === "_blank") {
        return;
      }
      // Links with their own guard (the editor's top bar) ask once themselves.
      if (link.getAttribute("data-navigation-guard") === "page") return;
      if (!window.confirm(leaveMessage)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    document.addEventListener("click", guardLinks, true);
    return () => document.removeEventListener("click", guardLinks, true);
  }, [dirty, leaveMessage]);
}

export function confirmLeaveEditor(leaveMessage: string) {
  return window.confirm(leaveMessage);
}
