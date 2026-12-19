import { describe, expect, it } from "vitest";
import {
  DEFAULT_VARIANT_LABEL,
  DEFAULT_VARIANT_NAME,
  canAddToCart,
  cartRefusalMessage,
  chargePrice,
  initialVariant,
  lineVariantFields,
  needsVariantPicker,
  orderedVariants,
  pickerVariants,
  priceBeforeSale,
  priceRange,
  resolveCartVariant,
  resolveOrderVariant,
  stockFor,
  totalStock,
  variantLabel,
  type VariantProduct,
  type SellableVariant,
} from "./variantRules";

const variant = (overrides: Partial<SellableVariant> = {}): SellableVariant => ({
  id: "v-" + (overrides.name ?? "x"),
  name: "0-3M",
  position: 0,
  stock: 3,
  price: null,
  ...overrides,
});

const product = (overrides: Partial<VariantProduct> = {}): VariantProduct => ({
  id: "p1",
  price: 100,
  salePercent: 0,
  stock: 0,
  variants: [],
  variantSet: null,
  ...overrides,
});

const defaultOnly = (stock = 5) =>
  product({ stock, variants: [variant({ id: "v-default", name: DEFAULT_VARIANT_NAME, stock })] });

const sized = () =>
  product({
    stock: 6,
    variants: [
      variant({ id: "v-36", name: "3-6M", position: 1, stock: 0 }),
      variant({ id: "v-03", name: "0-3M", position: 0, stock: 4 }),
      variant({ id: "v-69", name: "6-9M", position: 2, stock: 2, price: 120 }),
    ],
  });

describe("orderedVariants", () => {
  it("orders Variants by position without changing the input", () => {
    const p = sized();
    expect(orderedVariants(p.variants).map((v) => v.name)).toEqual(["0-3M", "3-6M", "6-9M"]);
    expect(p.variants![0].name).toBe("3-6M");
  });

  it("treats missing Variants as none", () => {
    expect(orderedVariants(undefined)).toEqual([]);
    expect(orderedVariants(null)).toEqual([]);
  });
});

describe("needsVariantPicker and pickerVariants", () => {
  it("shows a picker for a Product with several Variants, sold-out ones included", () => {
    expect(needsVariantPicker(sized())).toBe(true);
    expect(pickerVariants(sized()).map((v) => v.name)).toEqual(["0-3M", "3-6M", "6-9M"]);
  });

  it("shows no picker for a Product with only the Default Variant", () => {
    expect(needsVariantPicker(defaultOnly())).toBe(false);
    expect(pickerVariants(defaultOnly())).toEqual([]);
  });

  it("shows a picker for a single Variant that isn't Default", () => {
    const p = product({ variants: [variant({ name: "One size" })] });
    expect(needsVariantPicker(p)).toBe(true);
    expect(pickerVariants(p).map((v) => v.name)).toEqual(["One size"]);
  });

  it("shows no picker for a Product with no Variants at all", () => {
    expect(needsVariantPicker(product({ variants: [] }))).toBe(false);
    expect(needsVariantPicker(product({ variants: undefined }))).toBe(false);
  });

  it("matches the Default name exactly, as the dashboard writes it", () => {
    expect(needsVariantPicker(product({ variants: [variant({ name: "default" })] }))).toBe(true);
  });
});

describe("variantLabel", () => {
  it("uses the Variant set's label", () => {
    expect(variantLabel(product({ variantSet: { label: "Pack" } }))).toBe("Pack");
  });

  it("falls back to Size without a set or with a blank label", () => {
    expect(DEFAULT_VARIANT_LABEL).toBe("Size");
    expect(variantLabel(product())).toBe("Size");
    expect(variantLabel(product({ variantSet: { label: "  " } }))).toBe("Size");
    expect(variantLabel(product({ variantSet: undefined }))).toBe("Size");
  });
});

describe("initialVariant", () => {
  it("selects the Default Variant so no choice is needed", () => {
    expect(initialVariant(defaultOnly())?.id).toBe("v-default");
  });

  it("selects the only Variant even when it has a name", () => {
    const p = product({ variants: [variant({ id: "v-one", name: "One size" })] });
    expect(initialVariant(p)?.id).toBe("v-one");
  });

  it("selects nothing when the Customer has to choose", () => {
    expect(initialVariant(sized())).toBeNull();
  });

  it("selects nothing for a Product without Variants", () => {
    expect(initialVariant(product())).toBeNull();
  });
});

describe("prices", () => {
  it("uses the Variant's own price before the sale", () => {
    expect(priceBeforeSale(sized(), variant({ price: 120 }))).toBe(120);
  });

  it("uses the Product price when the Variant has none, or there is no Variant", () => {
    expect(priceBeforeSale(sized(), variant({ price: null }))).toBe(100);
    expect(priceBeforeSale(sized(), null)).toBe(100);
  });

  it("charges the price as is without a sale", () => {
    expect(chargePrice(product(), variant({ price: 120 }))).toBe(120);
  });

  it("takes the Effective sale off the Variant's own price", () => {
    expect(chargePrice(product({ salePercent: 25 }), variant({ price: 120 }))).toBe(90);
  });

  it("takes the Effective sale off the Product price when the Variant has none", () => {
    expect(chargePrice(product({ salePercent: 10 }), variant())).toBe(90);
  });

  it("computes the sale the way the Storefronts always have (price × (1 − sale/100), not rounded)", () => {
    expect(chargePrice(product({ price: 10, salePercent: 33 }), null)).toBeCloseTo(6.7, 10);
    expect(chargePrice(product({ price: 99.99, salePercent: 15 }), null)).toBe(99.99 * (1 - 15 / 100));
  });

  it("ignores a negative sale", () => {
    expect(chargePrice(product({ salePercent: -10 }), null)).toBe(100);
  });
});

describe("priceRange", () => {
  it("spans the cheapest and dearest Variant with the sale", () => {
    expect(priceRange(product({ ...sized(), salePercent: 50 }))).toEqual({ min: 50, max: 60 });
  });

  it("is a single price when every Variant costs the same", () => {
    expect(priceRange(defaultOnly())).toEqual({ min: 100, max: 100 });
  });

  it("is the Product price for a Product without Variants", () => {
    expect(priceRange(product({ salePercent: 10 }))).toEqual({ min: 90, max: 90 });
  });
});

describe("stock", () => {
  it("totals the Variants' stock", () => {
    expect(totalStock(sized())).toBe(6);
  });

  it("uses Product stock for a Product without Variants", () => {
    expect(totalStock(product({ stock: 7 }))).toBe(7);
  });

  it("gives the chosen Variant's stock, else the total", () => {
    expect(stockFor(sized(), variant({ stock: 2 }))).toBe(2);
    expect(stockFor(sized(), null)).toBe(6);
  });
});

describe("canAddToCart", () => {
  it("allows a Variant of this Product with stock", () => {
    const p = sized();
    expect(canAddToCart(p, p.variants!.find((v) => v.id === "v-03")!)).toBe(true);
  });

  it("refuses a Variant with 0 stock", () => {
    const p = sized();
    expect(canAddToCart(p, p.variants!.find((v) => v.id === "v-36")!)).toBe(false);
  });

  it("refuses a Variant with negative stock", () => {
    const p = product({ variants: [variant({ id: "v-neg", stock: -1 })] });
    expect(canAddToCart(p, p.variants![0])).toBe(false);
  });

  it("refuses a Variant of another Product, even with stock", () => {
    expect(canAddToCart(sized(), variant({ id: "v-elsewhere", stock: 9 }))).toBe(false);
  });

  it("refuses no choice when the Product has Variants", () => {
    expect(canAddToCart(sized(), null)).toBe(false);
  });

  it("allows a Product without Variants while it has stock", () => {
    expect(canAddToCart(product({ stock: 1 }), null)).toBe(true);
    expect(canAddToCart(product({ stock: 0 }), null)).toBe(false);
  });
});

describe("resolveCartVariant (the add-to-cart API's check)", () => {
  it("accepts a Variant of this Product with stock", () => {
    const result = resolveCartVariant(sized(), "v-69");
    expect(result).toEqual({ ok: true, variant: expect.objectContaining({ id: "v-69" }) });
  });

  it("refuses a sold-out Variant", () => {
    expect(resolveCartVariant(sized(), "v-36")).toEqual({ ok: false, reason: "SOLD_OUT" });
  });

  it("refuses a Variant that isn't this Product's", () => {
    expect(resolveCartVariant(sized(), "v-other")).toEqual({ ok: false, reason: "VARIANT_NOT_FOUND" });
    expect(resolveCartVariant(product({ stock: 3 }), "v-other")).toEqual({
      ok: false,
      reason: "VARIANT_NOT_FOUND",
    });
  });

  it("asks for a choice when the Product has several Variants and none was sent", () => {
    expect(resolveCartVariant(sized(), undefined)).toEqual({ ok: false, reason: "VARIANT_REQUIRED" });
    expect(resolveCartVariant(sized(), "")).toEqual({ ok: false, reason: "VARIANT_REQUIRED" });
    expect(resolveCartVariant(sized(), null)).toEqual({ ok: false, reason: "VARIANT_REQUIRED" });
  });

  it("uses the only Variant when none was sent", () => {
    expect(resolveCartVariant(defaultOnly(), undefined)).toEqual({
      ok: true,
      variant: expect.objectContaining({ id: "v-default" }),
    });
    const named = product({ variants: [variant({ id: "v-one", name: "One size" })] });
    expect(resolveCartVariant(named, undefined)).toEqual({
      ok: true,
      variant: expect.objectContaining({ id: "v-one" }),
    });
  });

  it("refuses the only Variant when it is sold out", () => {
    expect(resolveCartVariant(defaultOnly(0), undefined)).toEqual({ ok: false, reason: "SOLD_OUT" });
  });

  it("sells a Product without Variants by its own stock", () => {
    expect(resolveCartVariant(product({ stock: 2 }), undefined)).toEqual({ ok: true, variant: null });
    expect(resolveCartVariant(product({ stock: 0 }), undefined)).toEqual({ ok: false, reason: "SOLD_OUT" });
  });
});

describe("resolveOrderVariant (recording an Order item after payment)", () => {
  it("finds the Variant the Customer bought", () => {
    expect(resolveOrderVariant(sized(), "v-69")?.id).toBe("v-69");
  });

  it("still records a Variant that sold out meanwhile: the Customer has paid", () => {
    expect(resolveOrderVariant(sized(), "v-36")?.id).toBe("v-36");
  });

  it("finds nothing for a Variant of another Product", () => {
    expect(resolveOrderVariant(sized(), "v-other")).toBeNull();
  });

  it("uses the only Variant when none was sent", () => {
    expect(resolveOrderVariant(defaultOnly(), undefined)?.id).toBe("v-default");
  });

  it("finds nothing when several Variants exist and none was sent", () => {
    expect(resolveOrderVariant(sized(), undefined)).toBeNull();
  });
});

describe("lineVariantFields (what cart lines and Order items store)", () => {
  it("stores the Variant and its name as the size", () => {
    expect(lineVariantFields(variant({ id: "v-03", name: "0-3M" }))).toEqual({ variantId: "v-03", size: "0-3M" });
  });

  it("stores the Default Variant without a size, as no-size Products always have", () => {
    expect(lineVariantFields(variant({ id: "v-default", name: DEFAULT_VARIANT_NAME }))).toEqual({
      variantId: "v-default",
      size: null,
    });
  });

  it("stores nothing without a Variant", () => {
    expect(lineVariantFields(null)).toEqual({ variantId: null, size: null });
  });
});

describe("cartRefusalMessage", () => {
  it("names the Variant set's label", () => {
    expect(cartRefusalMessage("VARIANT_REQUIRED", "Pack")).toBe("Please choose a pack");
    expect(cartRefusalMessage("VARIANT_NOT_FOUND")).toBe("That size isn't available for this product");
    expect(cartRefusalMessage("SOLD_OUT")).toBe("Sorry, that's sold out");
  });
});

describe("a Product whose Variants cost different amounts (Shopssentials' plastic basket)", () => {
  const basket = () =>
    product({
      price: 120,
      variants: [
        variant({ id: "small-green", name: "Small – Green", position: 0, stock: 27, price: null }),
        variant({ id: "small-blue", name: "Small – Blue", position: 1, stock: 28, price: 140 }),
        variant({ id: "big-grey", name: "Big – Grey", position: 2, stock: 0, price: 345 }),
        variant({ id: "big-red", name: "Big – Red", position: 3, stock: 34, price: 345 }),
      ],
    });

  it("charges the chosen Variant's own price, not the Product price", () => {
    const big = basket().variants![3];
    expect(resolveCartVariant(basket(), "big-red")).toEqual({ ok: true, variant: big });
    expect(chargePrice(basket(), big)).toBe(345);
    expect(chargePrice(basket(), basket().variants![0])).toBe(120);
  });

  it("shows the range before a choice and refuses a sold-out colour", () => {
    expect(priceRange(basket())).toEqual({ min: 120, max: 345 });
    expect(resolveCartVariant(basket(), "big-grey")).toEqual({ ok: false, reason: "SOLD_OUT" });
    expect(resolveCartVariant(basket(), undefined)).toEqual({ ok: false, reason: "VARIANT_REQUIRED" });
  });
});
