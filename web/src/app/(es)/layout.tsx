import type { Viewport } from "next";
import type { ReactNode } from "react";
import { RootDocument, siteMetadata } from "@/components/RootDocument";
import { es } from "@/content/es";

export const metadata = siteMetadata(es);
export const viewport: Viewport = { themeColor: "#121314" };

export default function Layout({ children }: { children: ReactNode }) {
  return <RootDocument messages={es}>{children}</RootDocument>;
}
