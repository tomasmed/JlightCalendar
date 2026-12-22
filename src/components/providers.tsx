"use client";

import React, { useEffect } from "react";
import { SessionProvider } from "next-auth/react";
import { getSavedTheme, applyTheme } from "@/lib/theme";
import { getSavedLocale, applyLocale } from "@/lib/i18n";
import { ChristmasSpiritOverlay } from "@/components/christmas-spirit-overlay";

export function Providers({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    // Apply saved per-device theme (or default to 'mocha') and locale (or 'en') on app boot
    const currentTheme = getSavedTheme();
    applyTheme(currentTheme);
    const currentLocale = getSavedLocale();
    applyLocale(currentLocale);
  }, []);

  return (
    <SessionProvider>
      <ChristmasSpiritOverlay />
      {children}
    </SessionProvider>
  );
}
