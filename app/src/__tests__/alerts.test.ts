/// <reference types="node" />
import { describe, expect, it, jest } from "@jest/globals";
import * as fs from "fs";
import * as path from "path";

jest.mock("@/lib/supabase", () => ({ supabase: { rpc: jest.fn() } }));
jest.mock("@/lib/auth/hooks", () => ({ useUserId: () => "u1" }));
jest.mock("@react-native-async-storage/async-storage", () => ({ getItem: jest.fn(), setItem: jest.fn() }));

import { alertIcon, countUnread } from "@/features/alerts/hooks";

describe("the notification list", () => {
  it("counts as unread only what is newer than the last time the list was opened", () => {
    const items = [{ sent_at: "2026-11-23T10:00:00Z" }, { sent_at: "2026-11-22T10:00:00Z" }, { sent_at: "2026-11-20T10:00:00Z" }];
    expect(countUnread(items, 0)).toBe(3);
    expect(countUnread(items, Date.parse("2026-11-21T00:00:00Z"))).toBe(2);
    expect(countUnread(items, Date.parse("2026-11-23T10:00:00Z"))).toBe(0);
    expect(countUnread(undefined, 0)).toBe(0);
  });

  it("has an icon for each kind of alert", () => {
    expect(alertIcon("allotment_result")).toBe("ribbon-outline");
    expect(alertIcon("closing_soon")).toBe("hourglass-outline");
    expect(alertIcon("news")).toBe("newspaper-outline");
    expect(alertIcon("something_new")).toBe("notifications-outline");
  });

  it("the bell at the top of the IPO list opens the list; the gear inside it opens the settings", () => {
    const home = fs.readFileSync(path.join(__dirname, "../app/(tabs)/(home)/index.tsx"), "utf8");
    expect(home).toContain('icon="notifications-outline" color={colors.headerText}');
    expect(home).toContain('onPress={() => router.push("/alerts")}');
    const page = fs.readFileSync(path.join(__dirname, "../app/(tabs)/(home,watchlist,allotment,profile,business)/alerts.tsx"), "utf8");
    expect(page).toContain('onPress={() => router.push("/notifications")}');
  });

  it("the server function never returns another person's alert, and cannot be called signed out", () => {
    const sql = fs.readFileSync(path.join(__dirname, "../../../supabase/migrations/20261123000100_my_notifications.sql"), "utf8");
    expect(sql).toContain("(not (n.data ? 'user_id') or n.data ->> 'user_id' = auth.uid()::text)");
    expect(sql).toContain("n.data - 'user_id'");
    expect(sql).toContain("revoke all on function public.my_notifications(integer) from public, anon;");
    expect(sql).not.toMatch(/\b(insert|update|delete)\b/i);
  });
});
