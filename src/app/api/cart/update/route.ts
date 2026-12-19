import { NextRequest, NextResponse } from "next/server";
import { customerIdFrom, signInRequired } from "@/lib/customer";
import { PrismaClient } from "../../../../generated/prisma";

const prisma = new PrismaClient();

export async function PUT(request: NextRequest) {
  try {
    const userId = customerIdFrom(request);
    if (!userId) return signInRequired();
    // variantId picks one line of the Product; left out, its lines are treated as one (as before Variants).
    const { productId, quantity, variantId } = await request.json();
    const line = variantId === undefined ? {} : { variantId };

    if (!userId || !productId || quantity === undefined) {
      return NextResponse.json(
        { error: "userId, productId, and quantity are required" },
        { status: 400 }
      );
    }

    if (quantity <= 0) {
      // If quantity is 0 or negative, remove the item
      const cart = await prisma.cart.findUnique({
        where: {
          userId_storefront: {
            userId,
            storefront: "SHOPSSENTIALS",
          },
        },
        include: { cartItems: true },
      });

      if (cart) {
        await prisma.cartItem.deleteMany({
          where: {
            cartId: cart.id,
            productId: productId,
            ...line,
          },
        });
      }
      return NextResponse.json({ success: true });
    }

    // Find the user's cart
    const cart = await prisma.cart.findUnique({
      where: {
        userId_storefront: {
          userId,
          storefront: "SHOPSSENTIALS",
        },
      },
      include: { cartItems: true },
    });

    if (!cart) {
      return NextResponse.json({ error: "Cart not found" }, { status: 404 });
    }

    // Only a line already in the cart changes here: adding goes through /api/cart/add, which checks the Variant.
    const existingCartItem = await prisma.cartItem.findFirst({
      where: {
        cartId: cart.id,
        productId: productId,
        ...line,
      },
    });

    if (!existingCartItem) {
      return NextResponse.json({ error: "That item isn't in your cart" }, { status: 404 });
    }

    await prisma.cartItem.update({
      where: { id: existingCartItem.id },
      data: { quantity },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error updating cart item:", error);
    return NextResponse.json(
      { error: "Failed to update cart item" },
      { status: 500 }
    );
  }
}
