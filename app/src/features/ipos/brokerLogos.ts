// Each broker's own logo, shown so people can spot their broker at a glance. The marks belong to the brokers and
// are used only to name them; see BROKERS_NOTE for what the page says about them.
// Source (18 Nov 2026): the icon of the broker's app on its Google Play listing; 5paisa and ICICI Direct from
// the icon of their own websites. Keep one file per broker id in assets/brokers.
/** A bundled image (what require() of a picture gives). */
type Logo = number;

export const BROKER_LOGOS: Record<string, Logo> = {
  "5paisa": require("../../../assets/brokers/5paisa.png"),
  "angel-one": require("../../../assets/brokers/angel-one.png"),
  dhan: require("../../../assets/brokers/dhan.png"),
  groww: require("../../../assets/brokers/groww.png"),
  "growth-avenues": require("../../../assets/brokers/growth-avenues.png"),
  "hdfc-sky": require("../../../assets/brokers/hdfc-sky.png"),
  "icici-direct": require("../../../assets/brokers/icici-direct.png"),
  "kotak-neo": require("../../../assets/brokers/kotak-neo.png"),
  "paytm-money": require("../../../assets/brokers/paytm-money.png"),
  upstox: require("../../../assets/brokers/upstox.png"),
  zerodha: require("../../../assets/brokers/zerodha.png"),
};

/** The broker's logo, or null for a broker added without one (its initials are shown instead). */
export function brokerLogo(id: string): Logo | null {
  return BROKER_LOGOS[id] ?? null;
}
