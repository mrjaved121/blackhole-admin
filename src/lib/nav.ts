import {
  LayoutDashboard,
  Users,
  ArrowLeftRight,
  Gamepad2,
  LifeBuoy,
  Wallet,
  BarChart3,
  ScrollText,
  ShieldCheck,
  Siren,
  Trophy,
} from "lucide-react";

export const NAV_ITEMS = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/players", label: "Players", icon: Users },
  { href: "/dashboard/transactions", label: "Transactions", icon: ArrowLeftRight },
  { href: "/dashboard/games", label: "Games", icon: Gamepad2 },
  { href: "/dashboard/rewards", label: "Rewards", icon: Trophy },
  { href: "/dashboard/news", label: "Help & Support", icon: LifeBuoy },
  { href: "/dashboard/how-to-buy", label: "How to Buy", icon: Wallet },
  { href: "/dashboard/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/dashboard/platform", label: "Platform Controls", icon: Siren },
  { href: "/dashboard/admins", label: "Admins", icon: ShieldCheck },
  { href: "/dashboard/audit-log", label: "Audit Log", icon: ScrollText },
] as const;
