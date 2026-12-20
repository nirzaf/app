export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  productCount?: number;
}

export interface Product {
  id: number;
  categoryId: number;
  categoryName?: string;
  categorySlug?: string;
  name: string;
  slug: string;
  description: string;
  priceCents: number;
  compareAtPriceCents: number | null;
  currency: string;
  imageUrl: string;
  stock: number;
  rating: number;
  reviewCount: number;
  featured: boolean;
  createdAt: string;
}

export interface CartItem {
  id: number;
  sessionId: string;
  productId: number;
  quantity: number;
  productName: string;
  productSlug: string;
  productImageUrl: string;
  unitPriceCents: number;
  lineTotalCents: number;
  stock: number;
}

export interface CartSummary {
  sessionId: string;
  items: CartItem[];
  itemCount: number;
  subtotalCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  freeShippingThresholdCents: number;
}

export interface OrderItem {
  id: number;
  orderId: number;
  productId: number;
  productName: string;
  productImageUrl: string;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
}

export interface Order {
  id: number;
  orderNumber: string;
  sessionId: string;
  customerName: string;
  customerEmail: string;
  shippingAddress: string;
  shippingCity: string;
  shippingPostalCode: string;
  shippingCountry: string;
  status: 'confirmed' | 'processing' | 'shipped' | 'delivered';
  subtotalCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  createdAt: string;
  items: OrderItem[];
}
