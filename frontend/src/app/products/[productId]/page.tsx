"use client";

import React, { useEffect, useState, use } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { Star, Heart, ShoppingBag, ExternalLink, Store, Check, ShieldCheck, ChevronRight } from "lucide-react";
import { ShareButton } from "@/components/ui/ShareButton";
import { rememberProduct } from "@/features/recentlyViewed";
import { pastelFor } from "@/lib/utils";
import { ConsumerLayout } from "@/layouts/ConsumerLayout";
import { Button } from "@/components/ui/Button";
import { LoadingState } from "@/components/feedback/LoadingState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { api } from "@/lib/api";
import { PRODUCT_SIZES, ProductSize } from "@/types/product";
import { useApiResource } from "@/lib/hooks/useApiResource";
import { useErrorMessage } from "@/lib/hooks/useErrorMessage";
import { useLocale } from "@/i18n/LocaleContext";
import { useFormat } from "@/i18n/useFormat";
import { useAuth } from "@/features/auth/AuthContext";
import { useCart } from "@/features/cart/CartContext";
import { useFavorites } from "@/features/favorites/FavoritesContext";

export default function ProductDetailPage({ params }: { params: Promise<{ productId: string }> }) {
  const { productId } = use(params);
  const { t } = useLocale();
  const f = useFormat();
  const errMsg = useErrorMessage();
  const { addItem } = useCart();
  const { isAuthenticated, role } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const { canFavorite, isFavorite, toggle: toggleFavorite } = useFavorites();

  const { data: product, error, loading: isLoading, reload } = useApiResource(`product:${productId}`, () =>
    api.getProductById(productId)
  );
  // Count one view per product per browser tab session (the backend also de-duplicates and ignores the owner).
  const viewedId = product?.id;
  useEffect(() => {
    if (!viewedId) return;
    try {
      const key = `viewed:${viewedId}`;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      /* storage unavailable: let the backend de-duplicate */
    }
    api.recordProductView(viewedId).catch(() => undefined);
  }, [viewedId]);
  // "Recently viewed" on the home page (kept in this browser only).
  useEffect(() => {
    if (product) rememberProduct(product);
  }, [product]);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  // null = nothing chosen yet; the first variant is used as the default.
  const [pickedSize, setPickedSize] = useState<ProductSize | null>(null);
  const [pickedColor, setPickedColor] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [isAdded, setIsAdded] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const variants = product?.variants ?? [];
  const selectedSize = pickedSize ?? variants[0]?.size ?? null;
  const selectedColor = pickedColor ?? variants[0]?.colorName ?? null;

  const handleAddToCart = async () => {
    if (!product) return;
    // Visitors who are not signed in keep the cart in their browser; it moves into the account cart at checkout/login.
    if (isAuthenticated && role !== "CONSUMER") {
      setAddError(t("products.detail.onlyConsumers"));
      return;
    }

    let variantId: string | undefined;
    if (variants.length > 0) {
      const match = variants.find(
        (v) => (v.size ?? null) === selectedSize && (v.colorName ?? null) === selectedColor
      );
      if (!match) {
        setAddError(t("products.detail.variantUnavailable"));
        return;
      }
      variantId = match.id;
    }
    const variantLabel = variantId ? [selectedSize, selectedColor].filter(Boolean).join(" / ") || undefined : undefined;
    const unitPrice = (variantId ? variants.find((v) => v.id === variantId)?.price : undefined) ?? product.price;

    setIsAdding(true);
    setAddError(null);
    try {
      await addItem({
        businessId: product.businessId,
        productId: product.id,
        variantId,
        quantity,
        snapshot: { name: product.name, image: product.images[0] ?? "", price: unitPrice, businessName: product.businessName, variantLabel },
      });
      setIsAdded(true);
      window.setTimeout(() => setIsAdded(false), 2500);
    } catch (err) {
      setAddError(errMsg(err));
    } finally {
      setIsAdding(false);
    }
  };

  if (isLoading) {
    return (
      <ConsumerLayout>
        <LoadingState label={t("products.detail.loading")} />
      </ConsumerLayout>
    );
  }

  if (error) {
    return (
      <ConsumerLayout>
        <ErrorState title={t("products.detail.unavailable")} message={error} onRetry={reload} />
      </ConsumerLayout>
    );
  }

  if (!product) {
    return (
      <ConsumerLayout>
        <ErrorState
          title={t("products.detail.notFound")}
          message={t("products.detail.notFoundDesc")}
        />
      </ConsumerLayout>
    );
  }

  const allSizes: ProductSize[] = [...PRODUCT_SIZES];
  const sizes = allSizes.filter((sz) => variants.some((v) => v.size === sz));
  const colorVariants = variants.filter(
    (v, idx) => v.colorName && variants.findIndex((o) => o.colorName === v.colorName) === idx
  );

  const liked = isFavorite("product", product.id);
  const onLike = async () => {
    if (!canFavorite) {
      router.push(`/login?redirectTo=${encodeURIComponent(pathname)}`);
      return;
    }
    await toggleFavorite("product", product.id);
    reload(); // the like count comes from the server
  };
  const onSale = product.compareAtPrice != null && product.compareAtPrice > product.price;
  const discount = onSale ? Math.round((1 - product.price / (product.compareAtPrice as number)) * 100) : 0;
  const addLabel = isAdded ? (
    <>
      <Check className="w-5 h-5" /> {t("products.detail.added")}
    </>
  ) : (
    <>
      <ShoppingBag className="w-5 h-5" /> {t("products.detail.addToCart")}
    </>
  );

  return (
    <ConsumerLayout>
      <div className="flex flex-col gap-5 pb-20 md:pb-0">
        <nav aria-label={t("site.breadcrumb")} className="flex items-center gap-1.5 text-xs text-ls-muted">
          <Link href="/" className="hover:text-ls-navy">{t("manage.nav.home")}</Link>
          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          <Link href={product.category ? `/products?category=${encodeURIComponent(product.category)}` : "/products"} className="hover:text-ls-navy">
            {product.category || t("nav.products")}
          </Link>
          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="font-bold text-ls-navy truncate" aria-current="page">{product.name}</span>
        </nav>

        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_400px] md:grid-rows-[auto_1fr] gap-6 md:gap-8 items-start">
          {/* Gallery (max 3 images); on mobile the buy box follows it, then the description. */}
          <div className="flex flex-col gap-3 min-w-0 md:col-start-1 md:row-start-1">
              <div className={`relative aspect-square md:aspect-[4/3] w-full rounded-[20px] overflow-hidden ${pastelFor(product.id)}`}>
                {product.images[selectedImageIndex] ? (
                  <Image src={product.images[selectedImageIndex]} alt={product.name} fill className="object-cover" sizes="(max-width: 768px) 100vw, 800px" priority />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-ls-navy/30">
                    <ShoppingBag className="w-14 h-14" strokeWidth={1.25} />
                  </div>
                )}
                {onSale && (
                  <span className="absolute left-4 top-4 px-3 py-1 rounded-full bg-ls-yellow text-ls-navy text-xs font-extrabold">{t("cards.sale")}</span>
                )}
              </div>
              {product.images.length > 1 && (
                <div className="grid grid-cols-3 gap-3">
                  {product.images.slice(0, 3).map((img, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedImageIndex(idx)}
                      aria-pressed={selectedImageIndex === idx}
                      className={`relative aspect-[4/3] rounded-2xl overflow-hidden border-2 transition-all ${
                        selectedImageIndex === idx ? "border-ls-navy" : "border-transparent opacity-80 hover:opacity-100"
                      }`}
                    >
                      <Image src={img} alt={t("products.detail.thumbnailAlt")} fill className="object-cover" sizes="260px" />
                    </button>
                  ))}
                </div>
              )}
          </div>


          {/* RIGHT: sticky buy box */}
          <aside className="md:sticky md:top-32 md:col-start-2 md:row-start-1 md:row-span-2 flex flex-col gap-4">
            <div className="bg-white rounded-[20px] border border-ls-line p-5 md:p-6 flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link href={`/businesses/${product.businessId}`} className="inline-flex items-center gap-1.5 text-xs font-bold text-ls-muted hover:text-ls-navy">
                    <Store className="w-3.5 h-3.5" aria-hidden="true" />
                    {product.businessName}
                  </Link>
                  <h1 className="mt-1 font-rubik font-medium text-2xl md:text-[28px] leading-tight text-ls-navy">{product.name}</h1>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <ShareButton href={pathname} title={product.name} />
                  <button
                    type="button"
                    aria-pressed={liked}
                    aria-label={liked ? t("favorites.remove") : t("favorites.add")}
                    onClick={onLike}
                    className="w-10 h-10 rounded-full border border-ls-line flex items-center justify-center hover:border-ls-navy"
                  >
                    <Heart className={`w-[18px] h-[18px] text-ls-like ${liked ? "fill-ls-like" : ""}`} />
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-3 text-xs">
                {product.reviewCount > 0 && (
                  <span className="flex items-center gap-1">
                    <Star className="w-4 h-4 fill-ls-yellow text-ls-yellow" aria-hidden="true" />
                    <span className="font-bold text-ls-navy">{f.number(product.rating, { maximumFractionDigits: 1 })}</span>
                    <span className="text-ls-muted">({t("products.detail.reviews", { n: product.reviewCount })})</span>
                  </span>
                )}
                <span className="text-ls-muted">{t("products.detail.likes", { n: product.likeCount })}</span>
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="font-rubik text-[32px] leading-none text-ls-navy">{f.currency(product.price)}</span>
                  {onSale && (
                    <>
                      <span className="text-sm text-ls-muted line-through">{f.currency(product.compareAtPrice as number)}</span>
                      <span className="px-2 py-0.5 rounded-full bg-ls-yellow text-ls-navy text-xs font-extrabold">−{discount}%</span>
                    </>
                  )}
                </div>
                <span className="text-xs text-ls-muted">{t("products.detail.vatIncluded", { n: product.vatRate })}</span>
              </div>

              {colorVariants.length > 0 && (
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-bold text-ls-navy">{t("products.detail.color", { color: selectedColor ?? "" })}</span>
                  <div className="flex flex-wrap gap-2">
                    {colorVariants.map(
                      (v) =>
                        v.colorName && (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => setPickedColor(v.colorName || null)}
                            aria-pressed={selectedColor === v.colorName}
                            className={`h-9 pl-1.5 pr-3 rounded-full border text-xs font-bold text-ls-navy flex items-center gap-2 transition-colors ${
                              selectedColor === v.colorName ? "border-ls-navy bg-ls-pink-light" : "border-ls-border bg-white hover:border-ls-navy"
                            }`}
                          >
                            <span className="w-6 h-6 rounded-full border border-black/10" style={{ backgroundColor: v.colorHex || "#CCCCCC" }} aria-hidden="true" />
                            {v.colorName}
                          </button>
                        )
                    )}
                  </div>
                </div>
              )}

              {sizes.length > 0 && (
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-bold text-ls-navy">{t("products.detail.selectSize")}</span>
                  <div className="flex flex-wrap gap-2">
                    {sizes.map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setPickedSize(sz)}
                        aria-pressed={selectedSize === sz}
                        className={`min-w-12 h-10 px-3 rounded-xl border text-sm font-bold transition-colors ${
                          selectedSize === sz ? "border-ls-navy bg-ls-pink-light text-ls-navy" : "border-ls-border bg-white text-ls-navy hover:border-ls-navy"
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-ls-navy">{t("products.detail.quantity")}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label={t("products.detail.decrease")}
                    className="w-9 h-9 rounded-full border border-ls-border flex items-center justify-center font-bold text-ls-navy hover:border-ls-navy"
                  >
                    −
                  </button>
                  <span className="w-10 text-center font-bold text-sm" aria-live="polite">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => q + 1)}
                    aria-label={t("products.detail.increase")}
                    className="w-9 h-9 rounded-full border border-ls-border flex items-center justify-center font-bold text-ls-navy hover:border-ls-navy"
                  >
                    +
                  </button>
                </div>
              </div>

              {addError && (
                <div role="alert" className="bg-[#F2D9DE]/50 border border-ls-like/30 text-ls-ink-2 text-xs rounded-2xl p-3">
                  {addError}
                </div>
              )}

              <Button variant="primary" size="lg" fullWidth onClick={handleAddToCart} isLoading={isAdding} className="gap-2">
                {addLabel}
              </Button>

              {product.externalUrl && (
                <a
                  href={product.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full h-12 rounded-xl border border-ls-border text-ls-navy font-bold text-sm flex items-center justify-center gap-2 hover:border-ls-navy transition-colors"
                >
                  <ExternalLink className="w-4 h-4" /> {t("products.detail.viewWebshop")}
                </a>
              )}

              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-t border-ls-line pt-4 text-[13px]">
                {product.category && (
                  <>
                    <dt className="text-ls-muted">{t("site.product.category")}</dt>
                    <dd className="font-bold text-ls-navy text-right">{product.category}</dd>
                  </>
                )}
                {product.brand && (
                  <>
                    <dt className="text-ls-muted">{t("ownerx.product.brandLabel")}</dt>
                    <dd className="font-bold text-ls-navy text-right">{product.brand}</dd>
                  </>
                )}
                {product.weightGrams != null && (
                  <>
                    <dt className="text-ls-muted">{t("ownerx.product.weightLabel")}</dt>
                    <dd className="font-bold text-ls-navy text-right">{f.number(product.weightGrams)} g</dd>
                  </>
                )}
                {product.lengthMm != null && product.widthMm != null && product.heightMm != null && (
                  <>
                    <dt className="text-ls-muted">{t("products.detail.dimensions")}</dt>
                    <dd className="font-bold text-ls-navy text-right">{product.lengthMm} × {product.widthMm} × {product.heightMm} mm</dd>
                  </>
                )}
                <dt className="text-ls-muted">{t("products.detail.vat")}</dt>
                <dd className="font-bold text-ls-navy text-right">{t("products.detail.vatIncluded", { n: product.vatRate })}</dd>
              </dl>
            </div>

            <div className="rounded-[20px] bg-ls-sage/60 border border-ls-sage p-4 flex gap-3">
              <ShieldCheck className="w-5 h-5 shrink-0 text-[#1F6633]" aria-hidden="true" />
              <div className="text-[13px] leading-snug">
                <p className="font-extrabold text-ls-navy">{t("site.product.covered")}</p>
                <p className="text-ls-ink-2 mt-0.5">{t("site.product.coveredDesc")}</p>
              </div>
            </div>

            <Link
              href={`/businesses/${product.businessId}`}
              className="rounded-[20px] bg-white border border-ls-line p-4 flex items-center gap-3 hover:border-ls-navy transition-colors"
            >
              {product.businessLogoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={product.businessLogoUrl} alt="" aria-hidden="true" className="w-12 h-12 shrink-0 rounded-full object-cover border border-ls-line" />
              ) : (
                <span className={`w-12 h-12 shrink-0 rounded-full ${pastelFor(product.businessId)} flex items-center justify-center font-extrabold text-ls-navy`} aria-hidden="true">
                  {product.businessName.charAt(0).toUpperCase()}
                </span>
              )}
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-extrabold text-ls-navy truncate">{product.businessName}</span>
                <span className="block text-xs text-ls-muted">{t("site.product.viewShop")}</span>
              </span>
              <ChevronRight className="w-4 h-4 text-ls-navy" aria-hidden="true" />
            </Link>
          </aside>

          {product.description && (
            <section className="flex flex-col gap-3 min-w-0 md:col-start-1 md:row-start-2">
              <h2 className="font-rubik font-medium text-[22px] text-ls-navy">{t("site.product.about")}</h2>
              <p className="text-[15px] text-ls-ink-2 leading-relaxed whitespace-pre-line">{product.description}</p>
            </section>
          )}
        </div>

        {/* Mobile: price and add-to-cart stay in reach above the bottom navigation. */}
        <div className="md:hidden fixed left-0 right-0 bottom-[76px] z-30 bg-white border-t border-ls-line px-4 py-3 flex items-center gap-3 shadow-[0_-6px_20px_rgba(10,24,46,0.08)]">
          <div className="flex flex-col">
            <span className="font-rubik text-xl leading-none text-ls-navy">{f.currency(product.price)}</span>
            {onSale && <span className="text-xs text-ls-muted line-through">{f.currency(product.compareAtPrice as number)}</span>}
          </div>
          <Button variant="primary" size="md" onClick={handleAddToCart} isLoading={isAdding} className="flex-1 gap-2">
            {addLabel}
          </Button>
        </div>
      </div>
    </ConsumerLayout>
  );
}
