// News opened as a page (from Get Listed, on the owner's sector). The same view is also the News bottom tab.
import { useLocalSearchParams } from "expo-router";
import React from "react";

import { NewsView } from "@/features/news/NewsView";

export default function NewsScreen() {
  const params = useLocalSearchParams<{ topic?: string }>();
  return <NewsView askedTopic={typeof params.topic === "string" ? params.topic : undefined} />;
}
