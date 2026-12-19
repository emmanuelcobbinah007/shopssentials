// Variant rules for the Shopssentials Storefront: which Variants to show, what to charge,
// and which Variant may be added to the cart. Pure and client-safe: the product
// page, the cart API and the orders API all use these, so the price shown is the
// price charged. Terms (Product, Variant, Variant set, Effective sale) are the
// Lolyraced admin's: see its GLOSSARY.md and ADR 0007.

/** The Variant the admin dashboard gives a Product with no options. Customers never see it. */
export const DEFAULT_VARIANT_NAME = "Default";

/** What the picker is called when the Product has no Variant set label. */
export const DEFAULT_VARIANT_LABEL = "Size";

/** A Variant as the Storefront reads it from the database. */
export interface SellableVariant {
  id: string;
  name: string;
  position: number;
  stock: number;
  /** Null: the Variant uses the Product price. */
  price: number | null;
}

/** The parts of a Product these rules need. */
export interface VariantProduct {
  id: string;
  /** The base price a Variant uses unless it has its own. */
  price: number;
  /** The Effective sale, in percent. */
  salePercent: number;
  /** The total of the Variants' stock, kept by the dashboard; used only for Products without Variants. */
  stock: number;
  variants?: SellableVariant[] | null;
  variantSet?: { label: string } | null;
}

/** Why the cart refuses a Variant. */
export type CartRefusal = "VARIANT_REQUIRED" | "VARIANT_NOT_FOUND" | "SOLD_OUT";

export type CartVariantResult =
  | { ok: true; variant: SellableVariant | null }
  | { ok: false; reason: CartRefusal };

/** The Product's Variants in the order Customers see them. */
export function orderedVariants(variants: SellableVariant[] | null | undefined): SellableVariant[] {
  return [...(variants ?? [])].sort((a, b) => a.position - b.position);
}

const isDefault = (variant: SellableVariant) => variant.name === DEFAULT_VARIANT_NAME;

/**
 * Whether the Customer picks a Variant: when the Product has more than one, or
 * one that isn't the Default Variant.
 */
export function needsVariantPicker(product: VariantProduct): boolean {
  const variants = product.variants ?? [];
  return variants.length > 1 || (variants.length === 1 && !isDefault(variants[0]));
}

/** The Variants the picker shows, sold-out ones included (greyed out); none when no picker is needed. */
export function pickerVariants(product: VariantProduct): SellableVariant[] {
  return needsVariantPicker(product) ? orderedVariants(product.variants) : [];
}

/** The picker's heading: the Variant set's label, else "Size". */
export function variantLabel(product: VariantProduct): string {
  return product.variantSet?.label?.trim() || DEFAULT_VARIANT_LABEL;
}

/** The Variant chosen before the Customer does anything: the only one, if there is just one. */
export function initialVariant(product: VariantProduct): SellableVariant | null {
  const variants = product.variants ?? [];
  return variants.length === 1 ? variants[0] : null;
}

/** What a Variant costs before any sale: its own price, else the Product price. */
export function priceBeforeSale(product: VariantProduct, variant: SellableVariant | null): number {
  return variant?.price ?? product.price;
}

/**
 * What the Customer is charged for one: the Variant's price (else the Product
 * price) with the Effective sale taken off, exactly as Shopssentials has always applied
 * salePercent (price × (1 − sale/100), not rounded here; Paystack rounds the total
 * to the pesewa).
 */
export function chargePrice(product: VariantProduct, variant: SellableVariant | null): number {
  const price = priceBeforeSale(product, variant);
  return product.salePercent > 0 ? price * (1 - product.salePercent / 100) : price;
}

/** The cheapest and dearest charge price across the Product's Variants. */
export function priceRange(product: VariantProduct): { min: number; max: number } {
  const variants = product.variants ?? [];
  const prices = variants.length
    ? variants.map((variant) => chargePrice(product, variant))
    : [chargePrice(product, null)];
  return { min: Math.min(...prices), max: Math.max(...prices) };
}

/** How many the Product has in all: its Variants' stock, else Product stock. */
export function totalStock(product: VariantProduct): number {
  const variants = product.variants ?? [];
  return variants.length ? variants.reduce((sum, variant) => sum + variant.stock, 0) : product.stock;
}

/** How many the Customer can have: the chosen Variant's stock, else the total. */
export function stockFor(product: VariantProduct, variant: SellableVariant | null): number {
  return variant ? variant.stock : totalStock(product);
}

const ownVariant = (product: VariantProduct, variantId: string) =>
  (product.variants ?? []).find((variant) => variant.id === variantId) ?? null;

/**
 * The add-to-cart check, used by the API: a Variant must be this Product's and
 * have stock. Without a Variant id, the only Variant is used; with several, the
 * Customer must choose. A Product without Variants sells on Product stock.
 */
export function resolveCartVariant(
  product: VariantProduct,
  variantId: string | null | undefined
): CartVariantResult {
  const variants = product.variants ?? [];
  let variant: SellableVariant | null;
  if (variantId) {
    variant = ownVariant(product, variantId);
    if (!variant) return { ok: false, reason: "VARIANT_NOT_FOUND" };
  } else if (variants.length === 0) {
    return product.stock > 0 ? { ok: true, variant: null } : { ok: false, reason: "SOLD_OUT" };
  } else if (variants.length === 1) {
    variant = variants[0];
  } else {
    return { ok: false, reason: "VARIANT_REQUIRED" };
  }
  return variant.stock > 0 ? { ok: true, variant } : { ok: false, reason: "SOLD_OUT" };
}

/** Whether this choice can go in the cart: the same rule as the API, for the UI. */
export function canAddToCart(product: VariantProduct, variant: SellableVariant | null): boolean {
  if (variant) return resolveCartVariant(product, variant.id).ok;
  return (product.variants ?? []).length === 0 && product.stock > 0;
}

/**
 * The Variant an Order item records. Payment has already been taken, so nothing
 * is refused here: a Variant that sold out meanwhile is still recorded, and an
 * id that isn't this Product's records no Variant.
 */
export function resolveOrderVariant(
  product: VariantProduct,
  variantId: string | null | undefined
): SellableVariant | null {
  if (variantId) return ownVariant(product, variantId);
  const variants = product.variants ?? [];
  return variants.length === 1 ? variants[0] : null;
}

/**
 * What a cart line or Order item stores: the Variant's id, and its name as the
 * size text so the admin dashboard and older code read it as before. The Default
 * Variant is stored by id with no size, as no-size Products always have been.
 */
export function lineVariantFields(variant: SellableVariant | null): {
  variantId: string | null;
  size: string | null;
} {
  if (!variant) return { variantId: null, size: null };
  return { variantId: variant.id, size: isDefault(variant) ? null : variant.name };
}

/** What the Customer is told when the cart refuses. */
export function cartRefusalMessage(reason: CartRefusal, label = DEFAULT_VARIANT_LABEL): string {
  switch (reason) {
    case "VARIANT_REQUIRED":
      return `Please choose a ${label.toLowerCase()}`;
    case "VARIANT_NOT_FOUND":
      return `That ${label.toLowerCase()} isn't available for this product`;
    case "SOLD_OUT":
      return "Sorry, that's sold out";
  }
}
