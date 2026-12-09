// One look per industry, used by the dashboard, the questions and the PDF report. Red and green are left out on
// purpose: on the dashboard they only mean "worth a look" and "better".

export interface IndustryTheme {
  /** Text, icons, bars and rings on a light surface. */
  accent: string;
  /** The same on a dark surface. */
  accentOnDark: string;
  /** Top and bottom of the large dark box. */
  from: string;
  to: string;
  /** Highlights written on that box. */
  glow: string;
  /** A word for what the owner runs, used in headings. */
  noun: string;
}

export const INDUSTRY_THEMES: Record<string, IndustryTheme> = {
  healthcare: { accent: "#0369A1", accentOnDark: "#38BDF8", from: "#0B4A6F", to: "#041824", glow: "#7DD3FC", noun: "hospital" },
  hotels: { accent: "#6D28D9", accentOnDark: "#A78BFA", from: "#3B1A78", to: "#12082B", glow: "#C4B5FD", noun: "hotel" },
  manufacturing: { accent: "#9A5B00", accentOnDark: "#FBBF24", from: "#5A3605", to: "#1C1002", glow: "#FCD34D", noun: "factory" },
  retail: { accent: "#0F766E", accentOnDark: "#2DD4BF", from: "#0B4F49", to: "#031C1A", glow: "#5EEAD4", noun: "business" },
  it: { accent: "#4338CA", accentOnDark: "#818CF8", from: "#26237A", to: "#0B0A26", glow: "#A5B4FC", noun: "company" },
};

export const themeOf = (industry: string | null | undefined): IndustryTheme => INDUSTRY_THEMES[industry ?? ""] ?? { accent: "#0F2D52", accentOnDark: "#E7C77A", from: "#143A66", to: "#040C18", glow: "#D4A440", noun: "business" };
