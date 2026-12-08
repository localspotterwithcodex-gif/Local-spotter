"use client";

import React from "react";
import { AppHeader } from "@/components/navigation/AppHeader";
import { TopNav } from "@/components/navigation/TopNav";
import { BottomNav } from "@/components/navigation/BottomNav";
import { SiteFooter } from "@/components/navigation/SiteFooter";

export const ConsumerLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <div className="min-h-screen flex flex-col bg-ls-bg">
      <div className="md:hidden">
        <AppHeader />
      </div>
      <TopNav />

      <main className="flex-1 max-w-7xl w-full mx-auto pb-28 md:pb-12 px-4 md:px-6 pt-4 md:pt-8">
        {children}
      </main>

      <SiteFooter />
      <BottomNav />
    </div>
  );
};
