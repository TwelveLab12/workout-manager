import type { Metadata } from "next";
import { AccountScreen } from "@/features/account/account-screen";
import { NAV_ITEMS } from "@/features/navigation/nav-items";

export const metadata: Metadata = { title: NAV_ITEMS.settings.label };

export default function SettingsPage() {
  return <AccountScreen />;
}
