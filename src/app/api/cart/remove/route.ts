import { NextRequest, NextResponse } from "next/server";
import { customerIdFrom, signInRequired } from "@/lib/customer";
import { PrismaClient } from "../../../../generated/prisma";

const prisma = new PrismaClient();

export async function DELETE(request: NextRequest) {
  try {
    const userId = customerIdFrom(request);
    if (!userId) return signInRequired();
    // variantId picks one line of the Product; left out, every line of it goes (as before Variants).
    const { productId, variantId } = await request.json();

    if (!userId || !productId) {
      return NextResponse.json(
        { error: "userId and productId are required" },
        { status: 400 }
      );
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

    // Remove the item from cart
    await prisma.cartItem.deleteMany({
      where: {
        cartId: cart.id,
        productId: productId,
        ...(variantId === undefined ? {} : { variantId }),
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error removing item from cart:", error);
    return NextResponse.json(
      { error: "Failed to remove item from cart" },
      { status: 500 }
    );
  }
}
