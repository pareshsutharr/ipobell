// "Invest now": with a saved broker it opens that broker straight away (its app if installed, else its website);
// without one it shows the list of brokers. The app never places an order itself.
import { router } from "expo-router";
import { useCallback } from "react";

import { useSavedBroker } from "@/features/ipos/brokerChoice";
import { launchBroker } from "@/features/ipos/brokerOpen";
import { investLabel, type Broker } from "@/features/ipos/brokers";
import { track } from "@/lib/analytics";
import { useT } from "@/lib/i18n";

interface Target {
  slug: string;
  name: string;
}

export function openBrokerList(ipo: Target) {
  router.push({ pathname: "/brokers", params: { name: ipo.name, slug: ipo.slug } });
}

/** Opens a broker and records it as a tapped external link (the admin panel's existing report). */
export async function openAndTrack(broker: Broker, slug: string | undefined): Promise<"app" | "web" | "failed"> {
  const how = await launchBroker(broker);
  track("external_link", { label: `Broker: ${broker.name}`, host: new URL(broker.webUrl).host.replace(/^www\./, ""), opened: how, slug });
  return how;
}

export function useInvestNow(ipo: Target): { label: string; saved: Broker | null; invest: () => void; chooseBroker: () => void } {
  const saved = useSavedBroker();
  const t = useT();
  const { slug, name } = ipo;
  const chooseBroker = useCallback(() => openBrokerList({ slug, name }), [slug, name]);
  const invest = useCallback(() => {
    if (!saved) return chooseBroker();
    // if the saved broker cannot be opened, show the list instead of doing nothing
    openAndTrack(saved, slug).then((how) => (how === "failed" ? chooseBroker() : undefined), chooseBroker);
  }, [saved, slug, chooseBroker]);
  return { label: investLabel(saved, t), saved, invest, chooseBroker };
}
