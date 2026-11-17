// node --test supabase/tests/registrar-drivers.test.ts
// Registrar drivers against made-up replies. No network is used: fetch is replaced for each test.
// The PAN below is not a real one (the 0000 serial is never issued).
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import {
  AUTO_DRIVERS, SWITCHED_DRIVERS, checkAllotment, isAutomatic, isKfintechIssueId, kfintechNoRecord, matchIssue, parseBigshare, parseKfintech, parseMufg, safeErrorMessage,
} from "../functions/_shared/registrars.ts";

const PAN = "AAAPZ0000A";
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string;
}

/** Replace fetch. `route` returns the reply for a URL, or throws. Every call is recorded. */
function stubFetch(route: (url: string, call: Call) => Response | Promise<Response>): Call[] {
  const calls: Call[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries((init.headers ?? {}) as Record<string, string>)) headers[k.toLowerCase()] = v;
    const call = { url, method: init.method ?? "GET", headers, body: typeof init.body === "string" ? init.body : "" };
    calls.push(call);
    return await route(url, call);
  }) as typeof fetch;
  return calls;
}
const jsonReply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const JIO = { id: "78061126051", name: "Jio Platforms" };

// ---------------------------------------------------------------------------------------------------------
// Matching an IPO to the registrar's list
// ---------------------------------------------------------------------------------------------------------
test("matchIssue: the same name once noise words are removed is a match", () => {
  const list = [{ id: "1", name: "Alpha Tools Limited - IPO" }, { id: "2", name: "Beta Foods Ltd" }];
  assert.deepEqual(matchIssue("Alpha Tools", list), { kind: "match", issue: list[0], exact: true });
  assert.deepEqual(matchIssue("Beta Foods Limited", list), { kind: "match", issue: list[1], exact: true });
});

test("matchIssue: a clear leader is a match, a weak overlap is not", () => {
  const list = [{ id: "1", name: "Alpha Tools and Dies Limited" }, { id: "2", name: "Gamma Chemicals Limited" }];
  const m = matchIssue("Alpha Tools Dies", list);
  assert.equal(m.kind, "match");
  assert.equal(matchIssue("Zeta Power", list).kind, "none");
  assert.equal(matchIssue("", list).kind, "none");
  assert.equal(matchIssue("Alpha Tools", []).kind, "none");
});

test("matchIssue: two issues that look alike are ambiguous, so no PAN is sent", () => {
  const twins = [{ id: "1", name: "Alpha Tools Limited" }, { id: "2", name: "Alpha Tools Ltd - IPO" }];
  assert.equal(matchIssue("Alpha Tools", twins).kind, "ambiguous");
  const close = [{ id: "1", name: "Alpha Tools Engineering Works" }, { id: "2", name: "Alpha Tools Engineering Systems" }];
  assert.equal(matchIssue("Alpha Tools Engineering", close).kind, "ambiguous");
  // the same issue listed twice is still one issue
  assert.equal(matchIssue("Alpha Tools", [{ id: "1", name: "Alpha Tools Limited" }, { id: "1", name: "Alpha Tools Ltd" }]).kind, "match");
});

// ---------------------------------------------------------------------------------------------------------
// KFintech
// ---------------------------------------------------------------------------------------------------------
test("KFintech: reads allotted, not allotted and no application", () => {
  assert.deepEqual(pick(parseKfintech({ data: [{ All_Shares: "40", App_Shares: "120" }] })), { status: "allotted", sharesAllotted: 40, sharesApplied: 120 });
  assert.deepEqual(pick(parseKfintech({ data: [{ All_Shares: 0, App_Shares: 120 }] })), { status: "not_allotted", sharesAllotted: 0, sharesApplied: 120 });
  assert.deepEqual(pick(parseKfintech({ data: [{ All_Shares: "1,200", App_Shares: "1,200" }, { All_Shares: "0", App_Shares: "600" }] })), { status: "allotted", sharesAllotted: 1200, sharesApplied: 1800 });
  assert.equal(parseKfintech({ data: [] }).status, "not_applied");
  assert.equal(parseKfintech({ data: [{ message: "No record found" }] }).status, "not_applied");
});

test("KFintech: an answer that cannot be read is never turned into a status", () => {
  for (const bad of [null, "text", {}, { data: "x" }, { data: [null] }, { data: [{ something: "else" }] }, { data: [{ All_Shares: "abc", App_Shares: "10" }] }, { data: [{ All_Shares: "-5", App_Shares: "10" }] }, { data: [{ All_Shares: "1.5", App_Shares: "10" }] }]) {
    assert.throws(() => parseKfintech(bad), /KFintech/, JSON.stringify(bad));
  }
});

test("KFintech: stays manual and makes no request while it is switched off", async () => {
  const calls = stubFetch(() => jsonReply({}));
  const r = await checkAllotment("kfintech", "Jio Platforms", PAN, { name: "KFin Technologies", status_page: "https://example.test/status" }, { issue: JIO });
  assert.equal(r.status, "manual");
  assert.equal(r.manualUrl, "https://example.test/status");
  assert.equal(calls.length, 0);
  assert.ok(SWITCHED_DRIVERS.has("kfintech") && !AUTO_DRIVERS.has("kfintech"));
  assert.equal(isAutomatic("kfintech"), false);
  assert.equal(isAutomatic("kfintech", true), true);
  assert.equal(isAutomatic("mufg"), true);
  assert.equal(isAutomatic("maashitla", true), false);
});

test("KFintech: an IPO without a stored issue id stays manual; the issue list is never fetched and no PAN is sent", async () => {
  const calls = stubFetch(() => jsonReply({ data: [] }));
  for (const issue of [undefined, null, { id: "", name: "x" }, { id: "has space", name: "x" }, { id: "1/../2", name: "x" }, { id: "x".repeat(41), name: "x" }]) {
    const r = await checkAllotment("kfintech", "Jio Platforms", PAN, { name: "KFin Technologies", status_page: "https://example.test/status" }, { switchedOn: true, issue });
    assert.equal(r.status, "manual", JSON.stringify(issue));
    assert.equal(r.manualUrl, "https://example.test/status");
  }
  assert.equal(calls.length, 0);
  assert.equal(isKfintechIssueId("78061126051"), true);
  assert.equal(isKfintechIssueId(78061126051), false);
});

test("KFintech: one plain request with the stored issue id; the PAN is in a header, with this app's own User-Agent and no Origin or Referer", async () => {
  const calls = stubFetch(() => jsonReply({ data: [{ All_Shares: "12", App_Shares: "12" }] }));
  const r = await checkAllotment("kfintech", "Jio Platforms", PAN, null, { switchedOn: true, issue: JIO });
  assert.deepEqual(pick(r), { status: "allotted", sharesAllotted: 12, sharesApplied: 12 });
  assert.equal(calls.length, 1);
  const lookup = calls[0];
  assert.equal(lookup.url, "https://0uz601ms56.execute-api.ap-south-1.amazonaws.com/prod/api/query?type=pan");
  assert.equal(lookup.method, "GET");
  assert.equal(lookup.headers.reqparam, PAN);
  assert.equal(lookup.headers.client_id, "78061126051");
  assert.equal(lookup.headers.accept, "application/json");
  assert.match(lookup.headers["user-agent"], /^BeIPOReady\//);
  assert.doesNotMatch(lookup.headers["user-agent"], /Mozilla|Chrome|Safari|Firefox/);
  assert.equal(lookup.headers.origin, undefined);
  assert.equal(lookup.headers.referer, undefined);
  assert.ok(!lookup.url.includes(PAN) && !lookup.body.includes(PAN));
  assert.ok(!JSON.stringify(r).includes(PAN));
});

test("KFintech: applied but not allotted, and no application for this PAN", async () => {
  stubFetch(() => jsonReply({ data: [{ All_Shares: "0", App_Shares: "40" }] }));
  assert.deepEqual(pick(await checkAllotment("kfintech", "Jio Platforms", PAN, null, { switchedOn: true, issue: JIO })), { status: "not_allotted", sharesAllotted: 0, sharesApplied: 40 });
  stubFetch(() => jsonReply({ data: [] }));
  assert.equal((await checkAllotment("kfintech", "Jio Platforms", PAN, null, { switchedOn: true, issue: JIO })).status, "not_applied");
});

test("KFintech: 404 with its own 'Record Not Found' is 'no application'; any other 404 is 'could not check'", async () => {
  // what the live service answered on 17 Nov 2026 for a PAN with no application
  stubFetch(() => new Response('{"error":"Record Not Found"}', { status: 404, headers: { "content-type": "application/json" } }));
  const none = await checkAllotment("kfintech", "Jio Platforms", PAN, null, { switchedOn: true, issue: JIO });
  assert.equal(none.status, "not_applied");
  assert.equal(none.message, "No application found for this PAN");
  for (const body of ['{"message":"Not Found"}', '{"error":"Record Not Found","data":[{"All_Shares":"5"}]}', '{"error":"Invalid client"}', "<html>404</html>", "", '["Record Not Found"]', '{"error":"' + "Record Not Found ".repeat(60) + '"}']) {
    stubFetch(() => new Response(body, { status: 404 }));
    assert.equal((await checkAllotment("kfintech", "Jio Platforms", PAN, null, { switchedOn: true, issue: JIO })).status, "error", body.slice(0, 40));
  }
  assert.equal(kfintechNoRecord('{"error":"record not found."}'), true);
  assert.equal(kfintechNoRecord('{"error":"Record Not Found"}'), true);
});

test("KFintech: malformed reply, refusal, outage and timeout are all 'could not check', never 'not allotted'", async () => {
  const cases: [string, () => Response | Promise<Response>][] = [
    ["malformed JSON", () => new Response("<html>oops</html>", { status: 200 })],
    ["unexpected shape", () => jsonReply({ result: "ok" })],
    ["refused (403)", () => new Response(`denied for ${PAN}`, { status: 403 })],
    ["not found, not KFintech's own answer (404)", () => new Response(`no route for ${PAN}`, { status: 404 })],
    ["unavailable (503)", () => new Response("down", { status: 503 })],
    ["timeout", () => { throw Object.assign(new Error("The operation was aborted"), { name: "AbortError" }); }],
    ["network error", () => { throw new TypeError(`fetch failed for header reqparam ${PAN}`); }],
  ];
  for (const [name, reply] of cases) {
    stubFetch(() => reply());
    const r = await checkAllotment("kfintech", "Jio Platforms", PAN, { name: "KFin", website: "https://example.test" }, { switchedOn: true, issue: JIO });
    assert.equal(r.status, "error", name);
    assert.equal(r.sharesAllotted, null, name);
    assert.equal(r.manualUrl, "https://example.test", name);
    assert.ok(!r.message.includes(PAN), `${name}: ${r.message}`);
    assert.ok(r.message.length <= 160, name);
  }
});

// ---------------------------------------------------------------------------------------------------------
// MUFG Intime (existing driver)
// ---------------------------------------------------------------------------------------------------------
const mufgList = "<NewDataSet><Table><company_id>11968</company_id><companyname>Alpha Tools Limited - IPO</companyname></Table><Table><company_id>11969</company_id><companyname>Gamma Chemicals Limited</companyname></Table></NewDataSet>";
function mufgRoute(searchXml: string) {
  return (url: string) => jsonReply({ d: url.endsWith("GetDetails") ? mufgList : url.endsWith("generateToken") ? "tok-1" : searchXml });
}

test("MUFG: allotted, with shares, refund and application number", async () => {
  const calls = stubFetch(mufgRoute("<NewDataSet><Table><ALLOT>120</ALLOT><SHARES>240</SHARES><RFNDAMT>1500.50</RFNDAMT><PEMNDG>Retail</PEMNDG><RFNDNO>APP1</RFNDNO></Table></NewDataSet>"));
  const r = await checkAllotment("mufg", "Alpha Tools", PAN, null);
  assert.deepEqual(pick(r), { status: "allotted", sharesAllotted: 120, sharesApplied: 240 });
  assert.equal(r.amountRefunded, 1500.5);
  assert.equal(r.category, "Retail");
  assert.equal(r.applicationNo, "APP1");
  assert.deepEqual(r.issue, { id: "11968", name: "Alpha Tools Limited - IPO" });
  const search = JSON.parse(calls[2].body);
  assert.deepEqual(search, { clientid: "11968", PAN, IFSC: "", CHKVAL: "1", token: "tok-1" });
  assert.ok(calls.every((c) => !c.url.includes(PAN)));
  assert.ok(!JSON.stringify(r).includes(PAN));
});

test("MUFG: not allotted, no application, and not listed yet", async () => {
  stubFetch(mufgRoute("<NewDataSet><Table><ALLOT>0</ALLOT><SHARES>120</SHARES></Table></NewDataSet>"));
  assert.equal((await checkAllotment("linkintime", "Alpha Tools", PAN, null)).status, "not_allotted");
  stubFetch(mufgRoute(""));
  assert.equal((await checkAllotment("mufg", "Alpha Tools", PAN, null)).status, "not_applied");
  const calls = stubFetch(mufgRoute(""));
  assert.equal((await checkAllotment("mufg", "Zeta Power", PAN, null)).status, "not_found");
  assert.equal(calls.length, 1); // only the list was read
});

test("MUFG: a remembered issue is used without reading the list; an outage is 'could not check'", async () => {
  let calls = stubFetch(mufgRoute("<NewDataSet><Table><ALLOT>10</ALLOT><SHARES>10</SHARES></Table></NewDataSet>"));
  const r = await checkAllotment("mufg", "Alpha Tools", PAN, null, { issue: { id: "11968", name: "Alpha Tools Limited - IPO" } });
  assert.equal(r.status, "allotted");
  assert.equal(calls.length, 2);
  calls = stubFetch(() => new Response("error", { status: 500 }));
  assert.equal((await checkAllotment("mufg", "Alpha Tools", PAN, null)).status, "error");
  stubFetch(() => jsonReply({ d: null }));
  assert.equal((await checkAllotment("mufg", "Alpha Tools", PAN, null, { issue: { id: "11968", name: "x" } })).status, "error");
  assert.equal(parseMufg([]).status, "not_applied");
});

// ---------------------------------------------------------------------------------------------------------
// Bigshare (existing driver)
// ---------------------------------------------------------------------------------------------------------
const bigsharePage = '<select id="ddlCompany"><option value="0">--Select--</option><option value="501">Alpha Tools Limited</option><option value="502">Gamma Chemicals Ltd</option></select>';
function bigshareRoute(d: unknown, status = 200) {
  return (url: string) => (url.endsWith("IPO_Status.html") ? new Response(bigsharePage) : jsonReply({ d }, status));
}

test("Bigshare: allotted, not allotted, no application, no result yet", async () => {
  const calls = stubFetch(bigshareRoute({ APPLICATION_NO: "B1", ALLOTED: "600", APPLIED: "1200" }));
  const r = await checkAllotment("bigshare", "Alpha Tools", PAN, null);
  assert.deepEqual(pick(r), { status: "allotted", sharesAllotted: 600, sharesApplied: 1200 });
  assert.equal(r.applicationNo, "B1");
  assert.equal(JSON.parse(calls[1].body).Company, "501");
  assert.ok(calls.every((c) => !c.url.includes(PAN)));
  stubFetch(bigshareRoute({ ALLOTED: "NON-ALLOTTE", APPLIED: "1200" }));
  assert.equal((await checkAllotment("bigshare", "Alpha Tools", PAN, null)).status, "not_allotted");
  stubFetch(bigshareRoute({ Status: "NOTFOUND" }));
  assert.equal((await checkAllotment("bigshare", "Alpha Tools", PAN, null)).status, "not_applied");
  stubFetch(bigshareRoute({ Message: "Please wait" }));
  assert.equal((await checkAllotment("bigshare", "Alpha Tools", PAN, null)).status, "not_found");
  stubFetch(bigshareRoute({}));
  assert.equal((await checkAllotment("bigshare", "Zeta Power", PAN, null)).status, "not_found");
});

test("Bigshare: a CAPTCHA demand, an outage or an empty answer is 'could not check', never 'not allotted'", async () => {
  for (const d of [{ Status: "INVALID CAPTCHA" }, { Status: "", Message: "Please enter captcha" }, { Status: "TOKEN EXPIRED" }]) {
    stubFetch(bigshareRoute(d));
    const r = await checkAllotment("bigshare", "Alpha Tools", PAN, { name: "Bigshare", status_page: "https://example.test/b" });
    assert.equal(r.status, "error", JSON.stringify(d));
    assert.equal(r.manualUrl, "https://example.test/b");
    assert.throws(() => parseBigshare(d), /CAPTCHA/);
  }
  stubFetch(bigshareRoute({}, 500));
  assert.equal((await checkAllotment("bigshare", "Alpha Tools", PAN, null)).status, "error");
  stubFetch(bigshareRoute(null));
  assert.equal((await checkAllotment("bigshare", "Alpha Tools", PAN, null)).status, "error");
});

// ---------------------------------------------------------------------------------------------------------
// Everything else
// ---------------------------------------------------------------------------------------------------------
test("registrars with a CAPTCHA stay on the manual check and no request is made", async () => {
  const calls = stubFetch(() => jsonReply({}));
  for (const d of ["maashitla", "skyline", "cameo", "purva", "", null, "something-new"]) {
    const r = await checkAllotment(d, "Alpha Tools", PAN, { name: "Registrar", status_page: "https://example.test/m" }, { switchedOn: true });
    assert.equal(r.status, "manual", String(d));
    assert.equal(r.manualUrl, "https://example.test/m");
  }
  assert.equal(calls.length, 0);
});

test("error text is short and never carries a PAN", () => {
  assert.equal(safeErrorMessage(new Error(`lookup failed for ${PAN} and abcde1234f`)), "lookup failed for [PAN] and [PAN]");
  assert.equal(safeErrorMessage(Object.assign(new Error("aborted"), { name: "AbortError" })), "The registrar did not answer in time");
  assert.equal(safeErrorMessage("x"), "The lookup could not be completed");
  assert.ok(safeErrorMessage(new Error("y".repeat(500))).length <= 160);
});

function pick(r: { status: string; sharesAllotted: number | null; sharesApplied: number | null }) {
  return { status: r.status, sharesAllotted: r.sharesAllotted, sharesApplied: r.sharesApplied };
}
