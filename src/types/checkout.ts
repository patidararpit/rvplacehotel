export interface ExtraCharge {
  id: string;
  narrationId?: string;
  laundryId?: string;
  name: string;
  amount: number;
  reason?: string;
  quantity?: number;
  total?: number;
  category?: string;
  isCustom?: boolean;
  isSystemGenerated?: boolean;
}

export interface KitchenOrderItem {
  menuItemId: string;
  itemName: string;
  itemCode: string;
  price: number;
  quantity: number;
  subtotal: number;
}

export interface KitchenOrder {
  _id: string;
  order_id?: string;
  orderNumber: string;
  orderType: "ROOM_ORDER" | "RESTAURANT_ORDER";
  bookingId?: string;
  roomId?: string;
  items: KitchenOrderItem[];
  quantity: number;
  totalAmount: number;
  orderStatus: "PENDING" | "PREPARING" | "READY" | "DELIVERED" | "CANCELLED";
  createdAt: string;
  billSynced?: boolean;
  inventorySynced?: boolean;
}
