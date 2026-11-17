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
  COMMENT_FAILURE_TEXT,
  COMMENTS_NOTE,
  MAX_COMMENT_LENGTH,
  POSTING_NOTE,
  remainingText,
  REPORT_REASONS,
  SIGN_IN_TO_COMMENT,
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
import { useTheme } from "@/lib/theme/ThemeProvider";

export default function CommentsScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { colors, spacing, radius, fonts } = useTheme();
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
  const left = remainingText(text);
  const canSend =
    cleanBody(text).length >= 2 && !post.isPending && Boolean(ipoId);

  const send = useCallback(async () => {
    const problem = bodyProblem(text);
    if (problem) return setError(problem);
    setError(null);
    try {
      await post.mutateAsync(cleanBody(text));
      setText("");
      // the new comment is at the top: bring it into view
      list.current?.scrollToOffset({ offset: 0, animated: true });
      track("comment_post", { slug, length: cleanBody(text).length });
    } catch (e) {
      setError(
        e instanceof CommentError ? e.message : COMMENT_FAILURE_TEXT.failed,
      );
    }
  }, [text, post, slug]);

  const confirmDelete = (c: Comment) => {
    Alert.alert("Delete your comment?", "This cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () =>
          remove.mutate(c.id, {
            onError: (e) =>
              Alert.alert(
                "Couldn't delete",
                e instanceof CommentError
                  ? e.message
                  : COMMENT_FAILURE_TEXT.failed,
              ),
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
          Alert.alert("Thank you", "Our team will look at this comment.");
        },
        onError: (e) =>
          Alert.alert(
            "Couldn't report",
            e instanceof CommentError ? e.message : COMMENT_FAILURE_TEXT.failed,
          ),
      },
    );
  };

  const askReport = (c: Comment) => {
    if (guest)
      return Alert.alert(
        "Sign in to report",
        "Create an account or sign in to report a comment.",
        [
          { text: "Not now", style: "cancel" },
          {
            text: "Sign in",
            onPress: () =>
              router.push({ pathname: "/sign-in", params: { link: "1" } }),
          },
        ],
      );
    const labels = REPORT_REASONS.map((r) => r.label);
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: "Report this comment",
          options: [...labels, "Cancel"],
          cancelButtonIndex: labels.length,
        },
        (i) => {
          if (i < labels.length) sendReport(c, REPORT_REASONS[i].value);
        },
      );
    } else {
      // Android alerts hold three buttons: the common reasons first, the rest under "More"
      Alert.alert("Report this comment", "Why are you reporting it?", [
        {
          text: REPORT_REASONS[0].label,
          onPress: () => sendReport(c, REPORT_REASONS[0].value),
        },
        {
          text: REPORT_REASONS[1].label,
          onPress: () => sendReport(c, REPORT_REASONS[1].value),
        },
        {
          text: "More",
          onPress: () =>
            Alert.alert("Report this comment", undefined, [
              {
                text: REPORT_REASONS[2].label,
                onPress: () => sendReport(c, REPORT_REASONS[2].value),
              },
              {
                text: REPORT_REASONS[3].label,
                onPress: () => sendReport(c, REPORT_REASONS[3].value),
              },
              {
                text: REPORT_REASONS[4].label,
                onPress: () => sendReport(c, REPORT_REASONS[4].value),
              },
            ]),
        },
      ]);
    }
  };

  const title = ipo.data?.display_name ?? ipo.data?.name ?? "IPO";

  return (
    <Screen>
      <PageHeader title="Comments" subtitle={title} />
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
            title="Comments are not available"
            message={
              comments.error instanceof CommentError
                ? comments.error.message
                : COMMENT_FAILURE_TEXT.failed
            }
            actionLabel="Try again"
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
                {COMMENTS_NOTE}
              </Text>
            }
            ListEmptyComponent={
              <EmptyState
                icon="chatbubbles-outline"
                title="No comments yet"
                message={`Be the first to share your view on ${title}.`}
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
                          You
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
                      Hidden from others after reports. Our team will review it.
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
                      ? "Delete your comment"
                      : `Report comment by ${item.authorName}`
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
                  {SIGN_IN_TO_COMMENT}
                </Text>
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <Button
                    title="Create account"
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
                    title="Sign in"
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
                    placeholder="Write a comment"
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
                    accessibilityLabel="Write a comment"
                  />
                  <PressableScale
                    onPress={() => void send()}
                    disabled={!canSend}
                    accessibilityRole="button"
                    accessibilityLabel="Post comment"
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
                    {POSTING_NOTE}
                  </Text>
                  {left ? (
                    <Text
                      variant="caption"
                      color={left.endsWith("too many") ? "loss" : "textFaint"}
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
