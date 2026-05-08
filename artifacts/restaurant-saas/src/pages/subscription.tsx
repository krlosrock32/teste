import { useState } from "react";
import { useGetSubscription, useListPlans, useListInvoices, useCreateCheckout, useCancelSubscription, getGetSubscriptionQueryKey, getListPlansQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Check, CreditCard, AlertTriangle } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<string, string> = {
  active: "bg-green-500/15 text-green-600",
  trialing: "bg-blue-500/15 text-blue-600",
  past_due: "bg-orange-500/15 text-orange-600",
  cancelled: "bg-red-500/15 text-red-500",
  incomplete: "bg-yellow-500/15 text-yellow-600",
};

export default function Subscription() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [cancelDialog, setCancelDialog] = useState(false);
  const [upgrading, setUpgrading] = useState<string | null>(null);

  const { data: subscription, isLoading: subLoading } = useGetSubscription({ query: { queryKey: getGetSubscriptionQueryKey() } });
  const { data: plans } = useListPlans({ query: { queryKey: getListPlansQueryKey() } });
  const { data: invoices } = useListInvoices();

  const createCheckout = useCreateCheckout();
  const cancelSub = useCancelSubscription();

  const handleUpgrade = (planId: string) => {
    setUpgrading(planId);
    createCheckout.mutate({ data: { planId, billingPeriod: "monthly" } }, {
      onSuccess: () => {
        toast({ title: "Plan updated!", description: "Your subscription has been updated." });
        qc.invalidateQueries({ queryKey: getGetSubscriptionQueryKey() });
        setUpgrading(null);
      },
      onError: () => { toast({ title: "Failed", variant: "destructive" }); setUpgrading(null); },
    });
  };

  const handleCancel = () => {
    cancelSub.mutate(undefined, {
      onSuccess: () => {
        toast({ title: "Subscription cancelled", description: "Your plan has been cancelled." });
        qc.invalidateQueries({ queryKey: getGetSubscriptionQueryKey() });
        setCancelDialog(false);
      },
      onError: () => toast({ title: "Failed to cancel", variant: "destructive" }),
    });
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 md:p-8 max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Subscription & Billing</h1>
        <p className="text-sm text-muted-foreground">Manage your plan and billing information</p>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Current Plan</CardTitle></CardHeader>
        <CardContent>
          {subLoading ? (
            <Skeleton className="h-20 w-full" />
          ) : subscription ? (
            <div className="flex items-start justify-between">
              <div className="space-y-2">
                <div className="flex items-center gap-3">
                  <h3 className="text-xl font-bold">{subscription.planName}</h3>
                  <span className={cn("text-xs font-medium px-2 py-0.5 rounded-full capitalize", STATUS_STYLES[subscription.status] ?? "")}>
                    {subscription.status.replace("_", " ")}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">
                  Billing: {subscription.billingPeriod} · Renews {new Date(subscription.currentPeriodEnd).toLocaleDateString()}
                </p>
                {subscription.cancelAtPeriodEnd && (
                  <div className="flex items-center gap-2 text-sm text-orange-500">
                    <AlertTriangle className="w-4 h-4" />
                    Cancels at end of billing period
                  </div>
                )}
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" data-testid="button-manage-billing">
                  <CreditCard className="w-4 h-4 mr-2" />Manage Billing
                </Button>
                {subscription.status !== "cancelled" && (
                  <Button variant="destructive" size="sm" data-testid="button-cancel-sub" onClick={() => setCancelDialog(true)}>
                    Cancel Plan
                  </Button>
                )}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div>
        <h2 className="text-lg font-semibold mb-4">Available Plans</h2>
        <div className="grid md:grid-cols-3 gap-4">
          {plans?.map(plan => {
            const isCurrent = subscription?.planId === plan.id;
            return (
              <Card key={plan.id} className={cn("relative", plan.highlighted && "border-primary shadow-md", isCurrent && "border-primary")}>
                {plan.highlighted && (
                  <div className="absolute -top-3 inset-x-0 flex justify-center">
                    <span className="bg-primary text-primary-foreground text-xs font-bold px-3 py-1 rounded-full">Most Popular</span>
                  </div>
                )}
                <CardHeader className="pb-4">
                  <CardTitle className="text-base">{plan.name}</CardTitle>
                  <CardDescription className="text-xs">{plan.description}</CardDescription>
                  <div className="mt-2">
                    <span className="text-2xl font-bold">R${plan.monthlyPrice}</span>
                    <span className="text-muted-foreground text-sm">/mo</span>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <ul className="space-y-2">
                    {plan.features.map(f => (
                      <li key={f} className="flex items-start gap-2 text-sm">
                        <Check className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                        <span className="text-muted-foreground">{f}</span>
                      </li>
                    ))}
                  </ul>
                  <Button className="w-full" variant={isCurrent ? "outline" : "default"}
                    disabled={isCurrent || upgrading === plan.id}
                    data-testid={`button-plan-${plan.id}`}
                    onClick={() => !isCurrent && handleUpgrade(plan.id)}>
                    {isCurrent ? "Current Plan" : upgrading === plan.id ? "Updating..." : "Switch to this plan"}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Invoice History</CardTitle></CardHeader>
        <CardContent>
          {!invoices?.length ? (
            <p className="text-sm text-muted-foreground py-4 text-center">No invoices yet</p>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="border-b">
                  <th className="text-left pb-2 text-xs font-medium text-muted-foreground">Date</th>
                  <th className="text-left pb-2 text-xs font-medium text-muted-foreground">Amount</th>
                  <th className="text-left pb-2 text-xs font-medium text-muted-foreground">Status</th>
                  <th className="text-left pb-2 text-xs font-medium text-muted-foreground">Download</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map(inv => (
                  <tr key={inv.id} className="border-b last:border-0">
                    <td className="py-3 text-sm">{inv.date}</td>
                    <td className="py-3 text-sm">R${inv.amount.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</td>
                    <td className="py-3"><span className="text-xs capitalize bg-green-500/15 text-green-600 px-2 py-0.5 rounded-full">{inv.status}</span></td>
                    <td className="py-3">{inv.pdfUrl && <Button size="sm" variant="ghost" className="text-xs h-7">PDF</Button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <Dialog open={cancelDialog} onOpenChange={setCancelDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Cancel Subscription</DialogTitle>
            <DialogDescription>Are you sure? Your access will continue until the end of the current billing period.</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2 justify-end mt-4">
            <Button variant="outline" onClick={() => setCancelDialog(false)}>Keep Plan</Button>
            <Button variant="destructive" onClick={handleCancel} disabled={cancelSub.isPending}>
              {cancelSub.isPending ? "Cancelling..." : "Yes, Cancel"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
