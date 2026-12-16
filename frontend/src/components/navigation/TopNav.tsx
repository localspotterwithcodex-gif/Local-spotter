"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ShoppingBag, Heart, Search, Store, ShieldCheck, LogOut, MessageCircle, Bell, ChevronDown, Package, User } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { useCart } from "@/features/cart/CartContext";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { useLocale } from "@/i18n/LocaleContext";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { ShopRegistrationModal } from "@/components/modals/ShopRegistrationModal";
import { api } from "@/lib/api";
import { useApiResource } from "@/lib/hooks/useApiResource";
import { usePolling } from "@/lib/hooks/usePolling";

const badge = (n: number) => (
  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-ls-pink text-ls-navy text-[10px] font-extrabold flex items-center justify-center ring-2 ring-white">
    {n > 99 ? "99+" : n}
  </span>
);

/**
 * Desktop header (md and up), after the design HTML: logo, pill search that opens
 * the catalogue with ?q=, icon buttons with count badges, avatar menu and
 * "Open your shop"; the second row is the category bar (product categories
 * from the API, then workshops, shop routes and shops). Mobile keeps AppHeader + BottomNav.
 */
export const TopNav: React.FC = () => {
  const pathname = usePathname();
  const router = useRouter();
  const { user, role, isAuthenticated, logout } = useAuth();
  const { itemCount } = useCart();
  const { t } = useLocale();
  const [query, setQuery] = useState("");
  const [joinOpen, setJoinOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const isConsumerSide = role !== "BUSINESS_OWNER" && role !== "SUPER_ADMIN";
  const isMember = isAuthenticated && user?.isGuest !== true;
  const hasChat = isMember && role !== "SUPER_ADMIN";
  const chatUnread = usePolling(hasChat ? "chat:unread" : null, () => api.getChatUnreadCount(), 30000);
  const notes = usePolling(isMember ? "notifications:unread" : null, () => api.getNotifications(), 60000);
  const categories = useApiResource("product-categories", () => api.getProductCategories());

  // Close the avatar menu after navigating (state adjusted during render, not in an effect).
  const [menuPath, setMenuPath] = useState(pathname);
  if (pathname !== menuPath) {
    setMenuPath(pathname);
    setMenuOpen(false);
  }
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    router.push(q ? `/products?q=${encodeURIComponent(q)}` : "/products");
  };

  const iconLink = "relative w-10 h-10 rounded-full text-ls-navy flex items-center justify-center hover:bg-ls-pink-light transition-colors";
  const sections = [
    ...(categories.data ?? []).slice(0, 8).map((c) => ({ label: c.name, href: `/products?category=${encodeURIComponent(c.name)}`, base: "/products" })),
    { label: t("nav.workshops"), href: "/workshops", base: "/workshops" },
    { label: t("nav.shopRoutes"), href: "/shoproutes", base: "/shoproutes" },
    { label: t("nav.map"), href: "/map", base: "/map" },
    { label: t("nav.localShops"), href: "/businesses", base: "/businesses" },
  ];
  const accountHref = role === "BUSINESS_OWNER" ? "/owner/settings" : role === "SUPER_ADMIN" ? "/admin" : "/account";
  const menuLinks = isConsumerSide
    ? [
        { label: t("nav.account"), href: "/account", icon: User },
        { label: t("manage.nav.orders"), href: "/account/orders", icon: Package },
        { label: t("site.favorites"), href: "/account/favorites", icon: Heart },
      ]
    : [{ label: t("nav.account"), href: accountHref, icon: User }];

  return (
    <header className="hidden md:block bg-white border-b border-ls-line sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 lg:px-6 pt-3 flex flex-col">
        <div className="flex items-center gap-3 lg:gap-5">
          <Link href="/" className="shrink-0 hover:opacity-90 transition-opacity" aria-label="LocalSpotter">
            <BrandLogo className="h-10 w-auto" />
          </Link>

          <form
            role="search"
            onSubmit={submit}
            className="flex-1 min-w-0 max-w-2xl flex items-center h-11 rounded-full bg-[#F4EEF1] border border-transparent focus-within:border-ls-navy focus-within:bg-white transition-colors"
          >
            <Search className="w-[18px] h-[18px] text-ls-muted ml-4 shrink-0" aria-hidden="true" />
            <label htmlFor="site-search" className="sr-only">
              {t("site.search.label")}
            </label>
            <input
              id="site-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("site.search.placeholder")}
              className="flex-1 min-w-0 h-full bg-transparent px-3 text-sm text-ls-navy placeholder:text-ls-muted focus:outline-none"
            />
            <button type="submit" className="h-9 mr-1 px-4 rounded-full bg-ls-navy text-white text-[13px] font-bold hover:bg-[#152744]">
              {t("site.search.submit")}
            </button>
          </form>

          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            {hasChat && (
              <Link href="/chat" className={iconLink} aria-label={t("manage.nav.chat")}>
                <MessageCircle className="w-5 h-5" />
                {(chatUnread.data ?? 0) > 0 && badge(chatUnread.data ?? 0)}
              </Link>
            )}
            {isMember && (
              <Link href="/notifications" className={iconLink} aria-label={t("site.notifications")}>
                <Bell className="w-5 h-5" />
                {(notes.data?.unreadCount ?? 0) > 0 && badge(notes.data?.unreadCount ?? 0)}
              </Link>
            )}
            {isConsumerSide && isMember && (
              <Link href="/account/favorites" className={iconLink} aria-label={t("site.favorites")}>
                <Heart className="w-5 h-5" />
              </Link>
            )}
            {isConsumerSide && (
              <Link href="/cart" className={iconLink} aria-label={t("nav2.cart")}>
                <ShoppingBag className="w-5 h-5" />
                {itemCount > 0 && badge(itemCount)}
              </Link>
            )}

            {role === "BUSINESS_OWNER" && (
              <Link href="/owner" aria-label={t("nav.businessDashboard")} className="h-10 ml-1 px-3 lg:px-4 rounded-full bg-ls-navy text-white text-sm font-bold hover:bg-[#152744] flex items-center gap-2">
                <Store className="w-4 h-4 text-ls-yellow" aria-hidden="true" />
                <span className="hidden lg:inline">{t("nav.businessDashboard")}</span>
              </Link>
            )}
            {role === "SUPER_ADMIN" && (
              <Link href="/admin" aria-label={t("nav.admin")} className="h-10 ml-1 px-3 lg:px-4 rounded-full bg-ls-navy text-white text-sm font-bold hover:bg-[#152744] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-ls-pink" aria-hidden="true" />
                <span className="hidden lg:inline">{t("nav.admin")}</span>
              </Link>
            )}

            {!isAuthenticated ? (
              <>
                <Link href="/login" className="h-10 px-3 rounded-full text-ls-navy text-sm font-bold hover:bg-ls-pink-light flex items-center">
                  {t("nav.login")}
                </Link>
                <Link href="/signup" className="hidden lg:flex h-10 px-4 rounded-full border border-ls-border bg-white text-ls-navy text-sm font-bold hover:border-ls-navy items-center">
                  {t("site.signup")}
                </Link>
              </>
            ) : (
              <div ref={menuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((o) => !o)}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  aria-label={user?.name ?? t("nav.account")}
                  className="flex items-center gap-1 h-10 pl-0.5 pr-2 rounded-full hover:bg-ls-pink-light"
                >
                  <span className="w-9 h-9 shrink-0 rounded-full bg-ls-yellow text-ls-navy flex items-center justify-center text-sm font-extrabold overflow-hidden">
                    {user?.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={user.avatarUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      user?.name?.charAt(0).toUpperCase()
                    )}
                  </span>
                  <ChevronDown className="w-4 h-4 text-ls-navy" aria-hidden="true" />
                </button>
                {menuOpen && (
                  <div role="menu" className="absolute right-0 top-12 w-60 rounded-2xl bg-white border border-ls-line shadow-ls-card p-2">
                    <p className="px-3 pt-2 pb-2.5 text-sm font-extrabold text-ls-navy truncate border-b border-ls-line mb-1">{user?.name}</p>
                    {menuLinks.map(({ label, href, icon: Icon }) => (
                      <Link key={href} role="menuitem" href={href} className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-ls-navy hover:bg-ls-bg">
                        <Icon className="w-4 h-4 text-ls-muted" aria-hidden="true" />
                        {label}
                      </Link>
                    ))}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={logout}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-[#C0392B] hover:bg-[#FBEAEA]"
                    >
                      <LogOut className="w-4 h-4" aria-hidden="true" />
                      {t("account.logout")}
                    </button>
                  </div>
                )}
              </div>
            )}

            {isConsumerSide && (
              <button type="button" onClick={() => setJoinOpen(true)} aria-label={t("site.openShop")} className="h-10 ml-1 px-3 lg:px-4 rounded-full bg-ls-pink text-ls-navy text-sm font-bold hover:bg-ls-pink-hover flex items-center gap-2">
                <Store className="w-4 h-4" aria-hidden="true" />
                <span className="hidden lg:inline">{t("site.openShop")}</span>
              </button>
            )}
            <LanguageSwitcher />
          </div>
        </div>

        <nav aria-label={t("site.categories")} className="flex gap-6 mt-1 overflow-x-auto no-scrollbar">
          {sections.map((s) => {
            const active = s.base === "/products" ? false : pathname.startsWith(s.base);
            return (
              <Link
                key={s.href}
                href={s.href}
                aria-current={active ? "page" : undefined}
                className={`py-3 text-[13px] whitespace-nowrap border-b-2 transition-colors ${
                  active ? "border-ls-pink font-extrabold text-ls-navy" : "border-transparent font-semibold text-ls-ink-2 hover:text-ls-navy hover:border-ls-line"
                }`}
              >
                {s.label}
              </Link>
            );
          })}
        </nav>
      </div>
      <ShopRegistrationModal isOpen={joinOpen} onClose={() => setJoinOpen(false)} />
    </header>
  );
};
