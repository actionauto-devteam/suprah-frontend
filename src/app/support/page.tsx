// app/support/page.tsx
//
// PUBLIC route — place this OUTSIDE the (dashboard) route group so it does not
// inherit the auth-gated dashboard layout. App Store and Play Store reviewers,
// and users who cannot sign in, must be able to open
// https://www.suprah-app.com/support with no login and no redirect.
//
// Nested /support/call/<room> pages stay on their own route and are unchanged.

import type { Metadata } from "next";
import Link from "next/link";
import {
  LEGAL_LAST_UPDATED,
  LegalPage,
  LegalSectionHeading,
  PUBLIC_SUPPORT_EMAIL,
} from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Support | Suprah AI",
  description:
    "Public support and contact page for Suprah AI users, including the support email, help topics, and links to privacy, terms, and account deletion.",
  alternates: { canonical: "https://www.suprah-app.com/support" },
  robots: { index: true, follow: true },
};

export const dynamic = "force-static";

const SECTIONS = [
  { id: "contact", label: "1. Contact Support" },
  { id: "help-topics", label: "2. Help Topics" },
  { id: "who-to-contact", label: "3. Dealership vs. Suprah AI" },
  { id: "legal", label: "4. Privacy, Terms, and Deletion" },
];

const HELP_TOPICS = [
  {
    title: "Sign-in and account access",
    body: "Trouble signing in, resetting a password, verifying an email address, or accepting an invite to a dealership, driver, or customer account.",
  },
  {
    title: "Dealership workspace",
    body: "CRM, inventory, appointments, messaging, and staff permissions inside a dealership workspace. Your dealership admin can also help with role and access questions.",
  },
  {
    title: "Customer shopping",
    body: "Browsing vehicles, saved cars, appointments, quotes, shipping, and customer-portal questions related to a Dealership Client.",
  },
  {
    title: "Driver portal",
    body: "Driver onboarding, loads, documents, location sharing required for dispatch, and payout questions that are not resolved in the app.",
  },
  {
    title: "Notifications and messaging",
    body: "Push notifications, email, in-app alerts, and text messages. Reply STOP to a marketing or dealership text to opt out, or HELP for carrier-level assistance.",
  },
  {
    title: "Privacy and account deletion",
    body: "Requests to access, correct, or delete personal information, including deleting a Suprah AI account.",
  },
];

export default function SupportPage() {
  return (
    <LegalPage
      title="Support"
      accent="& Contact"
      lastUpdated={LEGAL_LAST_UPDATED}
      sections={SECTIONS}
      intro={
        <>
          <p>
            This is the public Support &amp; Contact page for Suprah.ai LLC
            (&ldquo;Suprah AI&rdquo;). You do not need to sign in to use it. It is the
            support URL for the Suprah AI apps on the Apple App Store and Google Play.
          </p>
          <p>
            Email{" "}
            <a
              href={`mailto:${PUBLIC_SUPPORT_EMAIL}`}
              className="font-medium text-emerald-500 hover:text-emerald-400 transition-colors"
            >
              {PUBLIC_SUPPORT_EMAIL}
            </a>{" "}
            for help with the Suprah AI platform. Include the email address on your
            account, the dealership name if you have one, and a short description of the
            issue.
          </p>
        </>
      }
    >
      <section className="space-y-3">
        <LegalSectionHeading id="contact">1. Contact Support</LegalSectionHeading>
        <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/6 p-4 sm:p-5">
          <p>
            <strong className="text-foreground">App / developer:</strong> Suprah AI /
            Suprah.ai LLC
          </p>
          <p className="mt-2">
            <strong className="text-foreground">Support email:</strong>{" "}
            <a
              href={`mailto:${PUBLIC_SUPPORT_EMAIL}`}
              className="text-emerald-500 hover:text-emerald-400 transition-colors"
            >
              {PUBLIC_SUPPORT_EMAIL}
            </a>
          </p>
          <p className="mt-2">
            <strong className="text-foreground">Website:</strong>{" "}
            <a
              href="https://www.suprah-app.com"
              className="text-emerald-500 hover:text-emerald-400 transition-colors"
            >
              www.suprah-app.com
            </a>
          </p>
          <p className="mt-3">
            We aim to respond to support requests within two business days. Account and
            data deletion requests are processed as described on the{" "}
            <Link href="/delete-account" className="text-emerald-500 hover:text-emerald-400 transition-colors">
              Account Deletion
            </Link>{" "}
            page.
          </p>
        </div>
      </section>

      <section className="space-y-3">
        <LegalSectionHeading id="help-topics">2. Help Topics</LegalSectionHeading>
        <ul className="space-y-3">
          {HELP_TOPICS.map((topic) => (
            <li
              key={topic.title}
              className="rounded-2xl border border-border/30 bg-background/40 p-4 sm:p-5"
            >
              <p className="font-bold text-foreground">{topic.title}</p>
              <p className="mt-1.5">{topic.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <LegalSectionHeading id="who-to-contact">3. Dealership vs. Suprah AI</LegalSectionHeading>
        <p>
          Vehicle availability, pricing, financing decisions, service work, and
          dealership-specific policies are handled by the Dealership Client you are
          working with. Contact that dealership for those questions.
        </p>
        <p>
          Contact Suprah AI at {PUBLIC_SUPPORT_EMAIL} for platform access, app bugs,
          account security, privacy requests, and other issues with the Service itself.
        </p>
        <div className="rounded-2xl border border-border/30 bg-background/40 p-4 sm:p-5">
          <p>
            <strong className="text-foreground">Action Auto Utah</strong> (Action Auto
            Sales and Finance, LLC), 170 W State Street, Lehi, UT 84043 —{" "}
            <a
              href="tel:+13852303168"
              className="text-emerald-500 hover:text-emerald-400 transition-colors"
            >
              +1&nbsp;385&nbsp;230&nbsp;3168
            </a>{" "}
            —{" "}
            <a
              href="https://www.actionautoutah.com"
              className="text-emerald-500 hover:text-emerald-400 transition-colors"
            >
              www.actionautoutah.com
            </a>
          </p>
        </div>
      </section>

      <section className="space-y-3">
        <LegalSectionHeading id="legal">4. Privacy, Terms, and Deletion</LegalSectionHeading>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <Link href="/privacy-policy" className="text-emerald-500 hover:text-emerald-400 transition-colors">
              Privacy Policy
            </Link>{" "}
            — how Suprah AI collects, uses, and shares information.
          </li>
          <li>
            <Link href="/terms" className="text-emerald-500 hover:text-emerald-400 transition-colors">
              Terms of Service
            </Link>{" "}
            — the agreement that governs use of the Service.
          </li>
          <li>
            <Link href="/delete-account" className="text-emerald-500 hover:text-emerald-400 transition-colors">
              Account Deletion
            </Link>{" "}
            — how to delete your account and associated data.
          </li>
        </ul>
      </section>
    </LegalPage>
  );
}
