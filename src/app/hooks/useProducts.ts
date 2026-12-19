import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import type { VariantOption } from "@/lib/variantView";

export interface Product {
  id: string;
  name: string;
  price: string;
  originalPrice?: string;
  image: string;
  images?: string[];
  description: string;
  shortDescription?: string;
  category: string;
  categoryName?: string;
  subCategoryName?: string;
  rating: number;
  reviews: number;
  inStock: boolean;
  isOnSale: boolean;
  categoryId: string;
  subCategoryId?: string;
  stock?: number;
  salePercent?: number;
  features?: string[];
  /** True when the Customer must choose a Variant (on the product page) before buying. */
  hasVariants?: boolean;
  /** "GHS120.00 – GHS345.00" when the Variants cost different amounts. */
  priceRange?: string;
  /** The picker's heading. */
  variantLabel?: string;
  /** The picker's options; only on the product page. */
  variants?: VariantOption[];
}

export interface Category {
  id: string;
  name: string;
  count?: number;
  imageURL?: string;
  subCategories?: SubCategory[];
}

export interface SubCategory {
  id: string;
  name: string;
  categoryId: string;
}

interface ProductsFilters {
  categoryId?: string;
  subCategoryId?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  search?: string;
  sortBy?: string;
  page?: number;
  limit?: number;
}

// Fetch all categories
export const useCategories = () => {
  return useQuery({
    queryKey: ["categories"],
    queryFn: async (): Promise<Category[]> => {
      const response = await axios.get("/api/categories");
      return response.data.categories;
    },
    staleTime: 1000 * 60 * 10, // 10 minutes
  });
};

// Fetch products with filters
export const useProducts = (filters: ProductsFilters = {}) => {
  return useQuery({
    queryKey: ["products", filters],
    queryFn: async (): Promise<{
      products: Product[];
      total: number;
      pagination: {
        page: number;
        limit: number;
        totalPages: number;
        totalCount: number;
      };
    }> => {
      const params = new URLSearchParams();

      if (filters.categoryId && filters.categoryId !== "all") {
        params.append("categoryId", filters.categoryId);
      }
      if (filters.subCategoryId && filters.subCategoryId !== "all") {
        params.append("subCategoryId", filters.subCategoryId);
      }
      if (filters.minPrice && filters.minPrice > 0) {
        params.append("minPrice", filters.minPrice.toString());
      }
      if (filters.maxPrice && filters.maxPrice < 10000) {
        params.append("maxPrice", filters.maxPrice.toString());
      }
      if (filters.inStock) {
        params.append("inStock", "true");
      }
      if (filters.search) {
        params.append("search", filters.search);
      }
      if (filters.sortBy) {
        params.append("sortBy", filters.sortBy);
      }
      if (filters.page && filters.page > 0) {
        params.append("page", filters.page.toString());
      }
      if (filters.limit && filters.limit > 0) {
        params.append("limit", filters.limit.toString());
      }

      const response = await axios.get(`/api/products?${params}`);
      return response.data;
    },
    staleTime: 1000 * 60 * 5, // 5 minutes
  });
};

// Fetch single product
export const useProduct = (productId: string) => {
  return useQuery({
    queryKey: ["product", productId],
    queryFn: async (): Promise<Product> => {
      const response = await axios.get(`/api/products/${productId}`);
      return response.data.product;
    },
    enabled: !!productId,
    staleTime: 1000 * 60 * 10, // 10 minutes
  });
};
