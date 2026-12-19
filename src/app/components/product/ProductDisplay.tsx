"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import axios from "axios";
import { Product } from "../../hooks/useProducts";
import { useCart } from "../../contexts/CartContext";
import { useAuth } from "../../contexts/AuthContext";
import { usePaystack } from "../../hooks/usePaystack";
import { toast } from "react-toastify";
import { Add, Minus } from "iconsax-reactjs";
import CheckoutModal from "../ui/landing/Modal/CheckoutModal";
import ProductReviews from "../ui/ProductReviews";
import RelatedProducts from "./RelatedProducts";
import VariantPicker from "./VariantPicker";
import type { VariantOption } from "@/lib/variantView";

interface ProductDisplayProps {
  product: Product;
}

const ProductDisplay: React.FC<ProductDisplayProps> = ({ product }) => {
  const [selectedImageIndex, setSelectedImageIndex] = React.useState(0);
  const [mainImageLoading, setMainImageLoading] = React.useState(true);
  const [thumbnailLoading, setThumbnailLoading] = React.useState(true);
  const [selectedQuantity, setSelectedQuantity] = React.useState(1);
  const [showCheckoutModal, setShowCheckoutModal] = React.useState(false);
  const [animateModal, setAnimateModal] = React.useState(false);
  const [isProcessing, setIsProcessing] = React.useState(false);

  const { addToCart, isLoading: cartLoading, clearCart } = useCart();
  const { user } = useAuth();

  // The Variant the Customer has chosen; the only one is chosen for them.
  const options = React.useMemo(() => product.variants ?? [], [product.variants]);
  const needsChoice = Boolean(product.hasVariants);
  const variantLabel = product.variantLabel || "Size";
  const [selectedVariant, setSelectedVariant] = React.useState<VariantOption | null>(
    options.length === 1 && options[0].stock > 0 ? options[0] : null
  );
  const shownPrice = selectedVariant?.price ?? product.priceRange ?? product.price;
  const shownOriginalPrice = selectedVariant
    ? selectedVariant.originalPrice
    : product.priceRange
    ? undefined
    : product.originalPrice;
  const availableStock = selectedVariant ? selectedVariant.stock : product.stock ?? 10;
  const inStock = selectedVariant ? selectedVariant.stock > 0 : product.inStock;
  const maxQuantity = Math.max(1, Math.min(10, availableStock));
  const chooseFirstMessage = `Please choose a ${variantLabel.toLowerCase()}`;

  const selectVariant = (option: VariantOption) => {
    setSelectedVariant(option);
    setSelectedQuantity((quantity) => Math.min(quantity, Math.max(1, Math.min(10, option.stock))));
  };

  /** The product as the cart stores it, priced for the chosen Variant. */
  const cartProduct = () => ({
    id: product.id,
    name: product.name,
    price: selectedVariant?.price ?? product.price,
    image: product.images?.[0] || product.image,
    category: product.categoryName || product.category,
  });
  const cartVariant = () =>
    selectedVariant ? { id: selectedVariant.id, name: selectedVariant.name } : null;

  /** The server's reason for refusing (e.g. sold out), else a general message. */
  const cartErrorMessage = (error: unknown) => {
    if (axios.isAxiosError(error)) {
      if (error.response?.status === 401) return "You must be signed in to add items to your cart";
      const reason = error.response?.data?.error;
      if (typeof reason === "string" && error.response?.status !== 500) return reason;
    }
    if (error instanceof Error && error.message.includes("Authentication required")) {
      return "You must be signed in to add items to your cart";
    }
    return "Failed to add item to cart. Please try again.";
  };

  const images =
    product.images && product.images.length > 0
      ? product.images
      : [product.image];

  // Buy Now functionality with Paystack
  const { verifyPayment } = usePaystack({
    onSuccess: async (response) => {
      try {
        setIsProcessing(true);

        // Verify payment with Paystack
        const verification = await verifyPayment(response.reference);

        if (verification.success) {
          // Create order after successful payment
          await createDirectOrder(
            response.reference,
            verification.data.amount / 100
          );

          toast.success("Payment successful! Your order has been created.");
          handleCloseCheckoutModal();
        } else {
          toast.error("Payment verification failed. Please contact support.");
        }
      } catch (error) {
        console.error("Error processing payment:", error);
        toast.error("Error processing payment. Please try again.");
      } finally {
        setIsProcessing(false);
      }
    },
    onClose: () => {
      if (!isProcessing) {
        toast.info("Payment cancelled.");
      }
    },
  });

  // Function to create order for direct purchase
  const createDirectOrder = async (
    paymentReference: string,
    paidAmount: number
  ) => {
    try {
      const orderItems = [
        {
          productId: product.id.toString(),
          quantity: selectedQuantity,
          variantId: selectedVariant?.id ?? null,
        },
      ];

      const response = await axios.post("/api/orders", {
        userId: user?.id,
        items: orderItems,
        paymentReference,
        totalAmount: paidAmount,
        storefront: "SHOPSSENTIALS",
      });

      if (response.data.success) {
        return response.data.order;
      } else {
        throw new Error("Failed to create order");
      }
    } catch (error) {
      console.error("Error creating order:", error);
      throw error;
    }
  };

  // Handle Buy Now click
  const handleBuyNow = async () => {
    if (!user) {
      toast.error("Please log in to make a purchase");
      return;
    }

    if (needsChoice && !selectedVariant) {
      toast.error(chooseFirstMessage);
      return;
    }

    if (!inStock) {
      toast.error("Product is out of stock");
      return;
    }

    try {
      // Clear cart and add this single item for checkout
      clearCart();

      // Add current product to cart for checkout modal
      await addToCart(cartProduct(), selectedQuantity, cartVariant());

      // Open checkout modal
      setShowCheckoutModal(true);
      setTimeout(() => setAnimateModal(true), 50);
    } catch (error) {
      console.error("Error initiating purchase:", error);
      toast.error(cartErrorMessage(error));
    }
  };

  // Handle closing checkout modal
  const handleCloseCheckoutModal = () => {
    setAnimateModal(false);
    setTimeout(() => setShowCheckoutModal(false), 300);
  };

  const renderStars = (rating: number) => {
    return (
      <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            className={`text-lg ${
              star <= rating ? "text-yellow-400" : "text-gray-300"
            }`}
            disabled
          >
            ★
          </button>
        ))}
        <span className="ml-2 text-sm text-gray-600">
          {rating} ({product.reviews} reviews)
        </span>
      </div>
    );
  };

  const handleAddToCart = async () => {
    if (needsChoice && !selectedVariant) {
      toast.error(chooseFirstMessage);
      return;
    }
    try {
      await addToCart(cartProduct(), selectedQuantity, cartVariant());
      const what = selectedVariant ? `${product.name} (${selectedVariant.name})` : product.name;
      toast.success(`Added ${selectedQuantity} ${what} to cart!`);
    } catch (error) {
      console.error("Error adding to cart:", error);
      toast.error(cartErrorMessage(error));
    }
  };

  return (
    <div>
      <div className="h-24"></div>
      <div className="min-h-screen bg-gray-50">
        {/* Breadcrumb */}
        <div className="bg-white border-b border-gray-200">
          <div className="max-w-6xl mx-auto px-4 py-3">
            <nav className="flex items-center space-x-2 text-sm text-gray-600">
              <Link href="/" className="hover:text-[#3474c0]">
                Home
              </Link>
              <span>/</span>
              <Link href="/shop" className="hover:text-[#3474c0]">
                Products
              </Link>
              <span>/</span>
              <span className="text-gray-900 font-medium">{product.name}</span>
            </nav>
          </div>
        </div>

        <div className="max-w-6xl mx-auto px-4 py-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
            {/* Product Image Gallery */}
            <div className="space-y-4">
              <div className="aspect-square relative bg-white rounded-lg shadow-sm overflow-hidden">
                {mainImageLoading && (
                  <div className="absolute inset-0 bg-gray-200 animate-pulse">
                    <div className="absolute inset-0 bg-gradient-to-r from-gray-200 via-gray-100 to-gray-200 animate-shimmer"></div>
                  </div>
                )}
                <Image
                  src={images[selectedImageIndex]}
                  alt={product.name}
                  fill
                  className="object-cover"
                  priority
                  onLoad={() => setMainImageLoading(false)}
                  onError={() => setMainImageLoading(false)}
                />
              </div>

              {/* Image Gallery Thumbnails */}
              {images.length > 1 && (
                <div className="grid grid-cols-4 gap-2">
                  {images.slice(0, 4).map((imageUrl: string, index: number) => (
                    <button
                      key={index}
                      onClick={() => setSelectedImageIndex(index)}
                      className={`aspect-square relative bg-white rounded-lg shadow-sm overflow-hidden border-2 ${
                        index === selectedImageIndex
                          ? "border-[#3474c0]"
                          : "border-gray-200 hover:border-gray-300"
                      } transition-colors`}
                    >
                      {thumbnailLoading && (
                        <div className="absolute inset-0 bg-gray-200 animate-pulse">
                          <div className="absolute inset-0 bg-gradient-to-r from-gray-200 via-gray-100 to-gray-200 animate-shimmer"></div>
                        </div>
                      )}
                      <Image
                        src={imageUrl}
                        alt={`${product.name} - Image ${index + 1}`}
                        fill
                        className="object-cover"
                        onLoad={() => {
                          // Set loading to false when any thumbnail loads
                          if (thumbnailLoading) setThumbnailLoading(false);
                        }}
                        onError={() => {
                          // Set loading to false on error
                          if (thumbnailLoading) setThumbnailLoading(false);
                        }}
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Product Details */}
            <div className="space-y-6">
              <div>
                <h1 className="text-3xl font-bold text-gray-900 mb-2">
                  {product.name}
                </h1>
                <div className="flex items-center gap-4 mb-4">
                  {renderStars(product.rating)}
                </div>
                <div className="text-sm text-gray-600 mb-2">
                  Category:{" "}
                  <span className="font-medium">
                    {product.categoryName || product.category}
                  </span>
                </div>
                {product.subCategoryName && (
                  <div className="text-sm text-gray-600 mb-2">
                    Sub-category:{" "}
                    <span className="font-medium">
                      {product.subCategoryName}
                    </span>
                  </div>
                )}
                <div
                  className={`text-sm font-medium ${
                    inStock ? "text-green-600" : "text-red-600"
                  }`}
                >
                  {inStock ? "✓ In Stock" : "✗ Out of Stock"}
                </div>
              </div>

              <div className="border-t border-b border-gray-200 py-6">
                <div className="flex items-center">
                  <span className="text-3xl font-bold text-[#3474c0] mr-4">
                    {shownPrice}
                  </span>
                  {shownOriginalPrice && (
                    <span className="text-lg text-gray-500 line-through">
                      {shownOriginalPrice}
                    </span>
                  )}
                </div>
                {product.isOnSale && (
                  <div className="mt-2">
                    <span className="inline-block bg-red-100 text-red-800 text-sm font-medium px-2.5 py-0.5 rounded">
                      {product.salePercent}% OFF
                    </span>
                  </div>
                )}
              </div>

              {/* Quantity Selector */}
              <div className="space-y-4">
                {needsChoice && (
                  <VariantPicker
                    label={variantLabel}
                    options={options}
                    selectedId={selectedVariant?.id ?? null}
                    onSelect={selectVariant}
                  />
                )}
                <div className="flex items-center gap-4">
                  <label
                    htmlFor="quantity"
                    className="font-medium text-gray-900"
                  >
                    Quantity:
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() =>
                        setSelectedQuantity(Math.max(1, selectedQuantity - 1))
                      }
                      className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center hover:bg-gray-200 transition-colors"
                      disabled={selectedQuantity <= 1}
                    >
                      <Minus
                        size={16}
                        color={selectedQuantity <= 1 ? "#ccc" : "#333"}
                      />
                    </button>
                    <span className="w-12 text-center font-medium text-gray-900">
                      {selectedQuantity}
                    </span>
                    <button
                      onClick={() =>
                        setSelectedQuantity(Math.min(maxQuantity, selectedQuantity + 1))
                      }
                      className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center hover:bg-gray-200 transition-colors"
                      disabled={selectedQuantity >= maxQuantity}
                    >
                      <Add
                        size={16}
                        color={selectedQuantity >= maxQuantity ? "#ccc" : "#333"}
                      />
                    </button>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex gap-4">
                  <button
                    onClick={handleBuyNow}
                    disabled={!inStock || isProcessing}
                    className={`flex-1 py-3 px-6 rounded-lg font-semibold transition-colors ${
                      inStock && !isProcessing
                        ? "bg-[#3474c0] hover:bg-[#4f8bd6] text-white"
                        : "bg-gray-300 text-gray-500 cursor-not-allowed"
                    }`}
                  >
                    {isProcessing ? (
                      <div className="flex items-center justify-center">
                        <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div>
                        Processing...
                      </div>
                    ) : !inStock ? (
                      "Out of Stock"
                    ) : (
                      "Buy Now"
                    )}
                  </button>
                  <button
                    onClick={handleAddToCart}
                    disabled={cartLoading || !inStock}
                    className="px-6 py-3 border border-gray-300 rounded-lg font-semibold text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {cartLoading ? "Adding..." : "Add to Cart"}
                  </button>
                </div>
              </div>

              {/* Product Description */}
              <div className="border-t border-gray-200 pt-6">
                <h2 className="text-xl font-semibold text-gray-900 mb-4">
                  Description
                </h2>
                <p className="text-gray-700 leading-relaxed mb-6 whitespace-pre-wrap">
                  {product.description}
                </p>

                {/* Features */}
                <h3 className="text-lg font-semibold text-gray-900 mb-3">
                  Key Features
                </h3>
                <ul className="space-y-2">
                  {Array.isArray(product.features) &&
                    product.features.map((feature: string, index: number) => (
                      <li key={index} className="flex items-start gap-3">
                        <span className="text-[#3474c0] mt-1">•</span>
                        <span className="text-gray-700">{feature}</span>
                      </li>
                    ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Product Reviews Section */}
          <div className="mt-12">
            <ProductReviews productId={product.id} />
          </div>

          {/* Related Products Section */}
          <div className="mt-16 border-t border-gray-200 pt-12">
            <h2 className="text-2xl font-bold text-gray-900 mb-8 text-center">
              You might also like
            </h2>
            <RelatedProducts currentProductId={product.id} />
          </div>
        </div>
      </div>

      {/* Checkout Modal */}
      {showCheckoutModal && (
        <CheckoutModal
          handleClose={handleCloseCheckoutModal}
          animateModal={animateModal}
        />
      )}
    </div>
  );
};

export default ProductDisplay;
