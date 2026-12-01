/** A target may have separate desktop and mobile controls. Ignore hidden copies. */
export function getTourTarget(target: string): HTMLElement | undefined {
  return Array.from(document.querySelectorAll<HTMLElement>(`[data-help-tour~="${target}"]`))
    .find((element) => {
      const rect = element.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });
}
