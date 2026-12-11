export interface Product {
  id: string;
  title: string;
  price: number;
  originalPrice?: number;
  discountAmount?: number;
  currency: string;
  image: string;
  vendor: {
    name: string;
    city: string;
    verified: boolean;
    id: string;
    storeType?: 'general' | 'restaurant';
    openingTime?: string | null;
    closingTime?: string | null;
    isOpen?: boolean;
  };
  category: string;
  rating?: number;
  reviewsCount?: number;
  inStock: boolean;
  description?: string;
  gallery?: string[];
  specs?: Record<string, string>;
  isAnonymousVendor?: boolean;
  variantId?: string;
  variantAttributes?: Record<string, string>;
  isFeatured?: boolean;
  soldCount?: number;
  createdAt?: string;
}

export interface Store {
  id: string;
  name: string;
  city: string;
  address: string;
  verified: boolean;
  image: string;
  description: string;
  rating?: number;
  ordersCount?: number;
  productsCount?: number;
  categories?: Array<{ _id: string; title: string; slug?: string }>;
  createdAt?: string;
  deliveryBadge?: string;
  storeType?: 'general' | 'restaurant';
  openingTime?: string | null;
  closingTime?: string | null;
  isOpen?: boolean;
}

export interface CartItem {
  unavailableReason?: string;
  priceChanged?: boolean;
  product: Product;
  quantity: number;
  selectedColor?: string;
  selectedSize?: string;
  selectedVariantId?: string;
}
