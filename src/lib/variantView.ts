// What the Storefront's pages show about a Product's Variants: the picker's
// options with their prices, the price range, and stock. Pure and client-safe;
// the product APIs build it from the database with `variantInclude`.
import {
  chargePrice,
  needsVariantPicker,
  pickerVariants,
  priceBeforeSale,
  priceRange,
  totalStock,
  variantLabel,
  type VariantProduct,
} from "./variantRules";

/** What the product APIs load with a Product so these rules can run. */
export const variantInclude = {
  variants: { orderBy: { position: "asc" as const } },
  variantSet: { select: { label: true } },
};

/** Money as the Storefront has always shown it, e.g. "GHS120.00". */
export const ghs = (amount: number) => `GHS${amount.toFixed(2)}`;

/** One option in the picker, priced for the Customer. */
export interface VariantOption {
  id: string;
  name: string;
  stock: number;
  /** What one costs, with the Effective sale taken off. */
  price: string;
  /** The price before the sale; only when on sale. */
  originalPrice?: string;
}

export interface ProductVariantView {
  /** True when the Customer must choose a Variant before adding to the cart. */
  hasVariants: boolean;
  /** The picker's heading: the Variant set's label, else "Size". */
  variantLabel: string;
  variants: VariantOption[];
  /** The cheapest price, after the sale: what a listing shows. */
  price: string;
  /** The cheapest price before the sale; only when on sale. */
  originalPrice?: string;
  /** "GHS120.00 – GHS345.00" when the Variants cost different amounts. */
  priceRange?: string;
  stock: number;
  inStock: boolean;
}

export function variantView(product: VariantProduct): ProductVariantView {
  const onSale = product.salePercent > 0;
  const range = priceRange(product);
  // One sale applies to every Variant, so the cheapest stays the cheapest before it.
  const variants = product.variants ?? [];
  const cheapestBeforeSale = Math.min(
    ...(variants.length ? variants.map((variant) => priceBeforeSale(product, variant)) : [product.price])
  );
  const stock = totalStock(product);
  return {
    hasVariants: needsVariantPicker(product),
    variantLabel: variantLabel(product),
    variants: pickerVariants(product).map((variant) => ({
      id: variant.id,
      name: variant.name,
      stock: variant.stock,
      price: ghs(chargePrice(product, variant)),
      originalPrice: onSale ? ghs(priceBeforeSale(product, variant)) : undefined,
    })),
    price: ghs(range.min),
    originalPrice: onSale ? ghs(cheapestBeforeSale) : undefined,
    priceRange: range.min !== range.max ? `${ghs(range.min)} – ${ghs(range.max)}` : undefined,
    stock,
    inStock: stock > 0,
  };
}
