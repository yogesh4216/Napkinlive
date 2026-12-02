/** Human-friendly label for a node type, e.g. "ml_model" → "ML model". */
export function typeLabel(t: string): string {
  if (t === "ml_model") return "ML model";
  const s = t.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}
