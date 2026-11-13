import type { Metadata } from "next";
import { NAV_ITEMS } from "@/features/navigation/nav-items";
import { TemplatesScreen } from "@/features/templates/templates-screen";

export const metadata: Metadata = { title: NAV_ITEMS.templates.label };

export default function TemplatesPage() {
  return <TemplatesScreen />;
}
