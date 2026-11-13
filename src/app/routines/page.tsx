import type { Metadata } from "next";
import { TemplatesScreen } from "@/features/templates/templates-screen";

export const metadata: Metadata = { title: "Routines" };

export default function TemplatesPage() {
  return <TemplatesScreen />;
}
