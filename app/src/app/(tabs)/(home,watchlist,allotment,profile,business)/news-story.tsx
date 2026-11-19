// One news story. The same page is reached from the News tab and from the news opened in Get Listed.
import { useLocalSearchParams } from "expo-router";
import React from "react";

import { NewsStory } from "@/features/news/NewsStory";

export default function NewsStoryScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <NewsStory id={typeof id === "string" ? id : undefined} />;
}
