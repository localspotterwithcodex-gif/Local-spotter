"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Package, MessageCircle, Settings, Users, Search, ShoppingBag, User, type LucideIcon } from "lucide-react";
import { useCart } from "@/features/cart/CartContext";
import { useAuth } from "@/features/auth/AuthContext";
import { useLocale } from "@/i18n/LocaleContext";
import { api } from "@/lib/api";
import { usePolling } from "@/lib/hooks/usePolling";

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Extra path prefixes that also mark this tab as active. */
  match?: string[];
}

/**
 * Mobile bottom navigation, as drawn in the Figma app frames: four icon-only
 * tabs on a white bar with rounded top corners, the active tab in the brand
 * magenta with a dot underneath, and a home-indicator bar at the bottom.
 * Everything else (browse pages, account, owner tools) is in the header menu.
 */
export const BottomNav: React.FC = () => {
  const pathname = usePathname();
  const { role, isAuthenticated } = useAuth();
  const { t } = useLocale();
  const { itemCount } = useCart();
  // Unread chat badge; only polled for roles that have a Chat tab.
  // Consumers reach chat from the header menu (design bottom nav: Home, Search, Cart, Orders, Profile).
  const hasChat = role === "BUSINESS_OWNER";
  const unread = usePolling(hasChat && isAuthenticated ? "chat:unread" : null, () => api.getChatUnreadCount(), 30000);
  const unreadCount = hasChat ? (unread.data ?? 0) : 0;

  let items: NavItem[];
  if (role === "SUPER_ADMIN") {
    items = [
      { label: t("manage.nav.admin.overview"), href: "/admin", icon: Home },
      { label: t("manage.nav.admin.users"), href: "/admin/users", icon: Users },
      { label: t("manage.nav.admin.orders"), href: "/admin/orders", icon: Package },
      { label: t("manage.nav.settings"), href: "/admin/subscriptions", icon: Settings },
    ];
  } else if (role === "BUSINESS_OWNER") {
    items = [
      { label: t("manage.nav.home"), href: "/owner", icon: Home, match: ["/owner/products", "/owner/workshops"] },
      { label: t("manage.nav.orders"), href: "/owner/orders", icon: Package },
      { label: t("manage.nav.chat"), href: "/chat", icon: MessageCircle },
      {
        label: t("manage.nav.settings"),
        href: "/owner/settings",
        icon: Settings,
        match: ["/owner/subscription", "/owner/payouts", "/owner/shoproutes", "/notifications", "/terms", "/help"],
      },
    ];
  } else {
    items = [
      { label: t("manage.nav.home"), href: "/", icon: Home, match: ["/businesses", "/workshops", "/shoproutes"] },
      { label: t("site.search.label"), href: "/products", icon: Search },
      { label: t("site.nav.cart"), href: "/cart", icon: ShoppingBag, match: ["/checkout"] },
      { label: t("manage.nav.orders"), href: isAuthenticated ? "/account/orders" : "/login", icon: Package },
      { label: t("site.profile"), href: isAuthenticated ? "/account" : "/login", icon: User, match: ["/account", "/notifications", "/chat", "/terms", "/help"] },
    ];
  }

  const isActive = (item: NavItem) => {
    if (item.href === "/") return pathname === "/" || (item.match ?? []).some((p) => pathname.startsWith(p));
    const prefixes = [item.href, ...(item.match ?? [])];
    return prefixes.some((p) => (p === "/owner" || p === "/admin" ? pathname === p : pathname.startsWith(p)));
  };

  // /account/orders belongs to the Orders tab, not the Profile/Settings tab.
  const active = items.map(isActive);
  const last = active.length - 1;
  if (active[last] && active.slice(0, last).some(Boolean)) active[last] = false;

  return (
    <nav
      aria-label={t("manage.nav.menu")}
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 ls-bottom-nav h-[76px] px-3 pt-2 pb-[env(safe-area-inset-bottom)] flex flex-col items-center"
    >
      <div className="w-full max-w-[428px] flex items-start justify-around">
        {items.map((item, i) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              aria-current={active[i] ? "page" : undefined}
              className="flex flex-col items-center gap-0.5 w-16 py-1"
            >
              <span className="relative">
                <Icon className={`w-[22px] h-[22px] ${active[i] ? "text-ls-navy" : "text-ls-muted"}`} strokeWidth={active[i] ? 2.4 : 1.8} aria-hidden="true" />
                {item.href === "/cart" && itemCount > 0 && (
                  <span className="absolute -top-1 -right-1.5 min-w-4 h-4 px-1 rounded-full bg-ls-pink text-ls-navy text-[9px] font-extrabold flex items-center justify-center" aria-hidden="true">
                    {itemCount > 9 ? "9+" : itemCount}
                  </span>
                )}
                {item.href === "/chat" && unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1.5 min-w-4 h-4 px-1 rounded-full bg-[#ED4C5C] text-white text-[9px] font-bold flex items-center justify-center" aria-hidden="true">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </span>
              <span className={`text-[11px] whitespace-nowrap ${active[i] ? "font-extrabold text-ls-navy" : "font-semibold text-ls-muted"}`}>{item.label}</span>
              <span className={`w-1 h-1 rounded-full ${active[i] ? "bg-ls-pink" : "bg-transparent"}`} />
            </Link>
          );
        })}
      </div>
    </nav>
  );
};
