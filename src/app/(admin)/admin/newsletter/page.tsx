import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Users, Mail, Send, TrendingUp, CalendarClock, Lightbulb, FileEdit, MousePointerClick, AlertTriangle } from "lucide-react";
import { createServiceClient } from "@/lib/supabase/service";
import { Button } from "@/components/ui/button";
import { IdeaInbox } from "@/components/admin/IdeaInbox";
import { formatCentralDateTime, CENTRAL_TIMEZONE_LABEL } from "@/lib/time/central";

export const metadata: Metadata = {
  title: "Newsletter — Admin",
  robots: { index: false, follow: false },
};

type IssueRow = {
  id: string;
  title: string;
  subject: string;
  status: string;
  sent_at: string | null;
  scheduled_for: string | null;
  sent_count: number;
};

type DraftRow = {
  id: string;
  title: string;
  subject: string;
  status: string;
  updated_at: string;
};

type StatRow = {
  issue_id: string;
  title: string;
  sent_at: string | null;
  sent_count: number;
  unique_opens: number;
  unique_clicks: number;
};

type IdeaRow = { id: string; body: string; created_at: string };

type TopLinkRow = { url: string; click_count: number; issue_id: string };
type AggregatedLink = { url: string; totalClicks: number; issuesCount: number };

// A server component renders once per request, so reading the clock is fine;
// it sits outside the component because react-hooks/purity flags Date.now()
// in a component body.
function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

export default async function NewsletterDashboardPage() {
  const supabase = createServiceClient();

  const { count: subscriberCount } = await supabase
    .from("newsletter_subscribers")
    .select("*", { count: "exact", head: true })
    .is("unsubscribed_at", null);

  const thirtyDaysAgo = isoDaysAgo(30);
  const { count: newThisMonth } = await supabase
    .from("newsletter_subscribers")
    .select("*", { count: "exact", head: true })
    .gte("subscribed_at", thirtyDaysAgo)
    .is("unsubscribed_at", null);

  const { count: scheduledCount } = await supabase
    .from("newsletter_issues")
    .select("*", { count: "exact", head: true })
    .eq("status", "scheduled");

  const { data: scheduledRaw } = await supabase
    .from("newsletter_issues")
    .select("id, title, subject, status, sent_at, scheduled_for, sent_count")
    .eq("status", "scheduled")
    .order("scheduled_for", { ascending: true })
    .limit(5);
  const scheduled = (scheduledRaw ?? []) as IssueRow[];

  const { data: draftsRaw } = await supabase
    .from("newsletter_issues")
    .select("id, title, subject, status, updated_at")
    .or("status.eq.draft,status.eq.pending_approval")
    .order("updated_at", { ascending: false })
    .limit(5);
  const drafts = (draftsRaw ?? []) as DraftRow[];

  const { data: recentRaw } = await supabase
    .from("newsletter_issue_stats")
    .select("issue_id, title, sent_at, sent_count, unique_opens, unique_clicks")
    .not("sent_at", "is", null)
    .order("sent_at", { ascending: false })
    .limit(5);
  const recent = (recentRaw ?? []) as StatRow[];

  const { data: topLinksRaw } = await supabase
    .from("newsletter_top_links")
    .select("url, click_count, issue_id");
  const topLinks = aggregateTopLinks((topLinksRaw ?? []) as TopLinkRow[]);

  const { data: ideasRaw } = await supabase
    .from("newsletter_ideas")
    .select("id, body, created_at")
    .is("used_in_issue_id", null)
    .order("created_at", { ascending: false })
    .limit(20);
  const ideas = (ideasRaw ?? []) as IdeaRow[];

  // Self-diagnosing tracking health: if issues have been sent but not a single
  // engagement event has ever been recorded, the Resend webhook is almost
  // certainly not wired — otherwise opens/clicks silently read 0 forever.
  // (`delivered` events arrive within seconds of a send, so a persistent 0 is
  // a real signal, not just a freshly-sent issue that hasn't landed yet.)
  const { count: eventCount } = await supabase
    .from("newsletter_events")
    .select("*", { count: "exact", head: true });
  const trackingLikelyBroken = recent.length > 0 && (eventCount ?? 0) === 0;

  const stats = [
    {
      label: "Active subscribers",
      value: subscriberCount ?? 0,
      icon: Users,
      href: "/admin/newsletter/subscribers",
      color: "text-blue-600",
      bg: "bg-blue-50",
    },
    {
      label: "New (30 days)",
      value: newThisMonth ?? 0,
      icon: TrendingUp,
      href: "/admin/newsletter/subscribers",
      color: "text-green-600",
      bg: "bg-green-50",
    },
    {
      label: "Scheduled",
      value: scheduledCount ?? 0,
      icon: CalendarClock,
      href: "/admin/newsletter/issues",
      color: "text-amber-600",
      bg: "bg-amber-50",
    },
    {
      label: "Total sent",
      value: recent.reduce((sum, r) => sum + r.sent_count, 0),
      icon: Send,
      href: "/admin/newsletter/issues",
      color: "text-brand-600",
      bg: "bg-brand-50",
    },
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-neutral-900">Newsletter</h1>
          <p className="text-sm text-neutral-500 mt-1">Weekly emails to your subscribers — plan, draft, schedule.</p>
        </div>
        <Button asChild>
          <Link href="/admin/newsletter/issues/new">
            <Plus className="h-4 w-4" /> New issue
          </Link>
        </Button>
      </div>

      {trackingLikelyBroken && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-semibold text-amber-900">Open &amp; click tracking isn&apos;t recording.</p>
            <p className="mt-1 text-amber-800">
              Newsletters are sending, but no engagement events have been received — so opens and clicks will
              keep showing 0. In your Resend dashboard, add a webhook pointing to{" "}
              <code className="text-xs bg-amber-100 px-1 py-0.5 rounded">/api/webhooks/resend</code> for the
              delivered / opened / clicked / bounced / complained events, make sure{" "}
              <code className="text-xs bg-amber-100 px-1 py-0.5 rounded">RESEND_WEBHOOK_SECRET</code> matches, and
              enable open &amp; click tracking on your sending domain.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Link
              key={stat.label}
              href={stat.href}
              className="bg-white rounded-xl border border-neutral-200 p-5 hover:border-brand-200 transition-colors"
            >
              <div className={`w-9 h-9 rounded-lg ${stat.bg} flex items-center justify-center mb-3`}>
                <Icon className={`h-5 w-5 ${stat.color}`} />
              </div>
              <p className="text-2xl font-bold text-neutral-900">{stat.value}</p>
              <p className="text-sm text-neutral-500 mt-0.5">{stat.label}</p>
            </Link>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl border border-neutral-200">
          <div className="px-6 py-4 border-b border-neutral-100 flex items-center justify-between">
            <h2 className="font-semibold text-neutral-900 flex items-center gap-2">
              <FileEdit className="h-4 w-4 text-neutral-500" />
              Drafts in progress
            </h2>
            <Link href="/admin/newsletter/issues" className="text-sm text-brand-700 font-medium hover:text-brand-800">
              View all →
            </Link>
          </div>
          {drafts.length === 0 ? (
            <div className="px-6 py-8 text-sm text-neutral-400 text-center">
              No drafts yet. <Link href="/admin/newsletter/issues/new" className="text-brand-700 hover:underline">Start one →</Link>
            </div>
          ) : (
            <div className="divide-y divide-neutral-100">
              {drafts.map((issue) => (
                <Link
                  key={issue.id}
                  href={`/admin/newsletter/issues/${issue.id}`}
                  className="block px-6 py-4 hover:bg-neutral-50 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    {issue.status === "pending_approval" && (
                      <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700">
                        Pending
                      </span>
                    )}
                    <p className="text-sm font-medium text-neutral-900 truncate">
                      {issue.title || issue.subject || "(untitled)"}
                    </p>
                  </div>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Updated {formatCentralDateTime(issue.updated_at)}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-neutral-200">
          <div className="px-6 py-4 border-b border-neutral-100 flex items-center justify-between">
            <h2 className="font-semibold text-neutral-900 flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-amber-500" />
              Scheduled
            </h2>
            <Link href="/admin/newsletter/issues" className="text-sm text-brand-700 font-medium hover:text-brand-800">
              View all →
            </Link>
          </div>
          {scheduled.length === 0 ? (
            <div className="px-6 py-8 text-sm text-neutral-400 text-center">Nothing scheduled.</div>
          ) : (
            <div className="divide-y divide-neutral-100">
              {scheduled.map((issue) => (
                <Link
                  key={issue.id}
                  href={`/admin/newsletter/issues/${issue.id}`}
                  className="block px-6 py-4 hover:bg-neutral-50 transition-colors"
                >
                  <p className="text-sm font-medium text-neutral-900 truncate">{issue.title || issue.subject}</p>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    {issue.scheduled_for
                      ? `${formatCentralDateTime(issue.scheduled_for)} ${CENTRAL_TIMEZONE_LABEL}`
                      : "—"}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-neutral-200">
          <div className="px-6 py-4 border-b border-neutral-100 flex items-center justify-between">
            <h2 className="font-semibold text-neutral-900 flex items-center gap-2">
              <Mail className="h-4 w-4 text-brand-600" />
              Recently sent
            </h2>
            <Link href="/admin/newsletter/issues" className="text-sm text-brand-700 font-medium hover:text-brand-800">
              View all →
            </Link>
          </div>
          {recent.length === 0 ? (
            <div className="px-6 py-8 text-sm text-neutral-400 text-center">No newsletters sent yet.</div>
          ) : (
            <div className="divide-y divide-neutral-100">
              {recent.map((row) => {
                const openRate = row.sent_count > 0
                  ? Math.round((row.unique_opens / row.sent_count) * 100)
                  : 0;
                const clickRate = row.sent_count > 0
                  ? Math.round((row.unique_clicks / row.sent_count) * 100)
                  : 0;
                return (
                  <Link
                    key={row.issue_id}
                    href={`/admin/newsletter/issues/${row.issue_id}`}
                    className="block px-6 py-4 hover:bg-neutral-50 transition-colors"
                  >
                    <p className="text-sm font-medium text-neutral-900 truncate">{row.title}</p>
                    <div className="flex items-center gap-4 text-xs text-neutral-500 mt-1">
                      <span>{row.sent_count} sent</span>
                      <span>·</span>
                      <span>{openRate}% opens</span>
                      <span>·</span>
                      <span>{clickRate}% clicks</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-neutral-200">
        <div className="px-6 py-4 border-b border-neutral-100">
          <h2 className="font-semibold text-neutral-900 flex items-center gap-2">
            <MousePointerClick className="h-4 w-4 text-blue-600" />
            Top clicked links
          </h2>
          <p className="text-xs text-neutral-500 mt-1">Most-clicked URLs across all your sent newsletters.</p>
        </div>
        {topLinks.length === 0 ? (
          <div className="px-6 py-8 text-sm text-neutral-400 text-center">
            No click data yet — once subscribers start clicking, top URLs will appear here.
          </div>
        ) : (
          <div className="divide-y divide-neutral-100">
            {topLinks.map((link) => (
              <a
                key={link.url}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block px-6 py-3 hover:bg-neutral-50 transition-colors"
              >
                <p className="text-sm font-medium text-neutral-900 truncate" title={link.url}>
                  {truncateUrl(link.url, 70)}
                </p>
                <div className="flex items-center gap-3 text-xs text-neutral-500 mt-0.5">
                  <span>{link.totalClicks} click{link.totalClicks !== 1 ? "s" : ""}</span>
                  <span>·</span>
                  <span>across {link.issuesCount} issue{link.issuesCount !== 1 ? "s" : ""}</span>
                </div>
              </a>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white rounded-xl border border-neutral-200">
        <div className="px-6 py-4 border-b border-neutral-100">
          <h2 className="font-semibold text-neutral-900 flex items-center gap-2">
            <Lightbulb className="h-4 w-4 text-yellow-500" />
            Idea inbox
          </h2>
          <p className="text-xs text-neutral-500 mt-1">Capture rough notes here. Nothing is sent automatically.</p>
        </div>
        <div className="px-6 py-5">
          <IdeaInbox ideas={ideas} />
        </div>
      </div>
    </div>
  );
}

function aggregateTopLinks(rows: TopLinkRow[]): AggregatedLink[] {
  const map = new Map<string, { totalClicks: number; issueIds: Set<string> }>();
  for (const row of rows) {
    const entry = map.get(row.url) ?? { totalClicks: 0, issueIds: new Set<string>() };
    entry.totalClicks += row.click_count;
    entry.issueIds.add(row.issue_id);
    map.set(row.url, entry);
  }
  return Array.from(map.entries())
    .map(([url, v]) => ({ url, totalClicks: v.totalClicks, issuesCount: v.issueIds.size }))
    .sort((a, b) => b.totalClicks - a.totalClicks)
    .slice(0, 5);
}

function truncateUrl(url: string, max: number): string {
  if (url.length <= max) return url;
  return url.slice(0, max - 1) + "…";
}
