"use client";

import { useEffect, useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlarmClock,
  CalendarDays,
  ChartNoAxesCombined,
  CircleDot,
  Folder,
  Inbox,
  ListTodo,
  LayoutGrid,
  NotebookPen,
  Repeat,
  Shapes,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { useSession } from "../../features/auth/provider";
import { resourceApi } from "../../features/collections/queries";
import { readResource } from "../../features/collections/model";
import { readPage } from "../../features/tasks/model";
import { ApiError } from "../../lib/api/errors";
import { queryKeys } from "../../lib/api/query-client";
import { readGlance } from "../../features/planning/glance";
import { useDisplayPreferences } from "../../features/workspace/queries";
import { localToday } from "../../features/preferences/model";

type NavCounts = { plan?: number; tasks?: number; pools?: number; projects?: number };

function useSidebarCounts(): NavCounts {
  const { session, state } = useSession();
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 768px)");
    let deferred = false;
    let idle: number | undefined;
    const update = () => setEnabled(deferred && desktop.matches);
    // İlk ekranın okuma bütçesi korunur; sayaçlar en erken 30 saniye sonra (bootstrap-performance 10+ sn izler) boşta okunur.
    const timer = window.setTimeout(() => {
      const ready = () => {
        deferred = true;
        update();
      };
      if (window.requestIdleCallback) idle = window.requestIdleCallback(ready);
      else ready();
    }, 30_000);
    desktop.addEventListener("change", update);
    return () => {
      window.clearTimeout(timer);
      if (idle !== undefined) window.cancelIdleCallback(idle);
      desktop.removeEventListener("change", update);
    };
  }, []);
  const options = { enabled, staleTime: 5 * 60_000, refetchOnWindowFocus: false, networkMode: "always" as const };
  // Ana görevler hariç tutulur; total yalnız açık alt görevleri ve tekil görevleri sayar.
  const taskQuery = {
    offset: 0,
    limit: 1,
    includeCompleted: false,
    includeArchived: false,
    excludeRecurring: true,
    excludeParents: true,
  };
  const tasks = useQuery({
    ...options,
    queryKey: queryKeys.resource(state.user!.id, "tasks", taskQuery),
    queryFn: async ({ signal }) => readPage(await session.api.read("/api/tasks", { query: taskQuery, signal })),
  });
  const resourceQuery = { offset: 0, limit: 1, includeArchived: false };
  const resourceCount = (kind: "pools" | "projects", label: string) => ({
    ...options,
    queryKey: queryKeys.resource(state.user!.id, "collections", { kind, ...resourceQuery }),
    queryFn: async ({ signal }: { signal: AbortSignal }) => {
      // useResources/readResourcePage sabit 25 kayıt bekliyor; sayaç yalnız bir kayıt ister.
      const page = await resourceApi.list(session.api, kind, resourceQuery, signal);
      if (
        !page ||
        Number(page.offset) !== 0 ||
        Number(page.limit) !== 1 ||
        !Array.isArray(page.items) ||
        page.items.length > 1 ||
        page.total == null ||
        !/^\d+$/.test(String(page.total)) ||
        !Number.isSafeInteger(Number(page.total)) ||
        Number(page.total) < page.items.length
      )
        throw new ApiError("protocol", `${label} sayısı eksik veya geçersiz.`);
      page.items.forEach(readResource);
      return { total: Number(page.total) };
    },
  });
  const pools = useQuery(resourceCount("pools", "Havuz"));
  const projects = useQuery(resourceCount("projects", "Proje"));
  // Gün Planlama sayacı bugünün açık plan öğeleri; planlama sayfasının gün özetiyle aynı önbelleği paylaşır.
  const zone = useDisplayPreferences().data?.values.timeZoneId;
  const today = zone ? localToday(zone) : "";
  const plan = useQuery({
    ...options,
    enabled: enabled && !!today,
    queryKey: queryKeys.resource(state.user!.id, "plan-glance", { date: today }),
    queryFn: async ({ signal }) =>
      readGlance(await session.api.read("/api/daily-plans/{date}/glance", { path: { date: today }, signal }), today),
  });
  return {
    plan: enabled ? Number(plan.data?.openItemCount) || undefined : undefined,
    tasks: enabled ? Number(tasks.data?.total) || undefined : undefined,
    pools: enabled ? pools.data?.total : undefined,
    projects: enabled ? projects.data?.total : undefined,
  };
}

/** Sayaç taşıyan menü öğeleri ve ekran okuyucu açıklamaları. */
const countOf: Record<string, { key: keyof NavCounts; noun: string }> = {
  "/planning": { key: "plan", noun: "açık plan öğesi" },
  "/tasks": { key: "tasks", noun: "açık görev" },
  "/pool": { key: "pools", noun: "havuz" },
  "/projects": { key: "projects", noun: "aktif proje" },
};

// Biten görevler yan menüde yok, Görevler başlığından açılıyor.
type Group = "main" | "organize" | "soon";
export const destinations: { path: string; label: string; icon: LucideIcon; group: Group }[] = [
  { path: "/planning", label: "Gün Planlama", icon: Sun, group: "main" },
  { path: "/tasks", label: "Görevler", icon: ListTodo, group: "main" },
  { path: "/calendar", label: "Takvim", icon: CalendarDays, group: "main" },
  { path: "/focus", label: "Pomodoro", icon: CircleDot, group: "main" },
  { path: "/matrix", label: "Eisenhower Matrisi", icon: LayoutGrid, group: "main" },
  { path: "/pool", label: "Havuz", icon: Inbox, group: "organize" },
  { path: "/projects", label: "Projeler", icon: Folder, group: "organize" },
  { path: "/categories", label: "Kategoriler", icon: Shapes, group: "organize" },
  { path: "/notes", label: "Notlar", icon: NotebookPen, group: "organize" },
  { path: "/recurrences", label: "Rutin", icon: Repeat, group: "organize" },
  { path: "/analytics", label: "Analiz", icon: ChartNoAxesCombined, group: "organize" },
  { path: "/reminders", label: "Hatırlatmalar", icon: AlarmClock, group: "organize" },
];

function Links({
  links,
  onNavigate,
  soonId,
  counts,
}: {
  links: typeof destinations;
  onNavigate?: () => void;
  soonId?: string;
  counts?: NavCounts;
}) {
  const pathname = usePathname();
  const countId = useId();
  return links.map(({ path, label, icon: Icon, group }) => {
    const counted = countOf[path];
    const count = counted ? counts?.[counted.key] : undefined;
    const descriptionId = count !== undefined && count > 0 ? `${countId}-${path.slice(1)}` : undefined;
    return (
      <Link
        key={path}
        href={path}
        prefetch={false}
        onClick={onNavigate}
        aria-current={
          pathname === path || (["/analytics", "/reminders"].includes(path) && pathname.startsWith(path + "/"))
            ? "page"
            : undefined
        }
        className={group === "soon" ? "soon" : undefined}
        aria-describedby={[group === "soon" ? soonId : undefined, descriptionId].filter(Boolean).join(" ") || undefined}
      >
        <Icon size={18} aria-hidden="true" />
        <span>{label}</span>
        {descriptionId && (
          <>
            <span className="sidebar-link-count" aria-hidden="true">
              {count}
            </span>
            <span className="sr-only" id={descriptionId} aria-hidden="true">
              {count} {counted?.noun}
            </span>
          </>
        )}
        {group === "soon" && (
          <span className="soon-badge" aria-hidden="true">
            Yakında
          </span>
        )}
      </Link>
    );
  });
}

function SidebarNavigation({ onNavigate }: { onNavigate?: () => void }) {
  const counts = useSidebarCounts();
  return <NavigationContent subset="all" counts={counts} onNavigate={onNavigate} />;
}

export function NavigationLinks({
  subset = "all",
  onNavigate,
}: {
  subset?: "all" | "primary" | "more";
  onNavigate?: () => void;
}) {
  if (subset === "all") return <SidebarNavigation onNavigate={onNavigate} />;
  return <NavigationContent subset={subset} onNavigate={onNavigate} />;
}

/** primary mobil çubuk, more ek panel, all ise masaüstü menüsü için. */
function NavigationContent({
  subset,
  onNavigate,
  counts,
}: {
  subset: "all" | "primary" | "more";
  onNavigate?: () => void;
  counts?: NavCounts;
}) {
  const soonId = useId();
  const of = (group: Group) => destinations.filter(d => d.group === group);
  // Mobil alt çubuk: Gün Planlama, Görevler, Takvim, Notlar. Pomodoro ve Matris "Daha fazla" içinde.
  const bar = ["/planning", "/tasks", "/calendar", "/notes"];
  const inBar = (x: { path: string }) => bar.includes(x.path);
  if (subset === "primary")
    return <Links links={bar.map(path => destinations.find(d => d.path === path)!)} onNavigate={onNavigate} />;
  return (
    <>
      {subset === "all" && <Links links={of("main")} onNavigate={onNavigate} counts={counts} />}
      {subset === "more" && <Links links={of("main").filter(x => !inBar(x))} onNavigate={onNavigate} />}
      <hr className="nav-divider" />
      <Links
        links={of("organize").filter(x => subset === "all" || !inBar(x))}
        onNavigate={onNavigate}
        counts={counts}
      />
      {of("soon").length > 0 && (
        <p className="nav-group-label" id={soonId}>
          Yakında
        </p>
      )}
      <Links links={of("soon")} onNavigate={onNavigate} soonId={soonId} />
    </>
  );
}
