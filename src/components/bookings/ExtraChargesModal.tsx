import { ApiErrorAlert } from "@/components/ApiErrorAlert";
import { normalizeApiError } from "@/lib/api-error";
import type { ExtraCharge } from "@/types/checkout";
import { Edit, Plus, PlusCircle, Save, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
export interface ExtraChargesModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingExtras: ExtraCharge[];
  onSave: (extras: ExtraCharge[]) => void;
  onRemove: (id: string) => void;
  onUpdate: (id: string, updates: Partial<ExtraCharge>) => void;
  onAdd: (extra: ExtraCharge) => void;
}

export function ExtraChargesModal({
  isOpen,
  onClose,
  existingExtras,
  onRemove,
  onUpdate,
  onAdd,
}: ExtraChargesModalProps) {
  const [formError, setFormError] = useState("");
  const [newExtraName, setNewExtraName] = useState("");
  const [newExtraAmount, setNewExtraAmount] = useState("");
  const [newExtraReason, setNewExtraReason] = useState("");
  const [newExtraQuantity, setNewExtraQuantity] = useState("1");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editReason, setEditReason] = useState("");
  const [editQuantity, setEditQuantity] = useState("1");
  const [localExtras, setLocalExtras] = useState<ExtraCharge[]>([]);

  useEffect(() => {
    if (isOpen) setLocalExtras(existingExtras.map((e) => ({ ...e })));
  }, [isOpen, existingExtras]);

  const handleAddExtra = () => {
    const amount = parseFloat(newExtraAmount);
    const quantity = Number(newExtraQuantity);

    if (!newExtraName.trim()) {
      setFormError("Please enter an extra charge name");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError("Please enter a valid amount");
      return;
    }

    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      setFormError("Quantity must be a positive whole number.");
      return;
    }
    setFormError("");
    const newExtra: ExtraCharge = {
      id: `extra-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      name: newExtraName.trim(),
      amount: Math.round(amount),
      reason: newExtraReason.trim() || undefined,
      quantity,
      total: Math.round(amount * quantity),
      isCustom: true,
    };

    setLocalExtras((prev) => [...prev, newExtra]);
    onAdd(newExtra);
    setNewExtraName("");
    setNewExtraAmount("");
    setNewExtraReason("");
    setNewExtraQuantity("1");
  };

  const handleRemoveExtra = (id: string) => {
    setLocalExtras((prev) => prev.filter((e) => e.id !== id));
    onRemove(id);
  };

  const startEditing = (extra: ExtraCharge) => {
    setEditingId(extra.id);
    setEditName(extra.name);
    setEditAmount(String(extra.amount));
    setEditReason(extra.reason || "");
    setEditQuantity(String(extra.quantity || 1));
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditName("");
    setEditAmount("");
    setEditReason("");
    setEditQuantity("1");
  };

  const saveEditing = (id: string) => {
    const amount = parseFloat(editAmount);
    const quantity = Number(editQuantity);
    if (!editName.trim()) return setFormError("Please enter a valid name");
    if (isNaN(amount) || amount <= 0)
      return setFormError("Please enter a valid amount");

    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      setFormError("Quantity must be a positive whole number.");
      return;
    }
    setFormError("");
    const updated: Partial<ExtraCharge> = {
      name: editName.trim(),
      amount: Math.round(amount),
      quantity,
      total: Math.round(amount * quantity),
      reason: editReason.trim() || undefined,
    };

    setLocalExtras((prev) =>
      prev.map((e) => (e.id === id ? { ...e, ...updated } : e)),
    );
    onUpdate(id, updated);
    cancelEditing();
  };

  const totalExtras = localExtras.reduce(
    (sum, e) => sum + (e.total || e.amount || 0),
    0,
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-6">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden border border-border">
        <ApiErrorAlert
          error={formError ? normalizeApiError(new Error(formError)) : null}
        />

        <div className="shrink-0 px-4 sm:px-6 py-4 border-b border-border flex justify-between items-center bg-gray-50/50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-amber-100 rounded-xl">
              <PlusCircle className="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-foreground">
                Extra Charges
              </h2>
              <p className="text-[11px] sm:text-xs text-muted-foreground">
                Add additional charges to the guest's bill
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

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          <div className="rounded-xl border border-gray-200 p-3 sm:p-4 bg-gray-50/50">
            <h4 className="text-xs sm:text-sm font-semibold text-foreground mb-3">
              Add New Extra Charge
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 sm:gap-3">
              <div className="sm:col-span-2">
                <input
                  type="text"
                  aria-label="Charge name"
                  value={newExtraName}
                  onChange={(e) => setNewExtraName(e.target.value)}
                  placeholder="Charge name (e.g. Laundry)"
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary text-xs sm:text-sm bg-white"
                />
              </div>
              <input
                type="number"
                aria-label="Charge amount"
                value={newExtraAmount}
                onChange={(e) => setNewExtraAmount(e.target.value)}
                placeholder="Rate (₹)"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary text-xs sm:text-sm bg-white"
                min="0"
                step="1"
              />
              <input
                type="number"
                aria-label="Charge quantity"
                value={newExtraQuantity}
                onChange={(e) => setNewExtraQuantity(e.target.value)}
                placeholder="Qty"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary text-xs sm:text-sm bg-white"
                min="1"
                step="1"
              />
            </div>
            <div className="mt-3 flex flex-col sm:flex-row gap-2.5 sm:gap-3">
              <input
                type="text"
                aria-label="Charge reason"
                value={newExtraReason}
                onChange={(e) => setNewExtraReason(e.target.value)}
                placeholder="Reason or notes (optional)"
                className="flex-1 px-3 py-2 border border-gray-200 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary text-xs sm:text-sm bg-white"
              />
              <button
                type="button"
                onClick={handleAddExtra}
                className="w-full sm:w-auto px-4 py-2 bg-primary text-white rounded-lg text-xs sm:text-sm font-semibold hover:bg-primary/90 transition-colors flex items-center justify-center gap-2 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Plus className="w-4 h-4" /> Add Charge
              </button>
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-3">
              <h4 className="text-xs sm:text-sm font-semibold text-foreground">
                Added Extras ({localExtras.length})
              </h4>
              <span className="text-xs sm:text-sm font-bold text-amber-600">
                Total: ₹{Math.round(totalExtras)}
              </span>
            </div>

            {localExtras.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground text-xs sm:text-sm border-2 border-dashed border-gray-200 rounded-xl">
                No extra charges added yet
              </div>
            ) : (
              <div className="space-y-2">
                {localExtras.map((extra) => (
                  <div
                    key={extra.id}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-xl border gap-2.5 ${
                      extra.isCustom
                        ? "border-blue-200 bg-blue-50/50"
                        : "border-gray-200 bg-gray-50/50"
                    }`}
                  >
                    {editingId === extra.id ? (
                      <div className="flex-1 grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <input
                          type="text"
                          aria-label="Edit extra name"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="sm:col-span-2 px-3 py-1.5 border border-gray-300 rounded-lg text-xs sm:text-sm"
                        />
                        <input
                          type="number"
                          aria-label="Edit extra amount"
                          value={editAmount}
                          onChange={(e) => setEditAmount(e.target.value)}
                          className="px-3 py-1.5 border border-gray-300 rounded-lg text-xs sm:text-sm"
                        />
                        <input
                          type="number"
                          aria-label="Edit extra quantity"
                          value={editQuantity}
                          onChange={(e) => setEditQuantity(e.target.value)}
                          className="px-3 py-1.5 border border-gray-300 rounded-lg text-xs sm:text-sm"
                        />
                        <div className="sm:col-span-4 mt-2 flex flex-wrap gap-2">
                          <input
                            type="text"
                            aria-label="Edit extra reason"
                            value={editReason}
                            onChange={(e) => setEditReason(e.target.value)}
                            placeholder="Reason (optional)"
                            className="flex-1 min-w-[200px] px-3 py-1.5 border border-gray-300 rounded-lg text-xs sm:text-sm"
                          />
                          <button
                            type="button"
                            onClick={() => saveEditing(extra.id)}
                            className="px-3 py-1.5 bg-green-600 text-white rounded-lg text-xs sm:text-sm font-medium flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
                          >
                            <Save className="w-3.5 h-3.5" /> Save
                          </button>
                          <button
                            type="button"
                            onClick={cancelEditing}
                            className="px-3 py-1.5 bg-gray-200 text-gray-700 rounded-lg text-xs sm:text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-400"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-foreground text-xs sm:text-sm">
                              {extra.name}
                            </span>
                            {extra.narrationId && (
                              <span className="text-xs text-muted-foreground">
                                Edit through booking narration
                              </span>
                            )}
                            {extra.isCustom && (
                              <span className="px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded text-[10px] font-medium">
                                Custom
                              </span>
                            )}
                            {extra.isSystemGenerated && (
                              <span className="px-1.5 py-0.5 bg-purple-100 text-purple-700 rounded text-[10px] font-medium">
                                Auto
                              </span>
                            )}
                          </div>
                          {extra.reason && (
                            <p className="text-xs text-muted-foreground truncate mt-0.5">
                              {extra.reason}
                            </p>
                          )}
                          <div className="flex items-center gap-2 sm:gap-3 mt-1 text-xs text-muted-foreground">
                            <span>
                              ₹{Math.round(extra.amount)} ×{" "}
                              {extra.quantity || 1}
                            </span>
                            {extra.quantity && extra.quantity > 1 && (
                              <span className="font-semibold text-amber-600">
                                = ₹
                                {Math.round(
                                  extra.total ||
                                    extra.amount * (extra.quantity || 1),
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 self-end sm:self-center">
                          <button
                            type="button"
                            disabled={!!extra.narrationId}
                            aria-label="Edit charge"
                            onClick={() => startEditing(extra)}
                            className="p-1.5 text-blue-600 hover:bg-blue-100 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                            title="Edit"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={!!extra.narrationId}
                            aria-label="Remove charge"
                            onClick={() => handleRemoveExtra(extra.id)}
                            className="p-1.5 text-red-600 hover:bg-red-100 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                            title="Remove"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="shrink-0 px-4 sm:px-6 py-4 border-t border-border flex flex-col sm:flex-row justify-between items-center gap-3 bg-gray-50/50">
          <div className="text-xs sm:text-sm">
            <span className="text-muted-foreground">Total Extra Charges:</span>
            <span className="font-bold text-amber-600 ml-2">
              ₹{Math.round(totalExtras)}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-6 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 rounded-xl transition-all font-medium text-xs sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-400"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
