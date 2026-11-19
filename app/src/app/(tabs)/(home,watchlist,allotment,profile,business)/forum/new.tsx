// Start a forum topic: a category, a title and the text. Writing needs a real account; guests are asked to sign in.
import { router, useLocalSearchParams } from "expo-router";
import React, { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";

import { Button, Card, Screen, Text } from "@/components/ui";
import { isGuestUser } from "@/features/applications/family";
import { Field, OptionList, TextField } from "@/features/business/components/Fields";
import { cleanBody } from "@/features/comments/comments";
import { ForumError, useAddTopic } from "@/features/forum/api";
import { cleanTitle, FORUM_CATEGORIES, FORUM_FAILURE_TEXT, FORUM_NOTE, FORUM_POSTING_NOTE, isCategory, leftText, postProblem, SIGN_IN_TO_POST, TITLE_MAX, titleProblem, TOPIC_BODY_MAX, type ForumCategory } from "@/features/forum/forum";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { track } from "@/lib/analytics";
import { useAuth } from "@/lib/auth/store";
import { useTheme } from "@/lib/theme/ThemeProvider";

export default function NewTopicScreen() {
  const { spacing } = useTheme();
  const params = useLocalSearchParams<{ category?: string }>();
  const guest = isGuestUser(useAuth((s) => s.user));
  const add = useAddTopic();
  const [category, setCategory] = useState<ForumCategory | null>(isCategory(params.category) ? params.category : null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const onPost = async () => {
    const p = !category ? FORUM_FAILURE_TEXT.category : (titleProblem(title) ?? postProblem(body, TOPIC_BODY_MAX));
    if (p || !category) return setProblem(p);
    try {
      const id = await add.mutateAsync({ category, title: cleanTitle(title), body: cleanBody(body) });
      track("forum_topic_post", { category });
      router.replace({ pathname: "/forum/[id]", params: { id } });
    } catch (e) {
      setProblem(e instanceof ForumError ? e.message : FORUM_FAILURE_TEXT.failed);
    }
  };

  return (
    <Screen>
      <PageHeader title="Start a topic" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 48, gap: spacing.xl }} keyboardShouldPersistTaps="handled">
          {guest ? (
            <Card style={{ gap: 10 }}>
              <Text variant="bodySm" color="textMuted">
                {SIGN_IN_TO_POST}
              </Text>
              <Button title="Sign in" icon="log-in-outline" onPress={() => router.push("/sign-in")} />
            </Card>
          ) : (
            <>
              <Field label="Category" required>
                <OptionList options={FORUM_CATEGORIES.map((c) => ({ value: c.key, label: c.label, caption: c.hint }))} value={category} onChange={(v) => { setProblem(null); setCategory(v); }} compact />
              </Field>
              <Field label="Title" hint={leftText(title, TITLE_MAX) ?? "A short question or subject."} required>
                <TextField value={title} onChangeText={(t) => { setProblem(null); setTitle(t); }} placeholder="e.g. How is the SME lot size decided?" maxLength={TITLE_MAX + 20} autoCapitalize="sentences" testID="forum-title" />
              </Field>
              <Field label="Your post" hint={leftText(body, TOPIC_BODY_MAX) ?? FORUM_POSTING_NOTE} required>
                <TextField value={body} onChangeText={(t) => { setProblem(null); setBody(t); }} placeholder="Explain your question or view." multiline maxLength={TOPIC_BODY_MAX + 50} autoCapitalize="sentences" testID="forum-body" />
              </Field>
              {problem ? (
                <Text variant="bodySm" color="loss" accessibilityLiveRegion="polite">
                  {problem}
                </Text>
              ) : null}
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Button title="Post topic" icon="send-outline" loading={add.isPending} onPress={onPost} testID="forum-post" />
                <Button title="Cancel" variant="secondary" onPress={() => router.back()} />
              </View>
            </>
          )}
          <Text variant="caption" color="textFaint">
            {FORUM_NOTE}
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
