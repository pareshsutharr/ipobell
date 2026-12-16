// Comments on one IPO. Everyone signed in can read; writing needs a real account.
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  ActionSheetIOS,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  StyleSheet,
  TextInput,
  View,
} from "react-native";

import {
  Button,
  EmptyState,
  ErrorState,
  ListSkeleton,
  PressableScale,
  Screen,
  Text,
} from "@/components/ui";
import { isGuestUser } from "@/features/applications/family";
import {
  CommentError,
  useComments,
  useDeleteComment,
  usePostComment,
  useReportComment,
} from "@/features/comments/api";
import {
  bodyProblem,
  cleanBody,
  commentFailureText,
  isCommentFailure,
  MAX_COMMENT_LENGTH,
  remainingText,
  REPORT_REASONS,
  reportReasonLabel,
  type Comment,
  type ReportReason,
} from "@/features/comments/comments";
import { useIpo } from "@/features/ipos/hooks";
import { Avatar } from "@/features/profile/Avatar";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/auth/hooks";
import { useAuth } from "@/lib/auth/store";
import { timeAgo } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

export default function CommentsScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { colors, spacing, radius, fonts } = useTheme();
  const t = useT();
  /** The sentence for a failure, in the person's language. */
  const failText = useCallback(
    (e: unknown) =>
      e instanceof CommentError
        ? isCommentFailure(e.kind)
          ? commentFailureText(e.kind, t)
          : e.message
        : commentFailureText("failed", t),
    [t],
  );
  const user = useAuth((s) => s.user);
  const guest = isGuestUser(user);
  const profile = useProfile();
  const ipo = useIpo(slug);
  const ipoId = ipo.data?.id;
  const comments = useComments(ipoId);
  const post = usePostComment(ipoId);
  const remove = useDeleteComment(ipoId);
  const report = useReportComment();

  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const list = useRef<FlatList<Comment>>(null);

  const rows = useMemo(
    () => (comments.data?.pages ?? []).flat(),
    [comments.data],
  );
  const left = remainingText(text, t);
  const over = cleanBody(text).length > MAX_COMMENT_LENGTH;
  const canSend =
    cleanBody(text).length >= 2 && !post.isPending && Boolean(ipoId);

  const send = useCallback(async () => {
    const problem = bodyProblem(text, t);
    if (problem) return setError(problem);
    setError(null);
    try {
      await post.mutateAsync(cleanBody(text));
      setText("");
      // the new comment is at the top: bring it into view
      list.current?.scrollToOffset({ offset: 0, animated: true });
      track("comment_post", { slug, length: cleanBody(text).length });
    } catch (e) {
      setError(failText(e));
    }
  }, [text, post, slug, t, failText]);

  const confirmDelete = (c: Comment) => {
    Alert.alert(t("news.comments.deleteQ"), t("news.common.cannotUndo"), [
      { text: t("news.common.cancel"), style: "cancel" },
      {
        text: t("news.common.delete"),
        style: "destructive",
        onPress: () =>
          remove.mutate(c.id, {
            onError: (e) =>
              Alert.alert(t("news.comments.couldntDelete"), failText(e)),
          }),
      },
    ]);
  };

  const sendReport = (c: Comment, reason: ReportReason) => {
    report.mutate(
      { id: c.id, reason },
      {
        onSuccess: () => {
          track("comment_report", { slug, reason });
          Alert.alert(
            t("news.common.thanks"),
            t("news.comments.teamWillLook"),
          );
        },
        onError: (e) =>
          Alert.alert(t("news.comments.couldntReport"), failText(e)),
      },
    );
  };

  const askReport = (c: Comment) => {
    if (guest)
      return Alert.alert(
        t("news.common.signInToReport"),
        t("news.comments.signInToReportMsg"),
        [
          { text: t("news.comments.notNow"), style: "cancel" },
          {
            text: t("news.common.signIn"),
            onPress: () =>
              router.push({ pathname: "/sign-in", params: { link: "1" } }),
          },
        ],
      );
    const labels = REPORT_REASONS.map((r) => reportReasonLabel(r.value, t));
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: t("news.comments.report"),
          options: [...labels, t("news.common.cancel")],
          cancelButtonIndex: labels.length,
        },
        (i) => {
          if (i < labels.length) sendReport(c, REPORT_REASONS[i].value);
        },
      );
    } else {
      // Android alerts hold three buttons: the common reasons first, the rest under "More"
      Alert.alert(t("news.comments.report"), t("news.common.whyReport"), [
        {
          text: labels[0],
          onPress: () => sendReport(c, REPORT_REASONS[0].value),
        },
        {
          text: labels[1],
          onPress: () => sendReport(c, REPORT_REASONS[1].value),
        },
        {
          text: t("news.comments.more"),
          onPress: () =>
            Alert.alert(t("news.comments.report"), undefined, [
              {
                text: labels[2],
                onPress: () => sendReport(c, REPORT_REASONS[2].value),
              },
              {
                text: labels[3],
                onPress: () => sendReport(c, REPORT_REASONS[3].value),
              },
              {
                text: labels[4],
                onPress: () => sendReport(c, REPORT_REASONS[4].value),
              },
            ]),
        },
      ]);
    }
  };

  const title =
    ipo.data?.display_name ?? ipo.data?.name ?? t("news.comments.ipo");

  return (
    <Screen>
      <PageHeader title={t("news.comments.title")} subtitle={title} />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
        keyboardVerticalOffset={0}
      >
        {ipo.isLoading || (comments.isLoading && !comments.data) ? (
          <ListSkeleton count={4} />
        ) : ipo.isError || !ipoId ? (
          <ErrorState onRetry={() => void ipo.refetch()} />
        ) : comments.isError && !comments.data ? (
          <EmptyState
            icon="chatbubbles-outline"
            title={t("news.comments.unavailable")}
            message={failText(comments.error)}
            actionLabel={t("news.comments.tryAgain")}
            onAction={() => void comments.refetch()}
          />
        ) : (
          <FlatList
            ref={list}
            data={rows}
            keyExtractor={(c) => c.id}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={
              Platform.OS === "ios" ? "interactive" : "on-drag"
            }
            contentContainerStyle={styles.column}
            refreshControl={
              <RefreshControl
                refreshing={
                  comments.isRefetching && !comments.isFetchingNextPage
                }
                onRefresh={() => void comments.refetch()}
                tintColor={colors.textMuted}
              />
            }
            onEndReached={() => {
              if (comments.hasNextPage && !comments.isFetchingNextPage)
                void comments.fetchNextPage();
            }}
            onEndReachedThreshold={0.4}
            ListHeaderComponent={
              <Text
                variant="caption"
                color="textFaint"
                style={{
                  paddingHorizontal: spacing.lg,
                  paddingBottom: spacing.sm,
                  lineHeight: 17,
                }}
              >
                {t("news.comments.note")}
              </Text>
            }
            ListEmptyComponent={
              <EmptyState
                icon="chatbubbles-outline"
                title={t("news.comments.empty")}
                message={t("news.comments.emptyMsg", { name: title })}
              />
            }
            ListFooterComponent={
              comments.isFetchingNextPage ? (
                <ListSkeleton count={1} />
              ) : undefined
            }
            renderItem={({ item }) => (
              <View
                style={[
                  styles.row,
                  {
                    paddingHorizontal: spacing.lg,
                    borderBottomColor: colors.border,
                    opacity: item.hidden ? 0.6 : 1,
                  },
                ]}
              >
                <Avatar
                  value={item.authorAvatar}
                  name={item.authorName}
                  size={36}
                />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={styles.head}>
                    <Text
                      variant="label"
                      numberOfLines={1}
                      style={{ flexShrink: 1 }}
                    >
                      {item.authorName}
                    </Text>
                    {item.mine ? (
                      <View
                        style={[
                          styles.you,
                          { backgroundColor: colors.brandSoft },
                        ]}
                      >
                        <Text
                          variant="caption"
                          color="brand"
                          style={{ fontSize: 10, lineHeight: 13 }}
                        >
                          {t("news.comments.you")}
                        </Text>
                      </View>
                    ) : null}
                    <Text variant="caption" color="textFaint" numberOfLines={1}>
                      {timeAgo(item.createdAt)}
                    </Text>
                  </View>
                  <Text
                    variant="body"
                    style={{ marginTop: 2, lineHeight: 21 }}
                    selectable
                  >
                    {item.body}
                  </Text>
                  {item.hidden ? (
                    <Text
                      variant="caption"
                      color="warning"
                      style={{ marginTop: 4 }}
                    >
                      {t("news.comments.hidden")}
                    </Text>
                  ) : null}
                </View>
                <PressableScale
                  onPress={() =>
                    item.mine ? confirmDelete(item) : askReport(item)
                  }
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={
                    item.mine
                      ? t("news.comments.deleteA11y")
                      : t("news.comments.reportA11y", { name: item.authorName })
                  }
                  style={styles.more}
                >
                  <Ionicons
                    name={item.mine ? "trash-outline" : "flag-outline"}
                    size={16}
                    color={colors.textFaint}
                  />
                </PressableScale>
              </View>
            )}
          />
        )}

        {/* Write a comment */}
        <View
          style={[
            styles.composerBar,
            {
              borderTopColor: colors.border,
              backgroundColor: colors.background,
            },
          ]}
        >
          <View style={[styles.composer, { paddingHorizontal: spacing.lg }]}>
            {guest ? (
              <View style={{ gap: 8, paddingVertical: 4 }}>
                <Text variant="bodySm" color="textMuted">
                  {t("news.comments.signIn")}
                </Text>
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <Button
                    title={t("news.comments.createAccount")}
                    size="sm"
                    variant="dark"
                    onPress={() =>
                      router.push({
                        pathname: "/sign-in",
                        params: { link: "1" },
                      })
                    }
                  />
                  <Button
                    title={t("news.common.signIn")}
                    size="sm"
                    variant="secondary"
                    onPress={() => router.push("/sign-in")}
                  />
                </View>
              </View>
            ) : (
              <>
                {error ? (
                  <Text
                    variant="caption"
                    color="loss"
                    style={{ marginBottom: 6 }}
                    accessibilityRole="alert"
                  >
                    {error}
                  </Text>
                ) : null}
                <View style={styles.inputRow}>
                  <View style={{ paddingBottom: 6 }}>
                    <Avatar
                      value={profile.data?.avatar_url}
                      name={profile.data?.display_name ?? user?.email ?? null}
                      size={32}
                    />
                  </View>
                  <TextInput
                    value={text}
                    onChangeText={(t) => {
                      setText(t.slice(0, MAX_COMMENT_LENGTH + 50));
                      setError(null);
                    }}
                    placeholder={t("news.comments.write")}
                    placeholderTextColor={colors.textFaint}
                    multiline
                    maxLength={MAX_COMMENT_LENGTH + 50}
                    style={[
                      styles.input,
                      {
                        borderColor: colors.borderStrong,
                        borderRadius: radius.md,
                        color: colors.text,
                        fontFamily: fonts.regular,
                        backgroundColor: colors.surface,
                      },
                    ]}
                    accessibilityLabel={t("news.comments.write")}
                  />
                  <PressableScale
                    onPress={() => void send()}
                    disabled={!canSend}
                    accessibilityRole="button"
                    accessibilityLabel={t("news.comments.postA11y")}
                    style={[
                      styles.send,
                      {
                        backgroundColor: canSend
                          ? colors.brand
                          : colors.surfaceAlt,
                      },
                    ]}
                  >
                    <Ionicons
                      name={post.isPending ? "hourglass-outline" : "send"}
                      size={18}
                      color={canSend ? colors.textOnBrand : colors.textFaint}
                    />
                  </PressableScale>
                </View>
                <View style={styles.under}>
                  <Text
                    variant="caption"
                    color="textFaint"
                    style={{ flex: 1 }}
                    numberOfLines={1}
                  >
                    {t("news.comments.postingNote")}
                  </Text>
                  {left ? (
                    <Text
                      variant="caption"
                      color={over ? "loss" : "textFaint"}
                      numeric
                    >
                      {left}
                    </Text>
                  ) : null}
                </View>
              </>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  head: { flexDirection: "row", alignItems: "center", gap: 6 },
  you: {
    paddingHorizontal: 6,
    height: 16,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  more: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  column: {
    paddingBottom: 16,
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
  },
  composerBar: { borderTopWidth: StyleSheet.hairlineWidth },
  composer: {
    paddingTop: 10,
    paddingBottom: 10,
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
  },
  inputRow: { flexDirection: "row", alignItems: "flex-end", gap: 10 },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 10,
    fontSize: 15,
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  under: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6 },
});
