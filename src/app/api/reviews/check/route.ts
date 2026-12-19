import { NextRequest, NextResponse } from "next/server";
import { customerIdFrom, signInRequired } from "@/lib/customer";
import { PrismaClient } from "@/generated/prisma";

const prisma = new PrismaClient();

// GET /api/reviews/check - Check if user has reviewed all products in an order
export async function GET(request: NextRequest) {
  try {
    const userId = customerIdFrom(request);
    if (!userId) return signInRequired();

    const { searchParams } = new URL(request.url);
    const orderId = searchParams.get("orderId");

    if (!orderId) {
      return NextResponse.json(
        {
          success: false,
          error: "Order ID is required",
        },
        { status: 400 }
      );
    }

    // Get the order with all its items
    const order = await prisma.order.findFirst({
      where: {
        id: orderId,
        userId,
        status: "COMPLETED",
      },
      include: {
        orderItems: {
          include: {
            product: true,
          },
        },
      },
    });

    if (!order) {
      return NextResponse.json(
        {
          success: false,
          error: "Order not found or not completed",
        },
        { status: 404 }
      );
    }

    // Get all reviews for this order by the user
    const reviews = await prisma.review.findMany({
      where: {
        orderId,
        userId,
      },
    });

    // Check if user has reviewed all products in the order
    const totalProducts = order.orderItems.length;
    const reviewedProducts = reviews.length;
    const hasReviewedAll = totalProducts === reviewedProducts;

    // Get list of unreviewed products
    const reviewedProductIds = reviews.map((r) => r.productId);
    const unreviewedProducts = order.orderItems
      .filter((item) => !reviewedProductIds.includes(item.productId))
      .map((item) => ({
        id: item.product.id,
        name: item.product.name,
      }));

    return NextResponse.json({
      success: true,
      hasReviewedAll,
      totalProducts,
      reviewedProducts,
      unreviewedProducts,
      reviews,
    });
  } catch (error) {
    console.error("Error checking review status:", error);
    return NextResponse.json(
      {
        success: false,
        error: "Failed to check review status",
      },
      { status: 500 }
    );
  }
}
