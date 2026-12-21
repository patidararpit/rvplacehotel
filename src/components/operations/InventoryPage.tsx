import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { hasAccess } from "@/lib/permissions";
import {
  inventory_list,
  inventory_create_update,
  inventory_movement,
  inventory_delete,
  inventory_logs,
  get_menu_item_list,
} from "@/services/Serviceconnection";
import {
  Panel,
  Choice,
  TextField,
  SaveButton,
  Feedback,
  Pager,
} from "./shared";
import {
  useOperations,
  useChoices,
  rows,
  str,
  refName,
} from "./operations-data";

export function InventoryPage() {
  const allowed = hasAccess("view_inventory", "manage_inventory");
  const manage = hasAccess("manage_inventory");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [lowStockOnly, setLow] = useState(false);
  const [menu, setMenu] = useState("");
  const [itemType, setItemType] = useState("");
  const [editingId, setEditingId] = useState("");
  const [itemName, setItemName] = useState("");
  const [unit, setUnit] = useState("unit");
  const [threshold, setThreshold] = useState("0");
  const [item, setItem] = useState("");
  const [stockSearch, setStockSearch] = useState("");
  const [stockPage, setStockPage] = useState(1);
  const [action, setAction] = useState("STOCK_IN");
  const [quantity, setQuantity] = useState("1");
  const [notes, setNotes] = useState("");
  const [showLogs, setShowLogs] = useState(false);
  const [logPage, setLogPage] = useState(1);
  const api = useOperations(
    allowed,
    inventory_list,
    { page, search, lowStockOnly },
    "items",
  );
  const logs = useOperations(
    allowed && showLogs,
    inventory_logs,
    { page: logPage },
    "logs",
  );
  const choices = useChoices(manage, { menu: get_menu_item_list });
  const stockChoices = useOperations(
    manage,
    inventory_list,
    { page: stockPage, search: stockSearch },
    "items",
  );
  return (
    <>
      <PageHeader
        title="Inventory"
        description="Track physical hotel supplies and menu stock. Addon and laundry service prices are managed separately."
        actions={
          hasAccess("view_addons") && (
            <Button variant="outline" asChild>
              <Link to="/app/addons">Addons / service prices</Link>
            </Button>
          )
        }
      />
      <Feedback
        allowed={allowed}
        loading={api.loading}
        error={api.error}
        reload={api.reload}
      />
      {allowed && (
        <>
          {manage && (
            <div className="grid gap-5 lg:grid-cols-2">
              <Panel title="Stock item and alert threshold">
                <Feedback
                  allowed
                  loading={false}
                  error={choices.error}
                  reload={choices.reload}
                />
                <form
                  className="grid gap-4 sm:grid-cols-2"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    if (
                      await api.mutate(inventory_create_update, {
                        itemType,
                        inventory_id: editingId || undefined,
                        itemName,
                        menu_item_id: menu,
                        unit,
                        lowStockThreshold: Number(threshold),
                      })
                    ) {
                      setEditingId("");
                      setItemType("");
                      setMenu("");
                      setItemName("");
                      setUnit("unit");
                      setThreshold("0");
                      void stockChoices.reload();
                    }
                  }}
                >
                  <Choice
                    label="Item type"
                    value={itemType}
                    onChange={(value) => {
                      setItemType(value);
                      setEditingId("");
                      setMenu("");
                      setItemName("");
                    }}
                    options={[
                      { value: "SUPPLY", label: "Hotel supply" },
                      { value: "MENU", label: "Menu item" },
                    ]}
                  />
                  {itemType === "SUPPLY" ? (
                    <TextField
                      label="Item name"
                      value={itemName}
                      onChange={setItemName}
                    />
                  ) : itemType === "MENU" ? (
                    <Choice
                      label="Menu item"
                      value={menu}
                      onChange={setMenu}
                      options={rows(
                        choices.data.menu?.menuItems ||
                          choices.data.menu?.items,
                      )
                        .filter((row) => row.isActive !== false)
                        .map((row) => ({
                          value: str(row.menu_item_id),
                          label: str(row.itemName),
                        }))}
                    />
                  ) : null}
                  <TextField
                    label="Stock unit"
                    value={unit}
                    onChange={setUnit}
                  />
                  <TextField
                    label="Low stock threshold"
                    type="number"
                    min="0"
                    step="0.01"
                    value={threshold}
                    onChange={setThreshold}
                  />
                  <div className="flex items-end">
                    <SaveButton
                      saving={api.saving}
                      label={editingId ? "Update item" : "Save"}
                    />
                    {editingId && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setEditingId("");
                          setItemType("");
                          setMenu("");
                          setItemName("");
                          setUnit("unit");
                          setThreshold("0");
                        }}
                      >
                        New item
                      </Button>
                    )}
                  </div>
                </form>
              </Panel>
              <Panel title="Record a stock movement">
                <form
                  className="grid gap-4 sm:grid-cols-2"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    if (
                      await api.mutate(inventory_movement, {
                        inventory_id: item,
                        action,
                        quantity: Number(quantity),
                        notes,
                      })
                    ) {
                      setNotes("");
                      void logs.reload();
                      void stockChoices.reload();
                    }
                  }}
                >
                  <Feedback
                    allowed
                    loading={stockChoices.loading}
                    error={stockChoices.error}
                    reload={stockChoices.reload}
                  />
                  <TextField
                    required={false}
                    label="Find stock item"
                    value={stockSearch}
                    onChange={(value) => {
                      setStockSearch(value);
                      setStockPage(1);
                    }}
                  />
                  <Choice
                    label="Stock item"
                    value={item}
                    onChange={setItem}
                    options={stockChoices.items.map((row) => ({
                      value: str(row.inventory_id),
                      label: str(row.itemName),
                    }))}
                  />
                  <Pager
                    page={stockPage}
                    total={Number(stockChoices.data.total || 0)}
                    onChange={setStockPage}
                  />
                  <Choice
                    label="Movement"
                    value={action}
                    onChange={setAction}
                    options={[
                      { value: "STOCK_IN", label: "Stock in" },
                      { value: "STOCK_OUT", label: "Stock out" },
                      { value: "ADJUSTMENT", label: "Set counted stock" },
                    ]}
                  />
                  <TextField
                    label={
                      action === "ADJUSTMENT" ? "Counted quantity" : "Quantity"
                    }
                    type="number"
                    min={action === "ADJUSTMENT" ? "0" : "0.01"}
                    step="0.01"
                    value={quantity}
                    onChange={setQuantity}
                  />
                  <TextField
                    required={false}
                    label="Movement notes"
                    value={notes}
                    onChange={setNotes}
                  />
                  <SaveButton saving={api.saving} label="Record movement" />
                </form>
              </Panel>
            </div>
          )}
          <Panel title="Current stock">
            <div className="mb-4 flex flex-wrap items-end gap-4">
              <TextField
                required={false}
                label="Search stock"
                value={search}
                onChange={(value) => {
                  setSearch(value);
                  setPage(1);
                }}
              />
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={lowStockOnly}
                  onChange={(event) => {
                    setLow(event.target.checked);
                    setPage(1);
                  }}
                />
                Low stock only
              </label>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  {[
                    "Item",
                    "Quantity",
                    "Unit",
                    "Threshold",
                    "Alert",
                    "Actions",
                  ].map((label) => (
                    <TableHead key={label}>{label}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {!api.items.length && !api.loading && (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="text-center text-muted-foreground"
                    >
                      No stock items found. Create a physical supply or link a
                      Kitchen menu item to begin.
                    </TableCell>
                  </TableRow>
                )}
                {api.items.map((row) => (
                  <TableRow key={str(row.inventory_id)}>
                    <TableCell>
                      {str(row.itemName)}
                      <br />
                      <span className="text-xs text-muted-foreground">
                        {str(row.itemType || "MENU")}
                      </span>
                    </TableCell>
                    <TableCell>{str(row.currentStock)}</TableCell>
                    <TableCell>{str(row.unit)}</TableCell>
                    <TableCell>{str(row.lowStockThreshold)}</TableCell>
                    <TableCell>
                      <Badge
                        variant={row.lowStock ? "destructive" : "secondary"}
                      >
                        {row.lowStock ? "Low stock" : "In stock"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {manage && (
                        <div className="flex gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setEditingId(str(row.inventory_id));
                              setItemType(str(row.itemType || "MENU"));
                              setItemName(str(row.itemName));
                              setMenu(str(row.menuItemId));
                              setUnit(str(row.unit));
                              setThreshold(str(row.lowStockThreshold));
                            }}
                          >
                            Edit
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={
                              api.saving || Number(row.currentStock) !== 0
                            }
                            onClick={() =>
                              void api.mutate(inventory_delete, {
                                inventory_id: row.inventory_id,
                              })
                            }
                          >
                            Archive
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pager
              page={page}
              total={Number(api.data.total || 0)}
              onChange={setPage}
            />
          </Panel>
          <Button
            variant="outline"
            onClick={() => setShowLogs((value) => !value)}
          >
            {showLogs ? "Hide" : "View"} stock movement history
          </Button>
          {showLogs && (
            <Panel title="Stock movement history">
              <Feedback
                allowed
                loading={logs.loading}
                error={logs.error}
                reload={logs.reload}
              />
              <Table>
                <TableHeader>
                  <TableRow>
                    {[
                      "Date",
                      "Item",
                      "Action",
                      "Quantity",
                      "Before",
                      "After",
                      "Notes",
                    ].map((label) => (
                      <TableHead key={label}>{label}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {!logs.items.length && (
                    <TableRow>
                      <TableCell colSpan={7}>No movements recorded.</TableCell>
                    </TableRow>
                  )}
                  {logs.items.map((row) => (
                    <TableRow key={str(row.log_id)}>
                      <TableCell>
                        {new Date(str(row.createdAt)).toLocaleString("en-IN")}
                      </TableCell>
                      <TableCell>
                        {refName(row.inventoryId, "itemName") ||
                          refName(row.menuItemId, "itemName")}
                      </TableCell>
                      <TableCell>{str(row.action)}</TableCell>
                      <TableCell>{str(row.quantity)}</TableCell>
                      <TableCell>{str(row.previousStock)}</TableCell>
                      <TableCell>{str(row.newStock)}</TableCell>
                      <TableCell>{str(row.notes)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Pager
                page={logPage}
                total={Number(logs.data.total || 0)}
                onChange={setLogPage}
              />
            </Panel>
          )}
        </>
      )}
    </>
  );
}
