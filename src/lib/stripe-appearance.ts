import type { Appearance } from "@stripe/stripe-js";

/**
 * Stripe's card form in Suprah's own light and dark colours (2026-12-02).
 *
 * The form is drawn by Stripe in its own frame, so it can't read Suprah's
 * theme colours by itself. Before, it was always Stripe's light look, so in
 * dark mode its dark grey labels sat on Suprah's dark window.
 *
 * The colours are Suprah's theme colours from globals.css (--popover,
 * --popover-foreground, --muted-foreground and --input, in :root and .dark),
 * turned into plain colour codes because Stripe needs those; the dark input
 * border is blended over the dark background. The website tests recompute
 * them from globals.css, so a theme change can't leave them behind. Error text
 * keeps Stripe's own red, which is easier to read than Suprah's on white.
 */
export const STRIPE_FORM_COLORS = {
  light: { background: "#ffffff", text: "#313e38", textSecondary: "#5c6375", border: "#c3d0da" },
  dark: { background: "#12161f", text: "#e9f0f5", textSecondary: "#798093", border: "#3d424a" },
} as const;

export type SuprahTheme = keyof typeof STRIPE_FORM_COLORS;

export function stripeFormAppearance(theme: SuprahTheme): Appearance {
  const c = STRIPE_FORM_COLORS[theme] ?? STRIPE_FORM_COLORS.light;
  return {
    theme: theme === "dark" ? "night" : "stripe",
    variables: {
      colorPrimary: "#2563EB",
      colorBackground: c.background,
      colorText: c.text,
      colorTextSecondary: c.textSecondary,
      colorTextPlaceholder: c.textSecondary,
      borderRadius: "8px",
      fontSizeBase: "14px",
    },
    rules: {
      ".Label": { color: c.text },
      ".Input": { border: `1px solid ${c.border}` },
      ".Tab": { border: `1px solid ${c.border}` },
    },
  };
}
