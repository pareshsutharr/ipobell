import Link from "next/link";

import { Badge, Card, EmptyState, ErrorBanner, PageHeader } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { readSignup, signupError, type SignupRow } from "@/lib/signup-profile";
import { supabaseServer } from "@/lib/supabase/server";

export const metadata = { title: "Sign-ups" };
export const dynamic = "force-dynamic";

const TABS = [
  { key: "business", label: "Business owners" },
  { key: "investor", label: "Investors" },
] as const;

export default async function SignupsPage({ searchParams }: PageProps<"/signups">) {
  const sp = await searchParams;
  const tab = sp.who === "investor" ? "investor" : "business";
  const supabase = await supabaseServer();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name, email, phone, company_name, city, role, is_anonymous, onboarding, onboarded_at")
    .not("onboarded_at", "is", null)
    .order("onboarded_at", { ascending: false })
    .limit(500);
  const all = ((data ?? []) as Record<string, unknown>[]).map(readSignup);
  const rows = all.filter((r) => (tab === "business" ? r.business : r.investor));
  const count = { business: all.filter((r) => r.business).length, investor: all.filter((r) => r.investor).length };

  return (
    <>
      <PageHeader title="Sign-ups" subtitle="What people told us in the app's sign-up questions: their role, company, sector, revenue range and IPO plans, or how they invest. Newest first." />
      <ErrorBanner message={error ? signupError(error.message) : null} />
      <div className="flex gap-2 mb-4">
        {TABS.map((t) => (
          <Link key={t.key} href={`/signups?who=${t.key}` as never} className={`h-9 px-4 inline-flex items-center rounded-[10px] text-[13px] border ${tab === t.key ? "bg-navy text-white border-navy" : "bg-white text-ink-2 border-line-strong hover:border-ink-3"}`}>
            {t.label} · {count[t.key]}
          </Link>
        ))}
      </div>
      <p className="text-ink-3 text-[13px] mb-4">
        {tab === "business"
          ? "Call only the people marked “Asked for a call”: they ticked the box and are also in Leads. The others shared these details to use the app, not to be contacted."
          : "Investors are not asked for contact details here. Use this to see who the app is reaching."}
      </p>
      <Card padded={false}>
        {rows.length === 0 ? (
          <EmptyState title="No answers yet" message="Rows appear here when someone answers the sign-up questions in the app." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-left text-ink-3 border-b border-line">
                  {(tab === "business" ? ["Person", "Company", "Role", "Sector", "Revenue", "IPO plan", "Contact", "Answered"] : ["Person", "Experience", "Follows", "Wants", "Answered"]).map((h) => (
                    <th key={h} className="px-4 py-3 font-medium whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">{rows.map((r) => (tab === "business" ? <BusinessRow key={r.id} r={r} /> : <InvestorRow key={r.id} r={r} />))}</tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}

const dash = <span className="text-ink-3">—</span>;

function Person({ r }: { r: SignupRow }) {
  return (
    <td className="px-4 py-3 align-top">
      <p className="font-medium">{r.name ?? (r.isGuest ? "Guest" : "No name")}</p>
      <p className="text-ink-3 text-[12px] break-all">{r.email ?? (r.isGuest ? "guest account" : "")}</p>
    </td>
  );
}

function BusinessRow({ r }: { r: SignupRow }) {
  const b = r.business!;
  return (
    <tr>
      <Person r={r} />
      <td className="px-4 py-3 align-top">
        <p>{r.company ?? dash}</p>
        {r.city ? <p className="text-ink-3 text-[12px]">{r.city}</p> : null}
      </td>
      <td className="px-4 py-3 align-top">{b.role ?? dash}</td>
      <td className="px-4 py-3 align-top">{b.sector ?? dash}</td>
      <td className="px-4 py-3 align-top whitespace-nowrap">{b.revenue ?? dash}</td>
      <td className="px-4 py-3 align-top whitespace-nowrap">{b.timeline ?? dash}</td>
      <td className="px-4 py-3 align-top whitespace-nowrap">
        {r.phone ? <a href={`tel:${r.phone}`} className="hover:underline">{r.phone}</a> : dash}
        {b.wantsCall ? (
          <div className="mt-1">
            <Badge tone="green">Asked for a call</Badge>
          </div>
        ) : null}
      </td>
      <td className="px-4 py-3 align-top whitespace-nowrap text-ink-3">{r.answeredAt ? dateTime(r.answeredAt) : ""}</td>
    </tr>
  );
}

function InvestorRow({ r }: { r: SignupRow }) {
  const i = r.investor!;
  return (
    <tr>
      <Person r={r} />
      <td className="px-4 py-3 align-top">{i.experience ?? dash}</td>
      <td className="px-4 py-3 align-top">{i.boards ?? dash}</td>
      <td className="px-4 py-3 align-top">{i.interests.length ? i.interests.join(", ") : dash}</td>
      <td className="px-4 py-3 align-top whitespace-nowrap text-ink-3">{r.answeredAt ? dateTime(r.answeredAt) : ""}</td>
    </tr>
  );
}
