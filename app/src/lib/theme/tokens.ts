// Design tokens — Be IPO Ready.
// Editorial-finance look: warm paper background, white surfaces, hairline dividers, deep navy for
// brand moments and primary actions, a restrained antique gold accent, green/red only for numbers.
// Type: Poppins throughout (headings 700, UI 400–600).

export type ThemeMode = "dark" | "light";

export const palette = {
  navy950: "#07172E",
  navy900: "#0F2D52",
  navy800: "#174072",
  gold: "#D4A440",       // on navy / dark surfaces
  goldInk: "#A47A1E",    // gold as text on light surfaces (AA on paper)
  goldSoft: "#F3E7C8",
  discOrange: "#FAA51A",
  paper: "#FBFAF7",
  paperDeep: "#F2EFE8",
  white: "#FFFFFF",
  ink: "#1A1F2B",
  ink2: "#3F4756",
  grey: "#6B7280",
  greyLight: "#9AA1AE",
  line: "#E9E6DF",
  lineStrong: "#D6D2C8",
  fill: "#F4F2ED",
  gain: "#15803D",
  gainBright: "#4ADE80",
  loss: "#B91C1C",
  lossBright: "#F87171",
  blue: "#1D4ED8",
  blueBright: "#60A5FA",
  violet: "#5B21B6",
  violetBright: "#A78BFA",
  teal: "#0F766E",
  tealBright: "#2DD4BF",
};

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceAlt: string;
  surfaceElevated: string;
  border: string;
  borderStrong: string;
  text: string;
  textMuted: string;
  textFaint: string;
  textOnPrimary: string;
  textOnBrand: string;
  primary: string;
  primarySoft: string;
  brand: string;
  brandSoft: string;
  brandDeep: string;
  gain: string;
  gainSoft: string;
  loss: string;
  lossSoft: string;
  neutral: string;
  neutralSoft: string;
  info: string;
  infoSoft: string;
  warning: string;
  warningSoft: string;
  sme: string;
  smeSoft: string;
  mainboard: string;
  mainboardSoft: string;
  skeleton: string;
  skeletonHighlight: string;
  overlay: string;
  tabBar: string;
  chartGrid: string;
  /** The main call-to-action button (Button variant "dark"). */
  cta: string;
  ctaText: string;
  /** Dark brand panels (hero cards, strips) that carry gold text, and their deeper shade. */
  hero: string;
  heroDeep: string;
  /** Gradient of the main call-to-action (top to bottom); `cta` is its flat fallback. */
  ctaFrom: string;
  ctaTo: string;
  /** The band behind the home header (top to bottom), what is written on it, and the accent used on it. */
  headerFrom: string;
  headerTo: string;
  headerText: string;
  headerMuted: string;
  headerAccent: string;
  /** The Investor | Business switch: track, selected thumb (gradient) and its text. */
  switchTrack: string;
  switchFrom: string;
  switchTo: string;
  switchText: string;
}

export const lightColors: ThemeColors = {
  background: palette.paper,
  surface: palette.white,
  surfaceAlt: palette.fill,
  surfaceElevated: palette.white,
  border: palette.line,
  borderStrong: palette.lineStrong,
  text: palette.ink,
  textMuted: palette.grey,
  textFaint: palette.greyLight,
  textOnPrimary: palette.white,
  textOnBrand: palette.white,
  primary: palette.goldInk,
  primarySoft: "rgba(164,122,30,0.10)",
  brand: palette.navy900,
  brandSoft: "rgba(15,45,82,0.07)",
  brandDeep: palette.navy950,
  gain: palette.gain,
  gainSoft: "rgba(21,128,61,0.09)",
  loss: palette.loss,
  lossSoft: "rgba(185,28,28,0.08)",
  neutral: palette.grey,
  neutralSoft: palette.fill,
  info: palette.blue,
  infoSoft: "rgba(29,78,216,0.08)",
  warning: palette.goldInk,
  warningSoft: "rgba(164,122,30,0.12)",
  sme: palette.violet,
  smeSoft: "rgba(91,33,182,0.08)",
  mainboard: palette.teal,
  mainboardSoft: "rgba(15,118,110,0.09)",
  skeleton: "#ECE9E2",
  skeletonHighlight: "#F5F3EE",
  overlay: "rgba(17,24,39,0.45)",
  tabBar: palette.white,
  chartGrid: palette.line,
  cta: palette.ink,
  ctaText: palette.paper,
  hero: palette.navy900,
  heroDeep: palette.navy950,
  ctaFrom: palette.ink,
  ctaTo: palette.ink,
  headerFrom: palette.paper,
  headerTo: palette.paper,
  headerText: palette.ink,
  headerMuted: palette.grey,
  headerAccent: palette.goldInk,
  switchTrack: palette.fill,
  switchFrom: palette.navy900,
  switchTo: palette.navy900,
  switchText: palette.white,
};

export const darkColors: ThemeColors = {
  background: "#0A1120",
  surface: "#0A1120",
  surfaceAlt: "#131B2C",
  surfaceElevated: "#1A2437",
  border: "rgba(255,255,255,0.09)",
  borderStrong: "rgba(255,255,255,0.18)",
  text: "#F4F3EE",
  textMuted: "#A6ACB8",
  textFaint: "#6F7786",
  textOnPrimary: palette.navy950,
  textOnBrand: palette.navy950,
  primary: palette.gold,
  primarySoft: "rgba(212,164,64,0.16)",
  brand: "#E7C77A",
  brandSoft: "rgba(231,199,122,0.12)",
  brandDeep: "#E7C77A",
  gain: palette.gainBright,
  gainSoft: "rgba(74,222,128,0.12)",
  loss: palette.lossBright,
  lossSoft: "rgba(248,113,113,0.12)",
  neutral: "#A6ACB8",
  neutralSoft: "#131B2C",
  info: palette.blueBright,
  infoSoft: "rgba(96,165,250,0.12)",
  warning: "#F2D27A",
  warningSoft: "rgba(242,210,122,0.14)",
  sme: palette.violetBright,
  smeSoft: "rgba(167,139,250,0.14)",
  mainboard: palette.tealBright,
  mainboardSoft: "rgba(45,212,191,0.12)",
  skeleton: "#131B2C",
  skeletonHighlight: "#1A2437",
  overlay: "rgba(0,0,0,0.6)",
  tabBar: "#0A1120",
  chartGrid: "rgba(255,255,255,0.06)",
  cta: "#F4F3EE",
  ctaText: "#0A1120",
  hero: palette.navy900,
  heroDeep: palette.navy950,
  ctaFrom: "#F4F3EE",
  ctaTo: "#F4F3EE",
  headerFrom: "#0A1120",
  headerTo: "#0A1120",
  headerText: "#F4F3EE",
  headerMuted: "#A6ACB8",
  headerAccent: palette.gold,
  switchTrack: "#131B2C",
  switchFrom: "#1A2437",
  switchTo: "#1A2437",
  switchText: "#F4F3EE",
};

// ---------------------------------------------------------------------------------------------------------
// TRIAL (23 Nov 2026): the two sides of the app look different, after the owner's two reference screens.
//   Investor: blue. A deep navy header band, a clean white page (11 Dec 2026: pure white, cool grey panels), navy/blue buttons, blue active tab.
//   Business: white and gold under a black header (the owner's pick). A clean white page and cards, cool grey lines, gold
//             buttons and gold active tab; the header is black with the gold Business pill on it. On a phone set to dark mode it is the black-and-gold set instead.
// Green/red for numbers and the SME/Mainboard colours are the same on both sides.
// To switch the trial off, set ROLE_LOOK_TRIAL to false: everyone gets the earlier look (the two sets above).
// ---------------------------------------------------------------------------------------------------------
export const ROLE_LOOK_TRIAL = true;

export type ThemeLook = "investor" | "business";

const blue = "#1E5BD8";
const blueBright = "#6AA5FF";

export const investorLightColors: ThemeColors = {
  ...lightColors,
  background: "#FFFFFF",
  surface: "#FFFFFF",
  surfaceAlt: "#F3F5F9",
  surfaceElevated: "#FFFFFF",
  border: "#E8EBF1",
  borderStrong: "#D5DAE3",
  text: "#0E1B33",
  textMuted: "#5B6780",
  textFaint: "#93A0B8",
  primary: blue,
  primarySoft: "rgba(30,91,216,0.10)",
  brand: palette.navy900,
  brandSoft: "rgba(15,45,82,0.07)",
  brandDeep: blue,
  neutral: "#5B6780",
  neutralSoft: "#F3F5F9",
  skeleton: "#EEF1F5",
  skeletonHighlight: "#F7F8FA",
  overlay: "rgba(6,20,51,0.5)",
  tabBar: "#FFFFFF",
  chartGrid: "#E8EBF1",
  cta: "#123A7A",
  ctaText: "#FFFFFF",
  ctaFrom: "#1D4F9E",
  ctaTo: "#0B2A5C",
  hero: "#0B2452",
  heroDeep: "#061433",
  headerFrom: "#040E24",
  headerTo: "#0F3272",
  headerText: "#FFFFFF",
  headerMuted: "rgba(255,255,255,0.72)",
  headerAccent: blueBright,
  switchTrack: "rgba(255,255,255,0.10)",
  switchFrom: "#4C93FF",
  switchTo: "#1E5BD8",
  switchText: "#FFFFFF",
};

export const investorDarkColors: ThemeColors = {
  ...darkColors,
  background: "#060D1C",
  surface: "#0B1528",
  surfaceAlt: "#101D36",
  surfaceElevated: "#162544",
  border: "rgba(122,165,255,0.14)",
  borderStrong: "rgba(122,165,255,0.28)",
  text: "#EEF3FF",
  textMuted: "#A3B0C8",
  textFaint: "#6B7994",
  textOnPrimary: "#061433",
  textOnBrand: "#061433",
  primary: blueBright,
  primarySoft: "rgba(106,165,255,0.16)",
  brand: "#8DB8FF",
  brandSoft: "rgba(141,184,255,0.12)",
  brandDeep: blueBright,
  neutral: "#A3B0C8",
  neutralSoft: "#101D36",
  skeleton: "#101D36",
  skeletonHighlight: "#162544",
  tabBar: "#070F20",
  chartGrid: "rgba(122,165,255,0.08)",
  cta: blue,
  ctaText: "#FFFFFF",
  ctaFrom: "#3B82F6",
  ctaTo: "#1A4FC0",
  hero: "#0E2452",
  heroDeep: "#061433",
  headerFrom: "#030916",
  headerTo: "#0C2A63",
  headerText: "#FFFFFF",
  headerMuted: "rgba(255,255,255,0.72)",
  headerAccent: blueBright,
  switchTrack: "rgba(255,255,255,0.08)",
  switchFrom: "#4C93FF",
  switchTo: "#1E5BD8",
  switchText: "#FFFFFF",
};

const goldLight = "#F3D488";
const goldMid = "#E0B354";
const goldDark = "#C2912B";
const blackGold = "#0A0906";

export const businessLightColors: ThemeColors = {
  ...lightColors,
  background: "#FFFFFF",
  surface: "#FFFFFF",
  surfaceAlt: "#F5F5F7",
  surfaceElevated: "#FFFFFF",
  border: "#ECECEF",
  borderStrong: "#DADBE0",
  text: "#1E1A12",
  textMuted: "#6B6B73",
  textFaint: "#A0A0A8",
  textOnPrimary: "#FFFFFF",
  textOnBrand: "#FFFFFF",
  primary: "#9A7118",
  primarySoft: "rgba(154,113,24,0.10)",
  brand: "#8A6410",
  brandSoft: "rgba(138,100,16,0.09)",
  brandDeep: "#9A7118",
  neutral: "#6B6B73",
  neutralSoft: "#F5F5F7",
  info: "#9A7118",
  infoSoft: "rgba(154,113,24,0.10)",
  skeleton: "#F0F0F2",
  skeletonHighlight: "#F8F8FA",
  overlay: "rgba(30,26,18,0.5)",
  tabBar: "#FFFFFF",
  chartGrid: "#ECECEF",
  cta: "#D9AE4A",
  ctaText: "#1E1A12",
  ctaFrom: "#E9C56C",
  ctaTo: "#CFA03A",
  hero: "#2A241A",
  heroDeep: "#1B1710",
  // a black header with white writing; the selected side of the switch is the gold Business pill
  headerFrom: "#0B0A08",
  headerTo: "#1C1810",
  headerText: "#FFFFFF",
  headerMuted: "rgba(255,255,255,0.72)",
  headerAccent: goldMid,
  switchTrack: "rgba(255,255,255,0.10)",
  switchFrom: "#F3D488",
  switchTo: "#CFA03A",
  switchText: "#1E1A12",
};

/** Business on a phone set to dark mode. */
export const businessColors: ThemeColors = {
  ...darkColors,
  background: blackGold,
  surface: "#13100A",
  surfaceAlt: "#1B160D",
  surfaceElevated: "#241D11",
  border: "rgba(224,179,84,0.20)",
  borderStrong: "rgba(224,179,84,0.38)",
  text: "#F8F2E2",
  textMuted: "#B9AE94",
  textFaint: "#7E7560",
  textOnPrimary: "#120E05",
  textOnBrand: "#120E05",
  primary: goldMid,
  primarySoft: "rgba(224,179,84,0.16)",
  brand: goldMid,
  brandSoft: "rgba(224,179,84,0.13)",
  brandDeep: goldMid,
  neutral: "#B9AE94",
  neutralSoft: "#1B160D",
  info: goldLight,
  infoSoft: "rgba(243,212,136,0.13)",
  warning: goldLight,
  warningSoft: "rgba(243,212,136,0.14)",
  skeleton: "#1B160D",
  skeletonHighlight: "#241D11",
  overlay: "rgba(0,0,0,0.65)",
  tabBar: "#0C0A06",
  chartGrid: "rgba(224,179,84,0.09)",
  cta: goldMid,
  ctaText: "#120E05",
  ctaFrom: goldLight,
  ctaTo: goldDark,
  hero: "#17120A",
  heroDeep: "#0A0906",
  headerFrom: "#000000",
  headerTo: "#1C150A",
  headerText: "#FFFFFF",
  headerMuted: "rgba(255,255,255,0.72)",
  headerAccent: goldMid,
  switchTrack: "rgba(255,255,255,0.07)",
  switchFrom: goldLight,
  switchTo: goldDark,
  switchText: "#120E05",
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 } as const;
export const radius = { sm: 6, md: 10, lg: 14, xl: 20, pill: 999 } as const;

export const fonts = {
  regular: "Poppins_400Regular",
  medium: "Poppins_500Medium",
  semibold: "Poppins_600SemiBold",
  bold: "Poppins_700Bold",
  extrabold: "Poppins_800ExtraBold",
  heading: "Poppins_700Bold",
  headingSemibold: "Poppins_600SemiBold",
  display: "Poppins_700Bold",
} as const;

export const typography = {
  display: { fontFamily: fonts.display, fontSize: 30, lineHeight: 38, letterSpacing: -0.4 },
  h1: { fontFamily: fonts.heading, fontSize: 24, lineHeight: 31, letterSpacing: -0.3 },
  h2: { fontFamily: fonts.heading, fontSize: 19, lineHeight: 26, letterSpacing: -0.2 },
  h3: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 23 },
  title: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 22 },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 22 },
  bodySm: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20 },
  label: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 19 },
  caption: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17 },
  overline: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 15, letterSpacing: 0.8, textTransform: "uppercase" as const },
  numLg: { fontFamily: fonts.semibold, fontSize: 22, lineHeight: 29, letterSpacing: -0.2, fontVariant: ["tabular-nums"] as const },
  numMd: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 22, fontVariant: ["tabular-nums"] as const },
  numSm: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 19, fontVariant: ["tabular-nums"] as const },
} as const;

export type TypographyVariant = keyof typeof typography;

export interface Theme {
  mode: ThemeMode;
  /** Which side's look this is (always "investor" when the trial is off). */
  look: ThemeLook;
  /** The home header is dark, so the light logo and a light status bar go on it (always, while the trial is on). */
  headerDark: boolean;
  colors: ThemeColors;
  spacing: typeof spacing;
  radius: typeof radius;
  fonts: typeof fonts;
  typography: typeof typography;
  shadow: { card: object; float: object };
}

export function buildTheme(systemMode: ThemeMode, look: ThemeLook = "investor"): Theme {
  const business = ROLE_LOOK_TRIAL && look === "business";
  const mode = systemMode;
  const dark = mode === "dark";
  const colors = !ROLE_LOOK_TRIAL ? (dark ? darkColors : lightColors) : business ? (dark ? businessColors : businessLightColors) : dark ? investorDarkColors : investorLightColors;
  return {
    mode,
    look: business ? "business" : "investor",
    headerDark: dark || ROLE_LOOK_TRIAL,
    colors,
    spacing,
    radius,
    fonts,
    typography,
    // Flat design: no card shadows. `float` is only for the sticky bottom bar / sheets.
    shadow: {
      card: {},
      float: mode === "dark" ? {} : { shadowColor: "#111827", shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: -2 }, elevation: 6 },
    },
  };
}
