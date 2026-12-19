import { NextRequest, NextResponse } from "next/server";
import { customerIdFrom, signInRequired } from "@/lib/customer";
import { PrismaClient } from "../../../../generated/prisma";
import {
  cartRefusalMessage,
  chargePrice,
  lineVariantFields,
  resolveCartVariant,
  variantLabel,
} from "@/lib/variantRules";

const prisma = new PrismaClient();

export async function POST(request: NextRequest) {
  try {
    const userId = customerIdFrom(request);
    if (!userId) return signInRequired();
    const { productId, quantity = 1, variantId } = await request.json();

    // Check if user is authenticated
    if (!userId) {
      return NextResponse.json(
        {
          error:
            "Authentication required. Please log in to add items to your cart.",
        },
        { status: 401 }
      );
    }

    // Verify the user exists (basic authentication check)
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      return NextResponse.json(
        { error: "Invalid user. Please log in again." },
        { status: 401 }
      );
    }

    if (!productId) {
      return NextResponse.json(
        { error: "Product ID is required" },
        { status: 400 }
      );
    }

    if (!Number.isInteger(quantity) || quantity < 1) {
      return NextResponse.json({ error: "Quantity must be a whole number of 1 or more" }, { status: 400 });
    }

    // Verify the product exists
    const product = await prisma.product.findUnique({
      where: { id: productId, storefront: "SHOPSSENTIALS", isHidden: false },
      include: {
        variants: { orderBy: { position: "asc" } },
        variantSet: { select: { label: true } },
      },
    });

    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    // The Variant must be this Product's and have stock; with several, the Customer must choose.
    const choice = resolveCartVariant(product, variantId);
    if (!choice.ok) {
      return NextResponse.json(
        { error: cartRefusalMessage(choice.reason, variantLabel(product)), code: choice.reason },
        { status: choice.reason === "VARIANT_NOT_FOUND" ? 400 : 409 }
      );
    }
    const line = lineVariantFields(choice.variant);

    // Find or create cart for the user
    let cart = await prisma.cart.findUnique({
      where: {
        userId_storefront: {
          userId,
          storefront: "SHOPSSENTIALS", // Using the storefront from the schema
        },
      },
    });

    if (!cart) {
      cart = await prisma.cart.create({
        data: {
          userId,
          storefront: "SHOPSSENTIALS",
        },
      });
    }

    // Check if the product is already in the cart
    const existingCartItem = await prisma.cartItem.findFirst({
      where: {
        cartId: cart.id,
        productId,
        variantId: line.variantId,
      },
    });

    if (existingCartItem) {
      // Update quantity if item already exists
      const updatedCartItem = await prisma.cartItem.update({
        where: { id: existingCartItem.id },
        data: {
          quantity: existingCartItem.quantity + quantity,
        },
        include: {
          product: {
            include: {
              images: true,
              category: true,
            },
          },
        },
      });

      return NextResponse.json({
        success: true,
        message: "Item quantity updated in cart",
        cartItem: updatedCartItem,
      });
    } else {
      // Create new cart item, priced for the chosen Variant with the Effective sale taken off
      const newCartItem = await prisma.cartItem.create({
        data: {
          cartId: cart.id,
          productId,
          quantity,
          ...line,
          priceAtTimeOfAddition: chargePrice(product, choice.variant),
        },
        include: {
          product: {
            include: {
              images: true,
              category: true,
            },
          },
        },
      });

      return NextResponse.json({
        success: true,
        message: "Item added to cart",
        cartItem: newCartItem,
      });
    }
  } catch (error) {
    console.error("Error adding item to cart:", error);
    return NextResponse.json(
      { error: "Failed to add item to cart" },
      { status: 500 }
    );
  }
}
