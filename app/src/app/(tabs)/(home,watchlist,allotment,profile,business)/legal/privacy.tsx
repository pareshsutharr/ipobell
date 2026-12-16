import React from "react";

import { TextPage } from "@/features/shell/components/TextPage";
import { env } from "@/lib/env";
import { useLanguage, useT } from "@/lib/i18n";

// The policy itself stays in English: only the title and a line saying the English text applies are translated.
export default function PrivacyScreen() {
  const t = useT();
  const english = useLanguage((s) => s.lang) === "en";
  return (
    <TextPage
      title={t("shell.legal.privacyTitle")}
      notice={english ? undefined : t("shell.legal.englishOnly")}
      subtitle="Last updated 27 November 2026"
      blocks={[
        {
          paragraphs: [
            "Be IPO Ready (\"we\", \"us\") provides information about initial public offerings in India and tools for business owners who are thinking about listing. This policy explains what data the app collects, why, and how you can control it. By using Be IPO Ready you agree to this policy.",
          ],
        },
        {
          heading: "What we collect",
          bullets: [
            "Account: you can sign in with Google or with e-mail and password, or continue as a guest. A guest gets an anonymous account ID so the watchlist and alert preferences can be saved. If you sign in we also store your e-mail address and, with Google, your name and profile picture.",
            "How you use the app: whether you chose Investor or Business owner, and usage events such as screens opened, IPOs viewed, searches, tools started and their results, and links tapped. These are stored with your account ID and a random device ID.",
            "Push token: a Firebase Cloud Messaging (FCM) device token, used only to deliver the notifications you opt in to.",
            "Device details: device model, platform and app version, stored alongside the push token to help troubleshoot delivery.",
            "Your choices: the IPOs you add to your watchlist, your notification preferences and your theme preference.",
            "PAN numbers you choose to save for allotment checks, your own and those of family members: stored encrypted on our servers and sent to the IPO's registrar (for example MUFG Intime, Bigshare or KFin Technologies) only to check allotment status for IPOs you choose. The app shows only the last four characters. Never sold. Deleted when you remove the family member or delete your account. We never collect demat account or bank details.",
            "Family members: for each saved PAN we keep the name and relationship you enter, and a record (with date) that you confirmed the PAN holder allowed you to use their PAN this way. Save a family member's PAN only if they have agreed. A real account, not a guest session, is needed to save PANs and check allotment.",
            "Allotment results: for each family member and IPO we keep the result (for example allotted, not allotted, no application found), the number of shares the registrar reported and when we last checked. Results stay until you remove the application, the family member or your account. We do not keep the registrar's full reply.",
            "Comments: when you write a comment on an IPO, the comment is shown to other app users together with your display name and profile picture as they are at that time. Your e-mail address and phone number are never shown. You can delete your own comments at any time, and they are deleted with your account. Other users can report a comment, and our team may hide or remove comments that break the rules.",
            "Forum: when you start a topic or reply in the forum, your post is shown to other app users together with your display name and profile picture as they are at that time. Your e-mail address and phone number are never shown. You can delete your own posts at any time, and they are deleted with your account. Other users can report a post, and our team may hide or remove posts that break the rules.",
            "News: headlines, pictures and videos are collected automatically from publishers' feeds, Google News and YouTube. A picture is loaded directly from its publisher's server, so that publisher sees the request from your phone. Tapping an item opens the publisher's page inside the app using your phone's browser, and we record that a news link was opened. What you do on the publisher's page is covered by that publisher's own privacy policy.",
            "My news: if you choose news topics to follow, your choice is saved on your account, and if you switch news alerts on we use it to send you a notification when new stories arrive on those topics. You can clear your choice or switch the alerts off at any time from the News tab.",
            "Profile picture: if you choose one of the app's avatars, only your choice is saved. If you upload your own photo, it is cut to a small square and stored on our servers; the app does not read the rest of your photo library. Remove the photo any time from Profile and the file is deleted; it is also deleted with your account.",
            "Sign-up questions: if you answer them, we keep your answers on your profile. For a business owner that is your role, company name, city, sector, revenue range and IPO plans, and a name and mobile number if you choose to give them. For an investor it is your IPO experience and what you follow. The questions can be skipped, and you can change the answers from Profile → Your details. Our team contacts you only if you tick the box asking for a call.",
            "Business enquiries: when you send a tool result to our team or book a call, we receive the name, phone number, e-mail, company name and message you enter, together with your answers and results from that tool.",
            "Balance sheet check: the statements file you choose is read on your phone and nothing is uploaded. Only if you tick the box and tap Save are the file and the figures you checked stored in a private folder for your account, where our advisory team can open them to prepare for a call with you.",
            "Financial tracker: the quarterly revenue, profit and balance figures you enter are saved on your account so that you can see them again. Only you can see them. Our team receives a summary only if you choose to send one by booking a call from that screen.",
            "Invest through your broker: on Android the app checks whether the apps of the brokers listed on that page are on your phone, only to show their icon and open them. When you tap a broker, we record which broker you tapped and whether its app or its website was opened. The broker you pick is remembered on your phone only, so that Invest now can open it in one tap; you can forget it on that page. We never see your broker account, holdings or orders.",
            "Questions you ask in the IPO chat: the question, the answer and the time are stored with your account ID, to limit use per person and to improve the answers.",
            "Error reports: if the app fails, a technical report (error text, screen, app version) is sent so we can fix it. PANs, e-mail addresses and phone numbers are removed from the report before it leaves your phone.",
          ],
        },
        {
          heading: "How we use it",
          bullets: [
            "To show your watchlist and send the alerts you chose (new IPOs, open / close reminders, allotment, listing, subscription and Expected Premium changes).",
            "To check and tell you your allotment status for the applications you add.",
            "To contact you about an enquiry you sent. Our advisory team may call, message or e-mail you about that enquiry.",
            "To understand which screens and tools are useful and to improve the app.",
            "To keep the service reliable and fix errors.",
          ],
        },
        {
          heading: "Third parties",
          bullets: [
            "Supabase: hosts our database, authentication and server functions.",
            "Firebase Cloud Messaging (Google): delivers push notifications to your device.",
            "Google: sign-in, if you choose it.",
            "IPO registrars: receive a PAN you saved, only to look up allotment status. These lookups use the registrars' own allotment status services; we are not affiliated with or endorsed by any registrar.",
            "Allotment notifications: sent through Google's Firebase Cloud Messaging. They name the IPO and the family member by the name you entered, and never contain a PAN.",
            "Our website and e-mail provider: carry the enquiries you send to our advisory team.",
            "Anthropic (Claude): when you ask a question in the IPO chat, your question, with the IPO's information or pages of its public offer document, is sent to Anthropic's Claude service to write the answer. We do not add your name, e-mail, phone number or PAN, so please do not type them in a question.",
            "IPO Guru (ipoguru.in): the source of IPO, Expected Premium and subscription data. No personal data is sent to IPO Guru.",
          ],
        },
        {
          heading: "What we don't do",
          bullets: ["We do not sell your data.", "We do not share your watchlist, preferences or usage with advertisers.", "We do not contact you unless you sent us an enquiry or turned on notifications."],
        },
        {
          heading: "Retention",
          bullets: [
            "Push tokens that haven't been seen for 180 days are deleted automatically.",
            "Notification logs are kept for 180 days for de-duplication and troubleshooting.",
            "Usage events are kept for up to 18 months. Error reports are kept for 90 days. IPO chat questions are kept for one year.",
            "Balance sheet files and figures you saved are deleted automatically after 90 days.",
            "Guest accounts that were never used are removed after 90 days.",
            "Account data is kept until you delete your account.",
            "Business enquiries are kept as business records so our team can follow up.",
          ],
        },
        {
          heading: "Your controls",
          bullets: [
            "Delete your account at any time from Profile → Delete my data. This erases your account, watchlist, preferences, push tokens, saved PANs, tracked applications, financial tracker figures and saved balance sheet files immediately.",
            "After deletion, enquiries you sent stay with our advisory team, and past usage events, error reports and questions remain without any link to your account. To have an enquiry removed, contact us.",
            "Turn individual alerts on or off from the notification settings, or block notifications in system settings.",
            "Remove a family member and their PAN at any time from Family Members. Their tracked allotment results are deleted with them.",
            "Delete a saved balance sheet file and its figures at any time from Get Listed → Balance Sheet Check.",
            "Delete any quarter you entered at any time from Get Listed → Financial Tracker.",
          ],
        },
        {
          heading: "Children",
          paragraphs: ["Be IPO Ready is intended for adults (18+) who can legally invest in Indian securities. We do not knowingly collect data from children."],
        },
        {
          heading: "Changes & contact",
          paragraphs: [`We may update this policy; the date above reflects the latest version. Questions or requests: ${env.links.contact.replace("https://", "")} or ${env.brand.phone}.`],
        },
      ]}
      links={[
        { label: "Contact us", url: env.links.contact },
        { label: "Call us", url: env.links.support },
      ]}
    />
  );
}
