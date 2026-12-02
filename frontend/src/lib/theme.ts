/**
 * Theme colours for SVG and <canvas> drawing, which can't read CSS variables.
 * Keep in sync with the @theme tokens in src/app/globals.css.
 */
export const theme = {
  canvas: "#f8f9fc",
  panel: "#ffffff",
  line: "#e7e9f0",
  lineStrong: "#d4d8e3",
  ink: "#1c1f2e",
  ink3: "#9a9fb3",
  accent: "#5b5bd6",
  violet: "#9b5de5",
  ok: "#17a05d",
  warn: "#e08a00",
  bad: "#e5484d",
} as const;
