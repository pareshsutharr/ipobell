// Start a forum topic: a category, a title and the text. Writing needs a real account; guests are asked to sign in.
import { router, useLocalSearchParams } from "expo-router";
import React, { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";

import { Button, Card, Screen, Text } from "@/components/ui";
import { isGuestUser } from "@/features/applications/family";
import { Field, OptionList, TextField } from "@/features/business/components/Fields";
import { cleanBody } from "@/features/comments/comments";
import { ForumError, useAddTopic } from "@/features/forum/api";
import { categoryHint, categoryLabel, cleanTitle, FORUM_CATEGORIES, forumFailureText, isCategory, isForumFailure, leftText, postProblem, TITLE_MAX, titleProblem, TOPIC_BODY_MAX, type ForumCategory } from "@/features/forum/forum";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { track } from "@/lib/analytics";
import { useAuth } from "@/lib/auth/store";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

export default function NewTopicScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const params = useLocalSearchParams<{ category?: string }>();
  const guest = isGuestUser(useAuth((s) => s.user));
  const add = useAddTopic();
  const [category, setCategory] = useState<ForumCategory | null>(isCategory(params.category) ? params.category : null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const onPost = async () => {
    const p = !category ? forumFailureText("category", t) : (titleProblem(title, t) ?? postProblem(body, TOPIC_BODY_MAX, t));
    if (p || !category) return setProblem(p);
    try {
      const id = await add.mutateAsync({ category, title: cleanTitle(title), body: cleanBody(body) });
      track("forum_topic_post", { category });
      router.replace({ pathname: "/forum/[id]", params: { id } });
    } catch (e) {
      setProblem(e instanceof ForumError ? (isForumFailure(e.kind) ? forumFailureText(e.kind, t) : e.message) : forumFailureText("failed", t));
    }
  };

  return (
    <Screen>
      <PageHeader title={t("news.forum.start")} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 48, gap: spacing.xl }} keyboardShouldPersistTaps="handled">
          {guest ? (
            <Card style={{ gap: 10 }}>
              <Text variant="bodySm" color="textMuted">
                {t("news.forum.signIn")}
              </Text>
              <Button title={t("news.common.signIn")} icon="log-in-outline" onPress={() => router.push("/sign-in")} />
            </Card>
          ) : (
            <>
              <Field label={t("news.forum.category")} required>
                <OptionList options={FORUM_CATEGORIES.map((c) => ({ value: c.key, label: categoryLabel(c.key, t), caption: categoryHint(c.key, t) }))} value={category} onChange={(v) => { setProblem(null); setCategory(v); }} compact />
              </Field>
              <Field label={t("news.forum.titleLabel")} hint={leftText(title, TITLE_MAX, t) ?? t("news.forum.titleHint")} required>
                <TextField value={title} onChangeText={(v) => { setProblem(null); setTitle(v); }} placeholder={t("news.forum.titlePlaceholder")} maxLength={TITLE_MAX + 20} autoCapitalize="sentences" testID="forum-title" />
              </Field>
              <Field label={t("news.forum.yourPost")} hint={leftText(body, TOPIC_BODY_MAX, t) ?? t("news.forum.postingNote")} required>
                <TextField value={body} onChangeText={(v) => { setProblem(null); setBody(v); }} placeholder={t("news.forum.bodyPlaceholder")} multiline maxLength={TOPIC_BODY_MAX + 50} autoCapitalize="sentences" testID="forum-body" />
              </Field>
              {problem ? (
                <Text variant="bodySm" color="loss" accessibilityLiveRegion="polite">
                  {problem}
                </Text>
              ) : null}
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Button title={t("news.forum.postTopic")} icon="send-outline" loading={add.isPending} onPress={onPost} testID="forum-post" />
                <Button title={t("news.common.cancel")} variant="secondary" onPress={() => router.back()} />
              </View>
            </>
          )}
          <Text variant="caption" color="textFaint">
            {t("news.forum.note")}
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
