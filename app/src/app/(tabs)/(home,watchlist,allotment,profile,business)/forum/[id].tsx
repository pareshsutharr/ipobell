// One forum topic with its replies, oldest first, and a box to reply. The writer of a post can delete it;
// anyone else with an account can report it. The text of a post can never be edited.
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useMemo, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, TextInput, View } from "react-native";

import { Button, Chip, EmptyState, ErrorState, ListSkeleton, PressableScale, Screen, Text } from "@/components/ui";
import { isGuestUser } from "@/features/applications/family";
import { cleanBody, REPORT_REASONS, reportReasonLabel, type ReportReason } from "@/features/comments/comments";
import { ForumError, useAddReply, useDeletePost, useForumReplies, useForumTopic, useReportPost, type PostKind } from "@/features/forum/api";
import { categoryLabel, forumFailureText, isForumFailure, leftText, postProblem, REPLY_MAX, repliesText } from "@/features/forum/forum";
import { Avatar } from "@/features/profile/Avatar";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { track } from "@/lib/analytics";
import { useAuth } from "@/lib/auth/store";
import { timeAgo } from "@/lib/format";
import { useT, type Translate } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

const message = (e: unknown, t: Translate) => (e instanceof ForumError ? (isForumFailure(e.kind) ? forumFailureText(e.kind, t) : e.message) : forumFailureText("failed", t));

export default function TopicScreen() {
  const { colors, spacing, radius, fonts } = useTheme();
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const guest = isGuestUser(useAuth((s) => s.user));
  const topicQuery = useForumTopic(id);
  const repliesQuery = useForumReplies(id);
  const addReply = useAddReply(id);
  const remove = useDeletePost(id);
  const report = useReportPost();
  const [draft, setDraft] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const topic = topicQuery.data ?? null;
  const replies = useMemo(() => (repliesQuery.data?.pages ?? []).flat(), [repliesQuery.data]);
  const failure = topicQuery.error instanceof ForumError ? topicQuery.error.kind : topicQuery.error ? "failed" : null;

  const onSend = async () => {
    const p = postProblem(draft, REPLY_MAX, t);
    if (p) return setProblem(p);
    try {
      await addReply.mutateAsync(cleanBody(draft));
      track("forum_reply_post", {});
      setDraft("");
      setProblem(null);
    } catch (e) {
      setProblem(message(e, t));
    }
  };

  const onDelete = (kind: PostKind, postId: string) => {
    Alert.alert(kind === "topic" ? t("news.forum.deleteTopicQ") : t("news.forum.deleteReplyQ"), kind === "topic" ? t("news.forum.deleteTopicMsg") : t("news.common.cannotUndo"), [
      { text: t("news.common.cancel"), style: "cancel" },
      {
        text: t("news.common.delete"),
        style: "destructive",
        onPress: () =>
          remove.mutate(
            { kind, id: postId },
            {
              onSuccess: () => {
                if (kind === "topic") router.back();
              },
              onError: (e) => Alert.alert(t("news.forum.couldNotDelete"), message(e, t)),
            },
          ),
      },
    ]);
  };

  const onReport = (kind: PostKind, postId: string) => {
    if (guest) return Alert.alert(t("news.common.signInToReport"), t("news.forum.signIn"));
    const send = (reason: ReportReason) =>
      report.mutate(
        { kind, id: postId, reason },
        { onSuccess: () => Alert.alert(t("news.common.thanks"), t("news.forum.teamWillLook")), onError: (e) => Alert.alert(t("news.forum.couldNotReport"), message(e, t)) },
      );
    Alert.alert(t("news.forum.reportPost"), t("news.common.whyReport"), [...REPORT_REASONS.map((r) => ({ text: reportReasonLabel(r.value, t), onPress: () => send(r.value) })), { text: t("news.common.cancel"), style: "cancel" as const }]);
  };

  const renderPost = ({ kind, postId, name, avatar, at, body, mine, hidden }: { kind: PostKind; postId: string; name: string; avatar: string | null; at: string; body: string; mine: boolean; hidden: boolean }) => (
    <View key={postId} style={[styles.post, { borderRadius: radius.md, borderColor: colors.border, backgroundColor: kind === "topic" ? colors.surfaceAlt : colors.surface, opacity: hidden ? 0.6 : 1 }]}>
      <View style={styles.postHead}>
        <Avatar value={avatar} name={name} size={28} />
        <View style={{ flex: 1 }}>
          <Text variant="label" numberOfLines={1}>
            {name}
          </Text>
          <Text variant="caption" color="textFaint">
            {timeAgo(at)}
          </Text>
        </View>
        {mine ? (
          <PressableScale onPress={() => onDelete(kind, postId)} accessibilityRole="button" accessibilityLabel={kind === "topic" ? t("news.forum.deleteTopicA11y") : t("news.forum.deleteReplyA11y")} hitSlop={10}>
            <Ionicons name="trash-outline" size={17} color={colors.textFaint} />
          </PressableScale>
        ) : (
          <PressableScale onPress={() => onReport(kind, postId)} accessibilityRole="button" accessibilityLabel={kind === "topic" ? t("news.forum.reportTopicA11y") : t("news.forum.reportReplyA11y")} hitSlop={10}>
            <Ionicons name="flag-outline" size={17} color={colors.textFaint} />
          </PressableScale>
        )}
      </View>
      {hidden ? <Chip label={t("news.forum.hiddenOwn")} tone="warning" size="sm" variant="soft" /> : null}
      <Text variant="body">{body}</Text>
    </View>
  );

  return (
    <Screen>
      <PageHeader title={t("news.forum.topic")} subtitle={topic ? categoryLabel(topic.category, t) : undefined} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 24, gap: spacing.md }}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={topicQuery.isRefetching || repliesQuery.isRefetching} onRefresh={() => { void topicQuery.refetch(); void repliesQuery.refetch(); }} tintColor={colors.textFaint} />}
        >
          {topicQuery.isLoading ? (
            <ListSkeleton />
          ) : failure ? (
            <ErrorState message={forumFailureText(failure, t)} onRetry={() => void topicQuery.refetch()} />
          ) : !topic ? (
            <EmptyState icon="chatbubbles-outline" title={t("news.forum.goneTitle")} message={t("news.forum.goneMsg")} actionLabel={t("news.forum.back")} onAction={() => router.back()} />
          ) : (
            <>
              <Text variant="h2">{topic.title}</Text>
              {renderPost({ kind: "topic", postId: topic.id, name: topic.authorName, avatar: topic.authorAvatar, at: topic.createdAt, body: topic.body, mine: topic.mine, hidden: topic.hidden })}
              <Text variant="overline" color="textFaint">
                {repliesText(topic.replies, t)}
              </Text>
              {repliesQuery.isLoading ? <ListSkeleton /> : null}
              {repliesQuery.error ? <ErrorState message={message(repliesQuery.error, t)} onRetry={() => void repliesQuery.refetch()} /> : null}
              {replies.map((r) => renderPost({ kind: "reply", postId: r.id, name: r.authorName, avatar: r.authorAvatar, at: r.createdAt, body: r.body, mine: r.mine, hidden: r.hidden }))}
              {repliesQuery.hasNextPage ? <Button title={t("news.forum.showMore")} variant="secondary" loading={repliesQuery.isFetchingNextPage} onPress={() => void repliesQuery.fetchNextPage()} /> : null}
              <Text variant="caption" color="textFaint">
                {t("news.forum.note")}
              </Text>
            </>
          )}
        </ScrollView>

        {topic && !topic.hidden ? (
          <View style={[styles.composer, { borderTopColor: colors.border, backgroundColor: colors.background, paddingHorizontal: spacing.lg }]}>
            {guest ? (
              <View style={{ gap: 8 }}>
                <Text variant="bodySm" color="textMuted">
                  {t("news.forum.signIn")}
                </Text>
                <Button title={t("news.common.signIn")} icon="log-in-outline" onPress={() => router.push("/sign-in")} />
              </View>
            ) : (
              <>
                {problem ? (
                  <Text variant="caption" color="loss" accessibilityLiveRegion="polite">
                    {problem}
                  </Text>
                ) : leftText(draft, REPLY_MAX, t) ? (
                  <Text variant="caption" color="textFaint">
                    {leftText(draft, REPLY_MAX, t)}
                  </Text>
                ) : null}
                <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 10 }}>
                  <TextInput
                    testID="forum-reply"
                    value={draft}
                    onChangeText={(v) => {
                      setProblem(null);
                      setDraft(v);
                    }}
                    placeholder={t("news.forum.writeReply")}
                    placeholderTextColor={colors.textFaint}
                    multiline
                    maxLength={REPLY_MAX + 50}
                    accessibilityLabel={t("news.forum.writeReply")}
                    style={[styles.input, { borderColor: colors.borderStrong, borderRadius: radius.md, color: colors.text, fontFamily: fonts.regular, backgroundColor: colors.surface }]}
                  />
                  <Button title={t("news.forum.send")} icon="send-outline" loading={addReply.isPending} disabled={!draft.trim()} onPress={onSend} testID="forum-send" />
                </View>
              </>
            )}
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  post: { borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 10 },
  postHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  composer: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, paddingBottom: 12, gap: 6 },
  input: { flex: 1, borderWidth: 1, minHeight: 44, maxHeight: 120, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
});
