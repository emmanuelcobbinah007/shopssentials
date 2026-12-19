import { describe, expect, it } from "vitest";
import { variantView } from "./variantView";
import type { SellableVariant, VariantProduct } from "./variantRules";

const v = (id: string, name: string, stock: number, price: number | null, position = 0): SellableVariant => ({
  id,
  name,
  stock,
  price,
  position,
});
const product = (overrides: Partial<VariantProduct> = {}): VariantProduct => ({
  id: "p1",
  price: 120,
  salePercent: 0,
  stock: 0,
  variants: [],
  variantSet: null,
  ...overrides,
});

describe("variantView", () => {
  it("shows no picker for a Product with only the Default Variant", () => {
    const view = variantView(product({ price: 35, stock: 56, variants: [v("d", "Default", 56, null)] }));
    expect(view).toMatchObject({ hasVariants: false, variants: [], price: "GHS35.00", stock: 56, inStock: true });
    expect(view.priceRange).toBeUndefined();
  });

  it("prices each option and shows the range when they differ", () => {
    const view = variantView(
      product({
        variants: [v("s", "Small – Green", 27, null, 0), v("b", "Big – Red", 0, 345, 1)],
        variantSet: { label: "Size and colour" },
      })
    );
    expect(view.hasVariants).toBe(true);
    expect(view.variantLabel).toBe("Size and colour");
    expect(view.variants.map((o) => [o.name, o.price, o.stock])).toEqual([
      ["Small – Green", "GHS120.00", 27],
      ["Big – Red", "GHS345.00", 0],
    ]);
    expect(view.price).toBe("GHS120.00");
    expect(view.priceRange).toBe("GHS120.00 – GHS345.00");
    expect(view.inStock).toBe(true);
  });

  it("takes the Effective sale off every option and keeps the price before it", () => {
    const view = variantView(
      product({ price: 200, salePercent: 10, variants: [v("a", "Black", 3, null), v("b", "Brown", 0, 300, 1)] })
    );
    expect(view.variants.map((o) => [o.price, o.originalPrice])).toEqual([
      ["GHS180.00", "GHS200.00"],
      ["GHS270.00", "GHS300.00"],
    ]);
    expect([view.price, view.originalPrice]).toEqual(["GHS180.00", "GHS200.00"]);
  });

  it("is out of stock when every Variant is", () => {
    const view = variantView(product({ variants: [v("a", "Black", 0, null), v("b", "Blue", 0, null, 1)] }));
    expect([view.stock, view.inStock]).toEqual([0, false]);
  });

  it("sells a Product with no Variants on Product stock", () => {
    expect(variantView(product({ stock: 4 }))).toMatchObject({ hasVariants: false, stock: 4, inStock: true });
  });
});
