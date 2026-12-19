import { NextRequest, NextResponse } from "next/server";
import { PrismaClient } from "../../../../generated/prisma";
import { variantInclude, variantView } from "@/lib/variantView";

const prisma = new PrismaClient();

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ productId: string }> }
) {
  try {
    const { productId } = await params;

    if (!productId) {
      return NextResponse.json(
        { error: "Product ID is required" },
        { status: 400 }
      );
    }

    const product = await prisma.product.findUnique({
      where: {
        id: productId,
        storefront: "SHOPSSENTIALS",
        isHidden: false,
      },
      include: {
        category: {
          select: {
            id: true,
            name: true,
          },
        },
        subCategory: {
          select: {
            id: true,
            name: true,
          },
        },
        images: true,
        reviews: {
          select: {
            rating: true,
          },
        },
        ...variantInclude,
      },
    });

    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    // Transform product to match frontend expectations
    // Calculate average rating from reviews
    const reviewCount = product.reviews.length;
    const averageRating =
      reviewCount > 0
        ? product.reviews.reduce((sum, review) => sum + review.rating, 0) /
          reviewCount
        : 0;

    // Prices, stock and the picker come from the Product's Variants (ADR 0007 in the admin repo).
    const view = variantView(product);

    const transformedProduct = {
      id: product.id,
      name: product.name,
      price: view.price,
      originalPrice: view.originalPrice,
      priceRange: view.priceRange,
      hasVariants: view.hasVariants,
      variantLabel: view.variantLabel,
      variants: view.variants,
      image: product.images[0]?.url || "/images/placeholder.jpg",
      images: product.images.map((img) => img.url),
      description: product.descriptionLong || product.descriptionShort,
      shortDescription: product.descriptionShort,
      category: product.category.name.toLowerCase().replace(/\s+/g, "-"),
      categoryName: product.category.name,
      subCategoryName: product.subCategory?.name,
      rating: averageRating,
      reviews: reviewCount,
      inStock: view.inStock,
      isOnSale: product.salePercent > 0,
      salePercent: product.salePercent > 0 ? product.salePercent : undefined,
      categoryId: product.categoryId,
      subCategoryId: product.subCategoryId,
      stock: view.stock,
      features: [
        `Stock: ${view.stock} units`,
        product.salePercent > 0
          ? `${product.salePercent}% off`
          : "Regular price",
        `Category: ${product.category.name}`,
        product.subCategory
          ? `Sub-category: ${product.subCategory.name}`
          : null,
      ].filter(Boolean),
    };

    return NextResponse.json({
      product: transformedProduct,
    });
  } catch (error) {
    console.error("Get product error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
