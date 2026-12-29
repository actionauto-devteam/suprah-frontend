// app/delete-account/page.tsx
//
// PUBLIC route — place this OUTSIDE the (dashboard) route group so it does not
// inherit the auth-gated dashboard layout. Google Play Data Safety and Apple
// App Store Guideline 5.1.1(v) require a publicly reachable account-deletion
// page. Anyone must be able to open https://www.suprah-app.com/delete-account
// with no login, no redirect, and no client-side auth check.

import type { Metadata } from "next";
import Link from "next/link";
import {
  LEGAL_LAST_UPDATED,
  LegalPage,
  LegalSectionHeading,
  PUBLIC_SUPPORT_EMAIL,
} from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Account Deletion | Suprah AI",
  description:
    "How to request deletion of a Suprah AI account and associated data, what is deleted, and what may be retained for legal, accounting, or security obligations.",
  alternates: { canonical: "https://www.suprah-app.com/delete-account" },
  robots: { index: true, follow: true },
};

export const dynamic = "force-static";

const SECTIONS = [
  { id: "who", label: "1. App and Developer" },
  { id: "how-to-request", label: "2. How to Request Deletion" },
  { id: "what-is-deleted", label: "3. What Is Deleted" },
  { id: "what-is-retained", label: "4. What May Be Retained" },
  { id: "timing", label: "5. Timing" },
  { id: "related", label: "6. Related Pages" },
];

export default function DeleteAccountPage() {
  return (
    <LegalPage
      title="Account"
      accent="Deletion"
      lastUpdated={LEGAL_LAST_UPDATED}
      sections={SECTIONS}
      intro={
        <>
          <p>
            This page explains how to request deletion of your Suprah AI account and
            associated personal data. You do not need to be signed in to read it or to
            email a deletion request.
          </p>
          <p>
            Deleting your account is permanent. After deletion you will not be able to
            sign in with that account, and we will remove the personal details stored on
            it, except for limited records we or a Dealership Client must keep as
            described below.
          </p>
        </>
      }
    >
      <section className="space-y-3">
        <LegalSectionHeading id="who">1. App and Developer</LegalSectionHeading>
        <div className="rounded-2xl border border-border/30 bg-background/40 p-4 sm:p-5">
          <p>
            <strong className="text-foreground">App name:</strong> Suprah AI
          </p>
          <p className="mt-2">
            <strong className="text-foreground">Developer:</strong> Suprah.ai LLC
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
          <p className="mt-2">
            <strong className="text-foreground">Support email:</strong>{" "}
            <a
              href={`mailto:${PUBLIC_SUPPORT_EMAIL}`}
              className="text-emerald-500 hover:text-emerald-400 transition-colors"
            >
              {PUBLIC_SUPPORT_EMAIL}
            </a>
          </p>
        </div>
      </section>

      <section className="space-y-3">
        <LegalSectionHeading id="how-to-request">2. How to Request Deletion</LegalSectionHeading>
        <p>You can request account and data deletion in either of these ways:</p>
        <div className="space-y-4 rounded-2xl border border-emerald-500/25 bg-emerald-500/6 p-4 sm:p-5">
          <div>
            <p className="font-bold text-foreground">In the app, if you can sign in</p>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>
                <strong className="text-foreground">Customers:</strong> open Settings and
                use Delete Account.
              </li>
              <li>
                <strong className="text-foreground">Drivers:</strong> open Profile (or the
                waiting-for-approval screen) and use Delete Account.
              </li>
              <li>
                <strong className="text-foreground">Dealership staff:</strong> open Profile
                and submit a deletion request. A dealership admin reviews the request.
                You can also email support as described below.
              </li>
            </ul>
          </div>
          <div>
            <p className="font-bold text-foreground">By email, including if you cannot sign in</p>
            <p className="mt-2">
              Send a message from the email address registered on the account to{" "}
              <a
                href={`mailto:${PUBLIC_SUPPORT_EMAIL}?subject=Account%20deletion%20request`}
                className="text-emerald-500 hover:text-emerald-400 transition-colors"
              >
                {PUBLIC_SUPPORT_EMAIL}
              </a>{" "}
              with the subject &ldquo;Account deletion request.&rdquo; Include your full
              name, the registered email address, and whether the account is a customer,
              driver, or dealership staff account. We may ask you to verify that you
              control the registered email before we complete deletion.
            </p>
          </div>
        </div>
        <p>
          If a driver has a load in progress or an unpaid payout, or a customer has a
          vehicle shipment in progress, in-app deletion may be blocked until that work is
          finished. Email support if you need help completing deletion in those cases.
        </p>
      </section>

      <section className="space-y-3">
        <LegalSectionHeading id="what-is-deleted">3. What Is Deleted</LegalSectionHeading>
        <p>
          When deletion is completed, we permanently delete account data that is not
          required for the retained purposes in the next section, including:
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="text-foreground">Profile:</strong> name, email, phone
            number, photo, and similar personal details stored on the account.
          </li>
          <li>
            <strong className="text-foreground">Account credentials:</strong> sign-in
            details and session access for that account.
          </li>
          <li>
            <strong className="text-foreground">Dealership workspace preferences:</strong>{" "}
            personal notification settings, saved preferences, and similar account-level
            workspace settings.
          </li>
          <li>
            Other personal data tied only to the account, such as a customer Wishlist
            and saved garage cars, an employee&rsquo;s location history, or a
            driver&rsquo;s saved signature, documents, and location history used for
            that driver account.
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <LegalSectionHeading id="what-is-retained">4. What May Be Retained</LegalSectionHeading>
        <p>
          Some information is kept after an account is deleted when we or a Dealership
          Client must retain it for legal, accounting, tax, security, or fraud-prevention
          obligations:
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="text-foreground">Kept by Suprah AI:</strong> certain
            transaction records and related personal information, such as loads,
            shipments, payouts, and payment records, for legal compliance, accounting,
            tax laws, and fraud prevention. These records are kept for as long as those
            obligations require, which may be longer than 30 days.
          </li>
          <li>
            <strong className="text-foreground">Kept by Dealership Clients:</strong>{" "}their
            own business records, such as leads, sales, financing, shipping, and employee
            records, to meet their legal obligations. After deletion those records may
            show a generic label such as &ldquo;Former customer&rdquo; or &ldquo;Former
            driver&rdquo; instead of your name.
          </li>
          <li>
            <strong className="text-foreground">Security and abuse prevention:</strong>{" "}
            limited logs needed to investigate fraud, abuse, or security incidents, kept
            only as long as needed for that purpose or as required by law.
          </li>
        </ul>
        <p>
          Residual copies in backups are overwritten on our normal backup cycle after
          deletion is processed. See the{" "}
          <Link href="/privacy-policy#data-retention" className="text-emerald-500 hover:text-emerald-400 transition-colors">
            Privacy Policy data retention section
          </Link>{" "}
          for more detail.
        </p>
      </section>

      <section className="space-y-3">
        <LegalSectionHeading id="timing">5. Timing</LegalSectionHeading>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            In-app deletion for eligible customer and driver accounts is typically
            completed promptly after you confirm the request.
          </li>
          <li>
            Email requests, staff deletion requests, and requests that need identity
            verification are processed within <strong className="text-foreground">30 days</strong>.
          </li>
          <li>
            Legal, accounting, tax, and security records described above may be retained
            after that 30-day processing window for as long as the law or the legitimate
            purpose requires.
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <LegalSectionHeading id="related">6. Related Pages</LegalSectionHeading>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <Link href="/privacy-policy" className="text-emerald-500 hover:text-emerald-400 transition-colors">
              Privacy Policy
            </Link>
          </li>
          <li>
            <Link href="/terms" className="text-emerald-500 hover:text-emerald-400 transition-colors">
              Terms of Service
            </Link>
          </li>
          <li>
            <Link href="/support" className="text-emerald-500 hover:text-emerald-400 transition-colors">
              Support
            </Link>
          </li>
        </ul>
      </section>
    </LegalPage>
  );
}
