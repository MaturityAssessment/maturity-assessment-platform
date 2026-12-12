export function assessmentExportFileName(
  title: string,
  content: "answers" | "results",
  format: "xlsx" | "csv" | "json" | "pdf" | "zip",
  exportedAt = new Date().toISOString()
) {
  const name = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 120)
    .replace(/^-+|-+$/g, "") || "assessment";
  const date = new Date(exportedAt);
  const day = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  return `${name}-${content}-${day}.${format}`;
}
