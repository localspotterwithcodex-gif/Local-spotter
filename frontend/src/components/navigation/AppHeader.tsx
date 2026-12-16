"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, ShoppingBag, LogOut, X, Store, MapPin, Map as MapIcon, Calendar, Home, MessageCircle, Bell, Heart, UserRound } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { useLocale } from "@/i18n/LocaleContext";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { ownerSidebarLinks } from "@/components/navigation/OwnerSidebar";
import { adminNavLinks } from "@/components/navigation/adminLinks";

interface AppHeaderProps {
  /** Page heading, shown left-aligned under the header bar like the Figma "Settings" / "Shopping Route" screens. */
  title?: string;
  showBack?: boolean;
  onMenuClick?: () => void;
}

/**
 * Mobile header from the Figma app frames: pale-pink bar with rounded bottom
 * corners, hamburger on the left, logo, and the avatar on the right. The
 * hamburger opens a side menu with every page the signed-in role can reach.
 */
export const AppHeader: React.FC<AppHeaderProps> = ({ title, onMenuClick }) => {
  const { user, isAuthenticated, role, logout } = useAuth();
  const { t } = useLocale();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // Close the menu after navigating (state adjusted during render, not in an effect).
  const [menuPath, setMenuPath] = useState(pathname);
  if (pathname !== menuPath) {
    setMenuPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const browse = [
    { label: t("manage.nav.home"), href: "/", icon: Home },
    { label: t("nav.products"), href: "/products", icon: ShoppingBag },
    { label: t("nav.localShops"), href: "/businesses", icon: Store },
    { label: t("nav.shopRoutes"), href: "/shoproutes", icon: MapPin },
    { label: t("nav.map"), href: "/map", icon: MapIcon },
    { label: t("nav.workshops"), href: "/workshops", icon: Calendar },
  ];
  // Consumers have no chat tab in the bottom nav (design): messages, notifications and favourites live here.
  const consumerLinks =
    isAuthenticated && user?.isGuest !== true
      ? [
          { label: t("manage.nav.chat"), href: "/chat", icon: MessageCircle },
          { label: t("site.notifications"), href: "/notifications", icon: Bell },
          { label: t("site.favorites"), href: "/account/favorites", icon: Heart },
        ]
      : [];
  const roleLinks =
    role === "BUSINESS_OWNER" ? ownerSidebarLinks(t) : role === "SUPER_ADMIN" ? adminNavLinks(t) : consumerLinks;

  const initial = user?.name?.charAt(0).toUpperCase() || "U";
  const home = role === "BUSINESS_OWNER" ? "/owner" : role === "SUPER_ADMIN" ? "/admin" : "/account";

  const renderLink = (link: { label: string; href: string; icon: React.ComponentType<{ className?: string }> }) => {
    const Icon = link.icon;
    const active = link.href === "/" ? pathname === "/" : pathname === link.href || (link.href !== "/owner" && link.href !== "/admin" && pathname.startsWith(link.href));
    return (
      <Link
        key={link.href}
        href={link.href}
        className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold ${active ? "bg-ls-pink-light text-ls-accent-text" : "text-ls-navy hover:bg-ls-bg"}`}
      >
        <Icon className={`w-5 h-5 ${active ? "text-ls-accent-text" : "text-ls-muted"}`} />
        {link.label}
      </Link>
    );
  };

  return (
    <>
      <header className="w-full bg-ls-pink-light pt-4 pb-4 px-4 rounded-b-[20px] relative z-30">
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 max-w-[428px] mx-auto">
          <div className="flex items-center">
            <button
              type="button"
              onClick={() => {
                setOpen(true);
                onMenuClick?.();
              }}
              className="w-10 h-10 rounded-xl bg-white flex items-center justify-center shadow-[0_2px_8px_rgba(10,24,46,0.08)]"
              aria-label={t("nav2.openMenu")}
              aria-expanded={open}
            >
              <Menu className="w-5 h-5 text-ls-navy" />
            </button>
          </div>
          <Link href="/" className="flex items-center shrink-0 hover:opacity-90 transition-opacity" aria-label="LocalSpotter">
            <BrandLogo className="h-8 w-auto" />
          </Link>

          <div className="flex items-center justify-end gap-1.5">
            <LanguageSwitcher />
            {isAuthenticated ? (
              <Link
                href={home}
                aria-label={user?.name ?? t("nav.account")}
                className="w-9 h-9 shrink-0 rounded-full bg-ls-yellow text-ls-navy flex items-center justify-center text-sm font-bold overflow-hidden"
              >
                {user?.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={user.avatarUrl} alt={user.name} className="w-full h-full object-cover" />
                ) : (
                  initial
                )}
              </Link>
            ) : (
              <Link href="/login" aria-label={t("nav.login")} className="w-9 h-9 shrink-0 rounded-full bg-white text-ls-navy flex items-center justify-center shadow-[0_2px_8px_rgba(10,24,46,0.08)]">
                <UserRound className="w-5 h-5" aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      </header>

      {title && (
        <div className="max-w-[428px] mx-auto w-full px-4 pt-4">
          <h1 className="text-lg font-bold font-rubik text-ls-navy">{title}</h1>
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label={t("manage.nav.menu")}>
          <button type="button" className="absolute inset-0 bg-black/40" aria-label={t("manage.nav.close")} onClick={() => setOpen(false)} />
          <aside className="absolute left-0 top-0 bottom-0 w-72 max-w-[85vw] bg-white rounded-r-3xl shadow-xl flex flex-col">
            <div className="flex items-center justify-between bg-ls-pink-light rounded-tr-3xl px-4 py-4">
              <BrandLogo className="h-8 w-auto" />
              <button type="button" onClick={() => setOpen(false)} className="p-2 rounded-full hover:bg-black/5" aria-label={t("manage.nav.close")}>
                <X className="w-5 h-5 text-ls-navy" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {browse.map(renderLink)}
              {roleLinks.length > 0 && <div className="my-2 border-t border-[#EAEAEA]" />}
              {roleLinks.map(renderLink)}
            </nav>
            <div className="p-3 border-t border-[#EAEAEA]">
              {isAuthenticated ? (
                <button type="button" onClick={logout} className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold text-[#ED4C5C] hover:bg-[#F2D9DE]/40">
                  <LogOut className="w-5 h-5" /> {t("account.logout")}
                </button>
              ) : (
                <Link href="/login" className="block text-center px-4 py-3 rounded-xl text-sm font-bold text-ls-navy bg-ls-pink">
                  {t("nav.login")}
                </Link>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
};
