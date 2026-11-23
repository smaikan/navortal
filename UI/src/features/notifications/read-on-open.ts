"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Temporal } from "temporal-polyfill";
import { useSession } from "../auth/provider";
import { useNotificationCache } from "./cache";
import { confirmedRead, isUnread, readNotification, type Notification } from "./model";
import type { components } from "../../lib/api/generated/schema";
import { queryKeys } from "../../lib/api/query-client";
import { notificationBadgeKey, readInboxSummary, type InboxSummary } from "./badge";

type ReadReceipt = components["schemas"]["ReadVisibleNotificationsResult"];
type ReadRequest = {
  items: { id: string; snoozeCount: number }[];
  promise?: Promise<ReadReceipt>;
  applied?: boolean;
};

/** Her sayfanın ilk yüklenen görüntüsü işaretlenir; diğer sayfalar ve sonraki gelişler korunur. */
export function useReadNotificationsOnOpen(page: { offset: number | string; items: Notification[] } | undefined) {
  const { session, state } = useSession();
  const owner = state.user!.id,
    epoch = session.getIdentity().epoch;
  const cache = useNotificationCache();
  const client = useQueryClient();
  // Yalnız doğrulanmış kayıt/sürüm makbuzları eski GET yanıtının önüne geçer.
  const receiptKey = useMemo(() => queryKeys.resource(owner, "notification-read-receipt", { epoch }), [owner, epoch]);
  const receipts = useQuery<Notification[]>({
    queryKey: receiptKey,
    queryFn: async () => [],
    enabled: false,
    initialData: [],
  });
  const latest = useRef(cache);
  useEffect(() => {
    latest.current = cache;
  }, [cache]);
  const requests = useRef(new Map<string, ReadRequest>());
  const [issues, setIssues] = useState<Record<string, string>>({});
  const [attempt, setAttempt] = useState(0);
  const pageKey = `${owner}:${epoch}:${page?.offset ?? "loading"}`;
  useEffect(() => {
    if (!page) return;
    let live = true;
    if (!requests.current.has(pageKey))
      requests.current.set(pageKey, {
        items: page.items.filter(isUnread).map(n => ({ id: n.id, snoozeCount: Number(n.snoozeCount) })),
      });
    const pending = requests.current.get(pageKey)!;
    if (!pending.items.length || pending.applied) return;
    pending.promise ??= session.api
      .mutation("/api/notifications/read-visible", "post", { body: { items: pending.items } })
      .execute();
    void pending.promise
      .then(async result => {
        if (
          !latest.current.current() ||
          session.getIdentity().epoch !== epoch ||
          session.getSnapshot().user?.id !== owner
        )
          return;
        const summary = readInboxSummary(result.summary);
        if (!Array.isArray(result.items) || result.items.length > pending.items.length)
          throw new Error("Invalid read receipt");
        const ids = new Set<string>();
        for (const item of result.items) {
          readNotification(item);
          if (
            ids.has(item.id) ||
            !item.readAt ||
            item.state !== "Ready" ||
            !pending.items.some(target => target.id === item.id && target.snoozeCount === Number(item.snoozeCount))
          )
            throw new Error("Invalid read receipt");
          ids.add(item.id);
        }
        if (pending.applied) return;
        pending.applied = true;
        await client.cancelQueries({ queryKey: notificationBadgeKey(owner), exact: true });
        if (
          !latest.current.current() ||
          session.getIdentity().epoch !== epoch ||
          session.getSnapshot().user?.id !== owner
        )
          return;
        client.setQueryData<InboxSummary>(notificationBadgeKey(owner), previous =>
          previous && Temporal.Instant.compare(previous.asOf, summary.asOf) > 0 ? previous : summary,
        );
        client.setQueryData<Notification[]>(receiptKey, previous => {
          const merged = new Map((previous ?? []).map(n => [n.id, n]));
          for (const n of result.items) {
            const old = merged.get(n.id);
            if (!old || BigInt(n.version) >= BigInt(old.version)) merged.set(n.id, n);
          }
          return [...merged.values()];
        });
        if (live) setIssues(previous => ({ ...previous, [pageKey]: "" }));
        latest.current.changed();
      })
      .catch(() => {
        if (live && latest.current.current())
          setIssues(previous => ({
            ...previous,
            [pageKey]: "Bildirimlerin okundu durumu doğrulanamadı. Yeniden işaretlemeyi seçebilirsin.",
          }));
      });
    return () => {
      live = false;
    };
  }, [session, owner, epoch, page, pageKey, attempt, client, receiptKey]);
  return {
    issue: issues[pageKey] ?? "",
    items: page?.items.map(n => confirmedRead(n, receipts.data)) ?? [],
    retry() {
      setIssues(previous => ({ ...previous, [pageKey]: "" }));
      const pending = requests.current.get(pageKey);
      if (pending) {
        pending.promise = undefined;
        pending.applied = false;
      }
      setAttempt(value => value + 1);
    },
  };
}
