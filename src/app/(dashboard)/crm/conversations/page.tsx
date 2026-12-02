"use client";

import { useTheme } from "@/context/ThemeContext";
import { injectSS4Styles } from "@/lib/ss4-styles";
import { LeadsTab } from "@/components/LeadsTab";

injectSS4Styles();

export default function CommsPage() {
  const { theme } = useTheme();

  return (
    <div className="ss4 flex h-full flex-col overflow-hidden" data-theme={theme}>
      <div className="relative flex-1 overflow-hidden">
        <div className="absolute inset-0 flex flex-col">
          <LeadsTab />
        </div>
      </div>
    </div>
  );
}
