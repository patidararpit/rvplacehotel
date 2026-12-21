import type { KitchenOrder } from "@/types/checkout";
import { FileText, Utensils, X } from "lucide-react";
export interface FoodGstModalProps {
  isOpen: boolean;
  onClose: () => void;
  kitchenOrders: KitchenOrder[];
  foodAmount: number;
  gstType: string;
  gstPercent: number;
  gstAmount: number;
  cgstPercent: number;
  cgstAmount: number;
  sgstPercent: number;
  sgstAmount: number;
  igstPercent: number;
  igstAmount: number;
  taxableAmount: number;
  grandTotal: number;
}

export function FoodGstModal({
  isOpen,
  onClose,
  kitchenOrders,
  foodAmount,
  gstType,
  gstPercent,
  gstAmount,
  cgstPercent,
  cgstAmount,
  sgstPercent,
  sgstAmount,
  igstPercent,
  igstAmount,
  taxableAmount,
  grandTotal,
}: FoodGstModalProps) {
  if (!isOpen) return null;

  const deliveredOrders = kitchenOrders.filter(
    (o) => o.orderStatus === "DELIVERED",
  );

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-6">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden border border-border">
        <div className="shrink-0 px-4 sm:px-6 py-4 border-b border-border flex justify-between items-center bg-gray-50/50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-emerald-100 rounded-xl">
              <Utensils className="w-5 h-5 text-emerald-600" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-foreground">
                Food Billing & GST Details
              </h2>
              <p className="text-[11px] sm:text-xs text-muted-foreground">
                Delivered kitchen orders only
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X className="w-5 h-5 text-muted-foreground" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-foreground mb-3 flex items-center gap-2">
              <Utensils className="w-4 h-4 text-emerald-600" />
              Delivered Food Orders ({deliveredOrders.length})
            </h3>

            {deliveredOrders.length === 0 ? (
              <div className="text-center py-6 text-muted-foreground text-xs sm:text-sm border-2 border-dashed border-gray-200 rounded-xl">
                No delivered food orders
              </div>
            ) : (
              <div className="space-y-3">
                {deliveredOrders.map((order) => (
                  <div
                    key={order._id}
                    className="rounded-xl border border-gray-200 overflow-hidden"
                  >
                    <div className="px-4 py-2 bg-gray-50 border-b border-gray-200 flex justify-between items-center">
                      <span className="text-xs font-semibold text-foreground">
                        Order #{order.orderNumber}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-medium">
                        DELIVERED
                      </span>
                    </div>
                    <div className="p-3 space-y-1.5">
                      {(order.items || []).map((item, idx) => (
                        <div
                          key={idx}
                          className="flex justify-between text-xs text-muted-foreground"
                        >
                          <span>
                            {item.itemName} — {item.quantity} × ₹{item.price}
                          </span>
                          <span className="font-medium text-foreground">
                            ₹{item.subtotal}
                          </span>
                        </div>
                      ))}
                      <div className="flex justify-between pt-2 mt-1 border-t border-gray-100 text-xs sm:text-sm">
                        <span className="font-semibold text-foreground">
                          Order Total
                        </span>
                        <span className="font-bold text-emerald-600">
                          ₹{order.totalAmount}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-3 flex justify-between items-center px-4 py-3 bg-emerald-50 rounded-xl border border-emerald-200">
              <span className="text-xs sm:text-sm font-bold text-emerald-900">
                Food Subtotal
              </span>
              <span className="text-base sm:text-lg font-bold text-emerald-700">
                ₹{Math.round(foodAmount)}
              </span>
            </div>
          </div>

          <div>
            <h3 className="text-xs sm:text-sm font-bold text-foreground mb-3 flex items-center gap-2">
              <FileText className="w-4 h-4 text-primary" />
              GST Summary
            </h3>

            <div className="rounded-xl border border-gray-200 bg-white overflow-hidden text-xs sm:text-sm">
              <div className="p-4 space-y-2">
                <div className="flex justify-between py-1.5">
                  <span className="text-gray-600">Taxable Amount</span>
                  <span className="font-medium">
                    ₹{Math.round(taxableAmount)}
                  </span>
                </div>

                <div className="flex justify-between py-1.5 border-t border-gray-100">
                  <span className="text-gray-600">GST Rate</span>
                  <span className="font-medium">{gstPercent}%</span>
                </div>

                {gstType === "CGST_SGST" ? (
                  <>
                    <div className="flex justify-between py-1.5 border-t border-gray-100">
                      <span className="text-gray-600">CGST {cgstPercent}%</span>
                      <span className="font-medium">
                        ₹{Math.round(cgstAmount)}
                      </span>
                    </div>
                    <div className="flex justify-between py-1.5 border-t border-gray-100">
                      <span className="text-gray-600">SGST {sgstPercent}%</span>
                      <span className="font-medium">
                        ₹{Math.round(sgstAmount)}
                      </span>
                    </div>
                  </>
                ) : gstType === "IGST" ? (
                  <div className="flex justify-between py-1.5 border-t border-gray-100">
                    <span className="text-gray-600">IGST {igstPercent}%</span>
                    <span className="font-medium">
                      ₹{Math.round(igstAmount)}
                    </span>
                  </div>
                ) : (
                  <div className="flex justify-between py-1.5 border-t border-gray-100 text-gray-500">
                    <span>GST</span>
                    <span>Not Applicable</span>
                  </div>
                )}

                <div className="flex justify-between py-2 border-t border-gray-200 font-semibold">
                  <span className="text-foreground">GST Total</span>
                  <span className="text-primary">₹{Math.round(gstAmount)}</span>
                </div>

                <div className="flex justify-between py-3 border-t-2 border-gray-200 bg-gray-50 -mx-4 px-4 mt-2 font-bold">
                  <span className="text-foreground">Grand Total</span>
                  <span className="text-base sm:text-lg text-primary">
                    ₹{Math.round(grandTotal)}
                  </span>
                </div>
              </div>
            </div>

            <p className="text-[11px] text-muted-foreground mt-3 text-center">
              GST percentage and breakup are calculated by the backend.
            </p>
          </div>
        </div>

        <div className="shrink-0 px-4 sm:px-6 py-4 border-t border-border flex justify-end bg-gray-50/50">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-6 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 rounded-xl transition-all font-medium text-xs sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-400"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
