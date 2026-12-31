import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { QueryProvider } from "../providers/QueryProvider";
import "mapbox-gl/dist/mapbox-gl.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

import type { Viewport } from "next";

export const metadata: Metadata = {
  title: "Suprah.AI",
  description: "Advanced Car Dealership Management",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/favicon.png",
    shortcut: "/favicon.png",
    apple: "/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black",
    title: "Suprah.AI",
  },
  formatDetection: {
    telephone: false,
  },
  verification: {
    google: "BU6tt3HK3207rdzGTmhXSvHPO1iMcpZRWVJs-DkJFKA",
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

import { AuthProvider } from "@/providers/AuthProvider";
import { NativeLocationDisclosureHost } from "@/components/location/NativeLocationDisclosureHost";
import { PasskeyEnrollPrompt } from "@/components/auth/PasskeyEnrollPrompt";
import { InstallPrompt } from "@/components/pwa/InstallPrompt";
import { PushReminder } from "@/components/pwa/PushReminder";
import { NativePushManager } from "@/components/pwa/NativePushManager";
import { PushPrompt } from "@/components/pwa/PushPrompt";
import { IOSInstallHint } from "@/components/pwa/IOSInstallHint";
import { ServiceWorkerRegistration } from "@/components/pwa/ServiceWorkerRegistration";
import { BlobNavigationGuard } from "@/components/pwa/BlobNavigationGuard";
import { TrayAutoConnect } from "@/components/pwa/TrayAutoConnect";

import { Toaster } from "@/components/ui/sonner";
import { ImpersonationBanner } from "@/components/admin/ImpersonationBanner";
import { SystemStatusBanner } from "@/components/layout/SystemStatusBanner";
import { ReferralCatcher } from "@/components/referral/ReferralCatcher";
import { PageViewLogger } from "@/components/layout/PageViewLogger";
import { SplashScreen } from "@/components/layout/SplashScreen";
import { DevRoleSwitcher } from "@/components/dev/DevRoleSwitcher";
import { Suspense } from "react";

import { ThemeProvider } from "@/context/ThemeContext";
import { HideOnEmbed } from "@/components/layout/HideOnEmbed";
import { AppMain } from "@/components/layout/AppMain";

// ── iOS app (Capacitor) support ─────────────────────────────────
import { NativeAppGate } from "@/components/mobile/NativeAppGate";
import { HideInNativeApp } from "@/components/mobile/HideInNativeApp";
import { NativeDeepLinkHandler } from "@/components/mobile/NativeDeepLinkHandler";
import { AppSafetyProvider } from "@/components/app-safety/AppSafetyProvider";
import { AudioUnlock } from "@/components/pwa/AudioUnlock";
// ────────────────────────────────────────────────────────────────

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="scrollbar-thin" suppressHydrationWarning>
      <head>
        {/* No hardcoded apple-touch-icon link here — metadata.icons.apple
            above already generates it for every route, and being a static
            tag here (unlike the metadata one) it can't be overridden by a
            nested layout. It was clobbering SupraSpace's own icon
            (supraspace/layout.tsx's metadata.icons.apple) since this one's
            explicit sizes="180x180" wins iOS's tie-break over an unsized tag. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){var DARK_BG='oklch(0.15 0.02 269.18)';var LIGHT_BG='oklch(0.99 0 0)';var root=document.documentElement;try{var t=localStorage.getItem('theme');var isLight=t==='light';root.classList.add(isLight?'light':'dark');root.style.backgroundColor=isLight?LIGHT_BG:DARK_BG;root.style.colorScheme=isLight?'light':'dark'}catch(e){root.classList.add('dark');root.style.backgroundColor=DARK_BG;root.style.colorScheme='dark'}})()`,
          }}
        />
      </head>
      <body
        suppressHydrationWarning
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <AuthProvider>
          <ThemeProvider>
            {/* Keeps native-app (iOS) users inside the v1 routes; no-op on the website */}
            <AudioUnlock />
            <NativeAppGate />
            <NativeDeepLinkHandler />
            <NativeLocationDisclosureHost />

            <HideOnEmbed>
              <SplashScreen />
            </HideOnEmbed>
            <AppMain>
              <QueryProvider>
                <Suspense fallback={null}>
                  <ReferralCatcher />
                  <PageViewLogger />
                </Suspense>
                {children}
              </QueryProvider>
            </AppMain>
            <PasskeyEnrollPrompt />
            <AppSafetyProvider />
            <Toaster position="top-right" />
            <HideOnEmbed>
              <SystemStatusBanner />
            </HideOnEmbed>
            <HideOnEmbed keepInFrame>
              <ImpersonationBanner />
            </HideOnEmbed>
            <HideOnEmbed>
              {process.env.NEXT_PUBLIC_ENABLE_DEV_TOOLS === "true" && <DevRoleSwitcher />}
              <BlobNavigationGuard />
              <ServiceWorkerRegistration />
              <TrayAutoConnect />
              {/* Browser install and web-push prompts stay off in the native
                  shell. The December reminder stays mounted so Capacitor iOS
                  can ask for APNs from the same card. */}
              <NativePushManager>
                <HideInNativeApp>
                  <InstallPrompt />
                  <PushPrompt />
                  <IOSInstallHint />
                </HideInNativeApp>
                <PushReminder />
              </NativePushManager>
            </HideOnEmbed>
          </ThemeProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
