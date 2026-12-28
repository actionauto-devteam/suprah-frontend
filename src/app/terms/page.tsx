// app/terms/page.tsx
//
// PUBLIC route — place this OUTSIDE the (dashboard) route group so it does not
// inherit the auth-gated dashboard layout. Anyone (including App Store and
// Play Store reviewers) must be able to open https://www.suprah-app.com/terms
// with no login, no redirect, and no client-side auth check.
//
// Server component, statically rendered: the full terms text is present in the
// initial HTML so automated compliance crawlers that don't execute JS still
// see the agreement.

import type { Metadata } from "next";
import Link from "next/link";
import {
  LEGAL_LAST_UPDATED,
  LegalPage,
  LegalSectionHeading,
  PUBLIC_SUPPORT_EMAIL,
} from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Terms of Service | Suprah AI",
  description:
    "Terms of Service for Suprah.ai LLC (Suprah AI), the automotive dealership platform used by dealership staff, drivers, and customers.",
  alternates: { canonical: "https://www.suprah-app.com/terms" },
  robots: { index: true, follow: true },
};

export const dynamic = "force-static";

const SECTIONS = [
  { id: "agreement", label: "1. Agreement" },
  { id: "the-service", label: "2. The Service" },
  { id: "accounts", label: "3. Accounts" },
  { id: "acceptable-use", label: "4. Acceptable Use" },
  { id: "dealership-clients", label: "5. Dealership Clients" },
  { id: "communications", label: "6. Communications and Messaging" },
  { id: "privacy", label: "7. Privacy and Data" },
  { id: "intellectual-property", label: "8. Intellectual Property" },
  { id: "third-party-services", label: "9. Third-Party Services" },
  { id: "disclaimers", label: "10. Disclaimers" },
  { id: "limitation", label: "11. Limitation of Liability" },
  { id: "termination", label: "12. Suspension and Termination" },
  { id: "changes", label: "13. Changes to These Terms" },
  { id: "governing-law", label: "14. Governing Law" },
  { id: "contact", label: "15. Contact" },
];

export default function TermsOfServicePage() {
  return (
    <LegalPage
      title="Terms of"
      accent="Service"
      lastUpdated={LEGAL_LAST_UPDATED}
      sections={SECTIONS}
      intro={
        <>
          <p>
            These Terms of Service (&ldquo;Terms&rdquo;) are an agreement between you and
            Suprah.ai LLC (&ldquo;Suprah AI,&rdquo; &ldquo;Suprah,&rdquo; &ldquo;we,&rdquo;
            &ldquo;us,&rdquo; or &ldquo;our&rdquo;). They govern access to and use of the
            Suprah AI websites, mobile apps, and related services (the &ldquo;Service&rdquo;),
            including www.suprah-app.com.
          </p>
          <p>
            Suprah AI provides a customer relationship management, communications, and
            operations platform used by automotive dealerships to manage inventory, customer
            inquiries, appointments, purchases, financing, service, transportation, and
            related communications, including text messaging.
          </p>
        </>
      }
    >
      <section className="space-y-3">
        <LegalSectionHeading id="agreement">1. Agreement</LegalSectionHeading>
        <p>
          By creating an account, signing in, or otherwise using the Service, you agree to
          these Terms and to our{" "}
          <Link href="/privacy-policy" className="text-emerald-500 hover:text-emerald-400 transition-colors">
            Privacy Policy
          </Link>
          . If you use the Service on behalf of a dealership or other organization, you
          represent that you have authority to bind that organization, and &ldquo;you&rdquo;
          includes that organization.
        </p>
        <p>
          If you do not agree to these Terms, do not use the Service.
        </p>
      </section>

      <section className="space-y-3">
        <LegalSectionHeading id="the-service">2. The Service</LegalSectionHeading>
        <p>
          The Service is a software platform. Dealerships that subscribe to or otherwise use
          Suprah AI (&ldquo;Dealership Clients&rdquo;) use it to operate their businesses.
          Depending on your role, you may use the Service as dealership staff, a driver, a
          customer, or another invited user.
        </p>
        <p>
          Vehicle sales, financing, titling, service work, and similar transactions are
          between you and the Dealership Client. Suprah AI is not the seller of vehicles and
          is not a party to those dealership transactions, except where we separately agree
          in writing.
        </p>
        <p>
          We may update, add, or discontinue features. We will try to give reasonable notice
          of material changes that reduce core functionality of a paid Service, where
          practicable.
        </p>
      </section>

      <section className="space-y-3">
        <LegalSectionHeading id="accounts">3. Accounts</LegalSectionHeading>
        <ul className="list-disc space-y-2 pl-5">
          <li>You must provide accurate account information and keep it up to date.</li>
          <li>
            You are responsible for safeguarding your sign-in credentials and for activity
            under your account.
          </li>
          <li>
            You must be old enough to form a binding contract and, if you are a customer of a
            Dealership Client, old enough to enter the transaction you are pursuing.
          </li>
          <li>
            Dealership staff accounts are provisioned for use in that dealership&rsquo;s
            workspace. The dealership may suspend or remove staff access.
          </li>
          <li>
            You may request deletion of your account as described on our{" "}
            <Link href="/delete-account" className="text-emerald-500 hover:text-emerald-400 transition-colors">
              Account Deletion
            </Link>{" "}
            page.
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <LegalSectionHeading id="acceptable-use">4. Acceptable Use</LegalSectionHeading>
        <p>You agree not to:</p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Use the Service for any unlawful, deceptive, or fraudulent purpose;</li>
          <li>Access another user&rsquo;s account or a dealership workspace without authorization;</li>
          <li>Interfere with or disrupt the Service, including by introducing malware or scraping at an unreasonable rate;</li>
          <li>Send spam or messages that violate consent, carrier, or telemarketing rules;</li>
          <li>Upload content you do not have the right to share, or that is unlawful, harassing, or infringing;</li>
          <li>Reverse engineer the Service except where applicable law expressly allows it; or</li>
          <li>Misrepresent your identity, affiliation, or authority.</li>
        </ul>
      </section>

      <section className="space-y-3">
        <LegalSectionHeading id="dealership-clients">5. Dealership Clients</LegalSectionHeading>
        <p>
          Dealership Clients are responsible for their listings, pricing, advertising,
          customer communications, employment decisions, and compliance with laws that apply
          to vehicle sales, financing, privacy, and marketing. When you interact with a
          Dealership Client, that dealership&rsquo;s own terms and privacy notices may also
          apply.
        </p>
        <p>
          All Dealership Clients on the Suprah AI platform — including Action Auto Utah
          (Action Auto Sales and Finance, LLC), 170 W State Street, Lehi, UT 84043 — are
          expected to honor the platform Privacy Policy for communications sent through the
          Service.
        </p>
      </section>

      <section className="space-y-3">
        <LegalSectionHeading id="communications">6. Communications and Messaging</LegalSectionHeading>
        <p>
          The Service can send email, in-app notices, push notifications, calls, and text
          messages related to your account, appointments, transactions, and, where you have
          consented, promotional offers from a Dealership Client.
        </p>
        <p>
          SMS consent, message frequency, STOP/HELP instructions, and the commitment that
          mobile opt-in data is not sold for third-party marketing are described in the{" "}
          <Link href="/privacy-policy" className="text-emerald-500 hover:text-emerald-400 transition-colors">
            Privacy Policy
          </Link>
          . Message and data rates may apply. Consent to marketing texts is not a condition
          of purchase.
        </p>
      </section>

      <section className="space-y-3">
        <LegalSectionHeading id="privacy">7. Privacy and Data</LegalSectionHeading>
        <p>
          Our collection and use of personal information is described in the{" "}
          <Link href="/privacy-policy" className="text-emerald-500 hover:text-emerald-400 transition-colors">
            Privacy Policy
          </Link>
          . Dealership Clients may retain their own business records, such as leads, sales,
          financing, and employee records, as required by law even after a user account is
          deleted.
        </p>
      </section>

      <section className="space-y-3">
        <LegalSectionHeading id="intellectual-property">8. Intellectual Property</LegalSectionHeading>
        <p>
          The Service, including its software, design, trademarks, and documentation, is
          owned by Suprah.ai LLC or its licensors. We grant you a limited, non-exclusive,
          non-transferable right to use the Service in accordance with these Terms.
        </p>
        <p>
          You retain rights in content you submit. You grant us a license to host, process,
          and display that content as needed to operate the Service for you and the
          Dealership Client you are working with.
        </p>
      </section>

      <section className="space-y-3">
        <LegalSectionHeading id="third-party-services">9. Third-Party Services</LegalSectionHeading>
        <p>
          The Service may link to or integrate with third-party services such as mapping,
          payments, telephony, identity, or calendar providers. Those services are governed
          by their own terms. We are not responsible for third-party sites or services that
          we do not control.
        </p>
      </section>

      <section className="space-y-3">
        <LegalSectionHeading id="disclaimers">10. Disclaimers</LegalSectionHeading>
        <p>
          THE SERVICE IS PROVIDED &ldquo;AS IS&rdquo; AND &ldquo;AS AVAILABLE.&rdquo; TO THE
          MAXIMUM EXTENT PERMITTED BY LAW, SUPRAH.AI LLC DISCLAIMS ALL WARRANTIES, WHETHER
          EXPRESS, IMPLIED, OR STATUTORY, INCLUDING MERCHANTABILITY, FITNESS FOR A PARTICULAR
          PURPOSE, AND NON-INFRINGEMENT. We do not warrant that the Service will be
          uninterrupted, error-free, or that vehicle, pricing, or inventory information
          supplied by a Dealership Client is complete or current.
        </p>
      </section>

      <section className="space-y-3">
        <LegalSectionHeading id="limitation">11. Limitation of Liability</LegalSectionHeading>
        <p>
          TO THE MAXIMUM EXTENT PERMITTED BY LAW, SUPRAH.AI LLC AND ITS OFFICERS, EMPLOYEES,
          AND SUPPLIERS WILL NOT BE LIABLE FOR INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL,
          EXEMPLARY, OR PUNITIVE DAMAGES, OR FOR LOST PROFITS, REVENUE, DATA, OR GOODWILL,
          ARISING OUT OF OR RELATED TO THE SERVICE OR THESE TERMS.
        </p>
        <p>
          TO THE MAXIMUM EXTENT PERMITTED BY LAW, OUR TOTAL LIABILITY FOR ANY CLAIM ARISING
          OUT OF OR RELATED TO THE SERVICE OR THESE TERMS WILL NOT EXCEED THE GREATER OF
          (A) THE AMOUNTS YOU PAID TO SUPRAH.AI LLC FOR THE SERVICE IN THE TWELVE MONTHS
          BEFORE THE CLAIM OR (B) ONE HUNDRED U.S. DOLLARS. Some jurisdictions do not allow
          certain limitations, so some of the above may not apply to you.
        </p>
      </section>

      <section className="space-y-3">
        <LegalSectionHeading id="termination">12. Suspension and Termination</LegalSectionHeading>
        <p>
          You may stop using the Service at any time and may request account deletion. We
          may suspend or terminate access if you violate these Terms, if needed to protect
          the Service or other users, or if required by law. Dealership Clients may also
          remove staff access to their workspace.
        </p>
        <p>
          Provisions that by their nature should survive termination will survive, including
          intellectual property, disclaimers, limitation of liability, and governing law.
        </p>
      </section>

      <section className="space-y-3">
        <LegalSectionHeading id="changes">13. Changes to These Terms</LegalSectionHeading>
        <p>
          We may update these Terms from time to time. The &ldquo;Last updated&rdquo; date
          at the top shows when they were last revised. Continued use of the Service after
          an update means you accept the revised Terms. Material changes will be posted on
          this page.
        </p>
      </section>

      <section className="space-y-3">
        <LegalSectionHeading id="governing-law">14. Governing Law</LegalSectionHeading>
        <p>
          These Terms are governed by the laws of the State of Utah, without regard to
          conflict-of-law rules. Courts located in Utah will have exclusive jurisdiction
          over disputes arising out of these Terms or the Service, except where applicable
          law requires otherwise.
        </p>
      </section>

      <section className="space-y-3">
        <LegalSectionHeading id="contact">15. Contact</LegalSectionHeading>
        <div className="rounded-2xl border border-border/30 bg-background/40 p-4 sm:p-5">
          <p>
            <strong className="text-foreground">Suprah.ai LLC (Suprah AI)</strong> —{" "}
            <a
              href="https://www.suprah-app.com"
              className="text-emerald-500 hover:text-emerald-400 transition-colors"
            >
              www.suprah-app.com
            </a>
          </p>
          <p className="mt-3">
            Questions about these Terms:{" "}
            <a
              href={`mailto:${PUBLIC_SUPPORT_EMAIL}`}
              className="text-emerald-500 hover:text-emerald-400 transition-colors"
            >
              {PUBLIC_SUPPORT_EMAIL}
            </a>
          </p>
          <p className="mt-3">
            Related pages:{" "}
            <Link href="/privacy-policy" className="text-emerald-500 hover:text-emerald-400 transition-colors">
              Privacy Policy
            </Link>
            {", "}
            <Link href="/support" className="text-emerald-500 hover:text-emerald-400 transition-colors">
              Support
            </Link>
            {", and "}
            <Link href="/delete-account" className="text-emerald-500 hover:text-emerald-400 transition-colors">
              Account Deletion
            </Link>
            .
          </p>
        </div>
      </section>
    </LegalPage>
  );
}
