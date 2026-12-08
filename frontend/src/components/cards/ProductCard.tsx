"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Heart, Star, ShoppingBag } from "lucide-react";
import { Product } from "@/types/product";
import { useFormat } from "@/i18n/useFormat";
import { useLocale } from "@/i18n/LocaleContext";
import { useFavorites } from "@/features/favorites/FavoritesContext";
import { pastelFor } from "@/lib/utils";

interface ProductCardProps {
  product: Product;
  /** Hide the shop line (used on the shop's own page). */
  hideShop?: boolean;
}

/** Product tile: 4:5 photo with a favourite button, shop, title, price and rating. */
export const ProductCard: React.FC<ProductCardProps> = ({ product, hideShop = false }) => {
  const f = useFormat();
  const { t } = useLocale();
  const router = useRouter();
  const { canFavorite, isFavorite, toggle } = useFavorites();
  const isLiked = isFavorite("product", product.id);
  // Server count + the change made by this user on this card (the count is not re-fetched).
  const [delta, setDelta] = React.useState(0);
  const likeCount = Math.max(0, product.likeCount + delta);

  const toggleLike = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!canFavorite) {
      router.push(`/login?redirectTo=${encodeURIComponent(`/products/${product.id}`)}`);
      return;
    }
    const next = await toggle("product", product.id);
    if (next !== null) setDelta((d) => d + (next ? 1 : -1));
  };

  // No stock photo fallback: a product without photos shows a neutral placeholder.
  const imageSrc = product.images && product.images.length > 0 ? product.images[0] : null;
  const onSale = product.compareAtPrice != null && product.compareAtPrice > product.price;

  return (
    <Link href={`/products/${product.id}`} className="group flex flex-col gap-2.5 min-w-0 rounded-2xl focus-visible:outline-offset-4">
      <div className={`relative aspect-[4/5] w-full rounded-[14px] overflow-hidden ${pastelFor(product.id)}`}>
        {imageSrc ? (
          <Image
            src={imageSrc}
            alt={product.name}
            fill
            className="object-cover group-hover:scale-[1.03] transition-transform duration-300"
            sizes="(max-width: 768px) 50vw, (max-width: 1280px) 25vw, 220px"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-ls-navy/35" aria-hidden="true">
            <ShoppingBag className="w-9 h-9" strokeWidth={1.5} />
          </div>
        )}

        {onSale && (
          <span className="absolute left-2.5 top-2.5 px-2.5 py-1 rounded-full bg-ls-yellow text-ls-navy text-[11px] font-extrabold">{t("cards.sale")}</span>
        )}

        <button
          type="button"
          onClick={toggleLike}
          aria-pressed={isLiked}
          aria-label={isLiked ? t("favorites.remove") : t("favorites.add")}
          className="absolute right-2.5 bottom-2.5 h-8 min-w-8 px-2.5 rounded-full bg-white/95 text-ls-navy text-xs font-bold flex items-center justify-center gap-1 shadow-ls-float hover:scale-105 transition-transform"
        >
          <Heart className={`w-4 h-4 text-ls-like ${isLiked ? "fill-ls-like" : ""}`} aria-hidden="true" />
          {likeCount > 0 && <span>{likeCount}</span>}
        </button>
      </div>

      {!hideShop && (
        <div className="flex items-center gap-1.5 min-w-0">
          {product.businessLogoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={product.businessLogoUrl} alt="" aria-hidden="true" className="w-5 h-5 shrink-0 rounded-full object-cover border border-ls-line" />
          ) : (
            <span aria-hidden="true" className="w-5 h-5 shrink-0 rounded-full bg-ls-pink-light text-ls-navy text-[10px] font-extrabold flex items-center justify-center">
              {product.businessName.charAt(0).toUpperCase()}
            </span>
          )}
          <span className="text-xs font-bold text-ls-muted truncate">{product.businessName}</span>
        </div>
      )}

      <h3 className="text-sm font-bold text-ls-navy line-clamp-2 leading-[1.35]">{product.name}</h3>

      <div className="flex items-baseline gap-2 flex-wrap">
        <span className="text-base font-extrabold text-ls-navy">{f.currency(product.price)}</span>
        {onSale && <span className="text-[13px] text-ls-muted line-through">{f.currency(product.compareAtPrice as number)}</span>}
      </div>

      {product.reviewCount > 0 && (
        <div className="flex items-center gap-1 text-xs">
          <Star className="w-3.5 h-3.5 fill-ls-yellow text-ls-yellow" aria-hidden="true" />
          <span className="font-bold text-ls-navy">{f.number(product.rating, { maximumFractionDigits: 1 })}</span>
          <span className="text-ls-muted">({product.reviewCount})</span>
        </div>
      )}
    </Link>
  );
};
