import type { Viewport } from "next";
import type { ReactNode } from "react";
import { RootDocument, siteMetadata } from "@/components/RootDocument";
import { en } from "@/content/en";

export const metadata = siteMetadata(en);
export const viewport: Viewport = { themeColor: "#121314" };

export default function Layout({ children }: { children: ReactNode }) {
  return <RootDocument messages={en}>{children}</RootDocument>;
}
