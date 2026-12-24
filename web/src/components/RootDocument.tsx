import type { Metadata } from "next";
import { Saira_Extra_Condensed } from "next/font/google";
import type { ReactNode } from "react";
import { MessagesProvider } from "@/content/MessagesProvider";
import type { Messages } from "@/content/messages";
import { isDemo } from "@/lib/site-mode";
import { DemoBanner } from "./DemoBanner";
import "@/app/globals.css";

const display = Saira_Extra_Condensed({ subsets: ["latin"], weight: "800", variable: "--font-display" });

export function siteMetadata({ site }: Messages): Metadata {
  return {
    title: site.title,
    description: site.description,
    robots: isDemo ? { index: false, follow: false } : undefined,
  };
}

/** Shared by the root layout of each language, so <html lang> is always right. */
export function RootDocument({ messages, children }: { messages: Messages; children: ReactNode }) {
  const { lang, pieces, viewer } = messages;
  return (
    <html lang={messages.lang} className={display.variable}>
      <body>
        <DemoBanner text={messages.site.demoBanner} />
        <MessagesProvider messages={{ lang, pieces, viewer }}>{children}</MessagesProvider>
      </body>
    </html>
  );
}
