export interface PlaceOrderDto {
  sku: string;
  qty: number;
  unitPriceCents: number;
  country: string;
  customerId: string;
}

export interface PricedOrder extends PlaceOrderDto {
  orderId: string;
  totalCents: number;
  region: 'domestic' | 'international';
}

export interface RoutedOrder extends PricedOrder {
  fulfillment: 'warehouse-mx' | 'cross-border';
}

export function isPlaceOrder(payload: unknown): payload is PlaceOrderDto {
  if (typeof payload !== 'object' || payload === null) {
    return false;
  }
  const value = payload as Record<string, unknown>;
  return (
    typeof value.sku === 'string' &&
    typeof value.qty === 'number' &&
    typeof value.unitPriceCents === 'number' &&
    typeof value.country === 'string' &&
    typeof value.customerId === 'string'
  );
}
