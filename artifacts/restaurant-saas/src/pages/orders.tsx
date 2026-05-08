import { useState } from "react";
import { useListOrders, useUpdateOrderStatus, useCreateOrder, useCancelOrder, getListOrdersQueryKey } from "@workspace/api-client-react";
import type { Order } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Plus, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

const STATUS_COLORS: Record<string, string> = {
  pending: "bg-yellow-500/15 text-yellow-600 dark:text-yellow-400",
  confirmed: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
  preparing: "bg-orange-500/15 text-orange-600 dark:text-orange-400",
  ready: "bg-green-500/15 text-green-600 dark:text-green-400",
  delivered: "bg-muted text-muted-foreground",
  cancelled: "bg-red-500/15 text-red-500",
};

const STATUS_FLOW: Record<string, string> = {
  pending: "confirmed",
  confirmed: "preparing",
  preparing: "ready",
  ready: "delivered",
};

const TYPE_LABELS: Record<string, string> = { dine_in: "Dine-in", delivery: "Delivery", pickup: "Pickup" };

export default function Orders() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const params = {
    page,
    limit: 20,
    ...(statusFilter !== "all" && { status: statusFilter }),
    ...(typeFilter !== "all" && { type: typeFilter }),
  };

  const { data, isLoading } = useListOrders(params, { query: { queryKey: getListOrdersQueryKey(params) } });
  const updateStatus = useUpdateOrderStatus();
  const cancelOrder = useCancelOrder();

  const invalidate = () => queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });

  const handleStatusUpdate = (orderId: string, status: string) => {
    updateStatus.mutate({ id: orderId, data: { status: status as Order["status"] } }, {
      onSuccess: () => { toast({ title: "Status updated" }); invalidate(); if (selectedOrder?.id === orderId) setSelectedOrder(o => o ? { ...o, status: status as Order["status"] } : o); },
      onError: () => toast({ title: "Failed to update status", variant: "destructive" }),
    });
  };

  const handleCancel = (orderId: string) => {
    cancelOrder.mutate({ id: orderId }, {
      onSuccess: () => { toast({ title: "Order cancelled" }); invalidate(); setSelectedOrder(null); },
      onError: () => toast({ title: "Failed to cancel order", variant: "destructive" }),
    });
  };

  const total = data?.total ?? 0;
  const totalPages = Math.ceil(total / 20);

  return (
    <div className="flex-1 overflow-y-auto p-6 md:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Orders</h1>
          <p className="text-muted-foreground text-sm">{total} total order{total !== 1 ? "s" : ""}</p>
        </div>
        <Button data-testid="button-new-order" onClick={() => setCreateOpen(true)}>
          <Plus className="w-4 h-4 mr-2" />New Order
        </Button>
      </div>

      <div className="flex gap-3">
        <Select value={statusFilter} onValueChange={v => { setStatusFilter(v); setPage(1); }}>
          <SelectTrigger className="w-40" data-testid="select-status"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {["pending", "confirmed", "preparing", "ready", "delivered", "cancelled"].map(s => (
              <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={typeFilter} onValueChange={v => { setTypeFilter(v); setPage(1); }}>
          <SelectTrigger className="w-36" data-testid="select-type"><SelectValue placeholder="Type" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            <SelectItem value="dine_in">Dine-in</SelectItem>
            <SelectItem value="delivery">Delivery</SelectItem>
            <SelectItem value="pickup">Pickup</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-px">
              {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-14 w-full rounded-none first:rounded-t-lg last:rounded-b-lg" />)}
            </div>
          ) : !data?.items?.length ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-3">
                <Plus className="w-5 h-5 text-muted-foreground" />
              </div>
              <p className="font-medium">No orders found</p>
              <p className="text-sm text-muted-foreground mt-1">Create your first order to get started</p>
            </div>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="border-b bg-muted/30">
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">#</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Customer</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Type</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Status</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Total</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Date</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map(order => (
                  <tr key={order.id} data-testid={`row-order-${order.id}`}
                    className="border-b last:border-0 hover:bg-muted/30 cursor-pointer transition-colors"
                    onClick={() => setSelectedOrder(order)}>
                    <td className="px-4 py-3 text-sm font-mono font-medium">#{order.number}</td>
                    <td className="px-4 py-3 text-sm">{order.customerName ?? "Walk-in"}{order.tableNumber ? ` · T${order.tableNumber}` : ""}</td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">{TYPE_LABELS[order.type] ?? order.type}</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs font-medium px-2 py-0.5 rounded-full capitalize ${STATUS_COLORS[order.status] ?? ""}`}>
                        {order.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm font-medium">R${order.total.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">{new Date(order.createdAt).toLocaleDateString()}</td>
                    <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                      {STATUS_FLOW[order.status] && (
                        <Button size="sm" variant="outline" className="text-xs h-7"
                          onClick={() => handleStatusUpdate(order.id, STATUS_FLOW[order.status])}>
                          Mark {STATUS_FLOW[order.status]}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}><ChevronLeft className="w-4 h-4" /></Button>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}><ChevronRight className="w-4 h-4" /></Button>
          </div>
        </div>
      )}

      <Sheet open={!!selectedOrder} onOpenChange={open => !open && setSelectedOrder(null)}>
        <SheetContent className="w-[400px] sm:w-[500px] overflow-y-auto">
          {selectedOrder && (
            <>
              <SheetHeader>
                <SheetTitle>Order #{selectedOrder.number}</SheetTitle>
              </SheetHeader>
              <div className="mt-6 space-y-5">
                <div className="flex items-center justify-between">
                  <span className={`text-sm font-medium px-3 py-1 rounded-full capitalize ${STATUS_COLORS[selectedOrder.status] ?? ""}`}>{selectedOrder.status}</span>
                  <span className="text-sm text-muted-foreground">{new Date(selectedOrder.createdAt).toLocaleString()}</span>
                </div>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div><p className="text-muted-foreground text-xs mb-0.5">Type</p><p className="font-medium">{TYPE_LABELS[selectedOrder.type]}</p></div>
                  {selectedOrder.customerName && <div><p className="text-muted-foreground text-xs mb-0.5">Customer</p><p className="font-medium">{selectedOrder.customerName}</p></div>}
                  {selectedOrder.tableNumber && <div><p className="text-muted-foreground text-xs mb-0.5">Table</p><p className="font-medium">{selectedOrder.tableNumber}</p></div>}
                </div>
                {selectedOrder.notes && (
                  <div className="p-3 rounded-lg bg-muted/50 text-sm">
                    <p className="text-muted-foreground text-xs mb-1">Notes</p>
                    <p>{selectedOrder.notes}</p>
                  </div>
                )}
                <div className="border-t pt-4">
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className="text-muted-foreground">Subtotal</span>
                    <span>R${selectedOrder.subtotal.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm mb-3">
                    <span className="text-muted-foreground">Tax (10%)</span>
                    <span>R${selectedOrder.tax.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex items-center justify-between font-semibold">
                    <span>Total</span>
                    <span className="text-lg text-primary">R${selectedOrder.total.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>
                  </div>
                </div>
                <div className="flex gap-2 pt-2">
                  {STATUS_FLOW[selectedOrder.status] && (
                    <Button className="flex-1" onClick={() => handleStatusUpdate(selectedOrder.id, STATUS_FLOW[selectedOrder.status])}>
                      Mark as {STATUS_FLOW[selectedOrder.status]}
                    </Button>
                  )}
                  {selectedOrder.status !== "cancelled" && selectedOrder.status !== "delivered" && (
                    <Button variant="destructive" size="icon" onClick={() => handleCancel(selectedOrder.id)}>
                      <X className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create New Order</DialogTitle></DialogHeader>
          <div className="py-4 text-center text-muted-foreground text-sm">
            <p>Add items from your menu and assign to a table or delivery.</p>
            <Button className="mt-4" variant="outline" onClick={() => setCreateOpen(false)}>Close</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
