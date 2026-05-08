import { useState } from "react";
import { useGetSubscription, useListPlans, useListInvoices, useCreateCheckout, useCancelSubscription, getGetSubscriptionQueryKey, getListPlansQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Check, CreditCard, AlertTriangle, Loader2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { useAuth } from "@/components/auth/AuthContext";

const STATUS_STYLES: Record<string, string> = {
  active: "bg-green-500/15 text-green-600",
  trialing: "bg-blue-500/15 text-blue-600",
  past_due: "bg-orange-500/15 text-orange-600",
  cancelled: "bg-red-500/15 text-red-500",
  incomplete: "bg-yellow-500/15 text-yellow-600",
};

function formatCPF(value: string) {
  return value
    .replace(/\D/g, "")
    .slice(0, 11)
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}

function formatPhone(value: string) {
  return value
    .replace(/\D/g, "")
    .slice(0, 11)
    .replace(/(\d{2})(\d)/, "($1) $2")
    .replace(/(\d{5})(\d{4})$/, "$1-$2");
}

export default function Subscription() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { user } = useAuth();

  const [cancelDialog, setCancelDialog] = useState(false);
  const [payDialog, setPayDialog] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<string | null>(null);
  const [selectedPeriod, setSelectedPeriod] = useState<"monthly" | "annual">("monthly");
  const [cpf, setCpf] = useState("");
  const [phone, setPhone] = useState("");

  const { data: subscription, isLoading: subLoading } = useGetSubscription({ query: { queryKey: getGetSubscriptionQueryKey() } });
  const { data: plans } = useListPlans({ query: { queryKey: getListPlansQueryKey() } });
  const { data: invoices } = useListInvoices();

  const createCheckout = useCreateCheckout();
  const cancelSub = useCancelSubscription();

  const openPayDialog = (planId: string) => {
    setSelectedPlan(planId);
    setPayDialog(true);
  };

  const handlePay = () => {
    if (!selectedPlan) return;
    const rawCpf = cpf.replace(/\D/g, "");
    const rawPhone = phone.replace(/\D/g, "");
    if (rawCpf.length !== 11) {
      toast({ title: "CPF inválido", description: "Informe um CPF com 11 dígitos.", variant: "destructive" });
      return;
    }
    if (rawPhone.length < 10) {
      toast({ title: "Telefone inválido", description: "Informe DDD + número.", variant: "destructive" });
      return;
    }

    createCheckout.mutate(
      { data: { planId: selectedPlan, billingPeriod: selectedPeriod, cpf, phone, ownerName: user?.name ?? "Cliente" } },
      {
        onSuccess: (data) => {
          setPayDialog(false);
          qc.invalidateQueries({ queryKey: getGetSubscriptionQueryKey() });
          window.open(data.url, "_blank");
          toast({ title: "Redirecionando para pagamento", description: "Complete o pagamento via PIX no AbacatePay." });
        },
        onError: () => {
          toast({ title: "Erro ao gerar cobrança", variant: "destructive" });
        },
      }
    );
  };

  const handleCancel = () => {
    cancelSub.mutate(undefined, {
      onSuccess: () => {
        toast({ title: "Assinatura cancelada", description: "Seu plano foi cancelado." });
        qc.invalidateQueries({ queryKey: getGetSubscriptionQueryKey() });
        setCancelDialog(false);
      },
      onError: () => toast({ title: "Falha ao cancelar", variant: "destructive" }),
    });
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 md:p-8 max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Assinatura & Cobrança</h1>
        <p className="text-sm text-muted-foreground">Gerencie seu plano e informações de pagamento</p>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Plano Atual</CardTitle></CardHeader>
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
                  Cobrança: {subscription.billingPeriod === "monthly" ? "mensal" : "anual"} · Renova em {new Date(subscription.currentPeriodEnd).toLocaleDateString("pt-BR")}
                </p>
                {subscription.cancelAtPeriodEnd && (
                  <div className="flex items-center gap-2 text-sm text-orange-500">
                    <AlertTriangle className="w-4 h-4" />
                    Cancela ao final do período
                  </div>
                )}
              </div>
              <div className="flex gap-2">
                {subscription.status !== "cancelled" && (
                  <Button variant="destructive" size="sm" onClick={() => setCancelDialog(true)}>
                    Cancelar Plano
                  </Button>
                )}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div>
        <h2 className="text-lg font-semibold mb-4">Planos Disponíveis</h2>
        <div className="grid md:grid-cols-3 gap-4">
          {plans?.map(plan => {
            const isCurrent = subscription?.planId === plan.id;
            return (
              <Card key={plan.id} className={cn("relative", plan.highlighted && "border-primary shadow-md", isCurrent && "border-primary")}>
                {plan.highlighted && (
                  <div className="absolute -top-3 inset-x-0 flex justify-center">
                    <span className="bg-primary text-primary-foreground text-xs font-bold px-3 py-1 rounded-full">Mais Popular</span>
                  </div>
                )}
                <CardHeader className="pb-4">
                  <CardTitle className="text-base">{plan.name}</CardTitle>
                  <CardDescription className="text-xs">{plan.description}</CardDescription>
                  <div className="mt-2">
                    <span className="text-2xl font-bold">R${plan.monthlyPrice}</span>
                    <span className="text-muted-foreground text-sm">/mês</span>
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
                  <Button
                    className="w-full"
                    variant={isCurrent ? "outline" : "default"}
                    disabled={isCurrent}
                    data-testid={`button-plan-${plan.id}`}
                    onClick={() => !isCurrent && openPayDialog(plan.id)}
                  >
                    {isCurrent ? "Plano Atual" : "Assinar via PIX"}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Histórico de Faturas</CardTitle></CardHeader>
        <CardContent>
          {!invoices?.length ? (
            <p className="text-sm text-muted-foreground py-4 text-center">Nenhuma fatura ainda</p>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="border-b">
                  <th className="text-left pb-2 text-xs font-medium text-muted-foreground">Data</th>
                  <th className="text-left pb-2 text-xs font-medium text-muted-foreground">Valor</th>
                  <th className="text-left pb-2 text-xs font-medium text-muted-foreground">Status</th>
                  <th className="text-left pb-2 text-xs font-medium text-muted-foreground">PDF</th>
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

      <Dialog open={payDialog} onOpenChange={setPayDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Pagar via PIX — AbacatePay</DialogTitle>
            <DialogDescription>
              Informe seus dados para gerar o link de pagamento. O PIX será processado pelo AbacatePay.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div className="flex gap-2">
              <Button
                size="sm"
                variant={selectedPeriod === "monthly" ? "default" : "outline"}
                className="flex-1"
                onClick={() => setSelectedPeriod("monthly")}
              >
                Mensal
              </Button>
              <Button
                size="sm"
                variant={selectedPeriod === "annual" ? "default" : "outline"}
                className="flex-1"
                onClick={() => setSelectedPeriod("annual")}
              >
                Anual (2 meses grátis)
              </Button>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">CPF</label>
              <Input
                placeholder="000.000.000-00"
                value={cpf}
                onChange={e => setCpf(formatCPF(e.target.value))}
                maxLength={14}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Telefone (WhatsApp)</label>
              <Input
                placeholder="(11) 99999-9999"
                value={phone}
                onChange={e => setPhone(formatPhone(e.target.value))}
                maxLength={15}
              />
            </div>
          </div>
          <div className="flex gap-2 justify-end mt-4">
            <Button variant="outline" onClick={() => setPayDialog(false)}>Cancelar</Button>
            <Button onClick={handlePay} disabled={createCheckout.isPending}>
              {createCheckout.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CreditCard className="w-4 h-4 mr-2" />}
              {createCheckout.isPending ? "Gerando..." : "Gerar PIX"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={cancelDialog} onOpenChange={setCancelDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Cancelar Assinatura</DialogTitle>
            <DialogDescription>Tem certeza? Seu acesso continua até o fim do período atual.</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2 justify-end mt-4">
            <Button variant="outline" onClick={() => setCancelDialog(false)}>Manter Plano</Button>
            <Button variant="destructive" onClick={handleCancel} disabled={cancelSub.isPending}>
              {cancelSub.isPending ? "Cancelando..." : "Sim, Cancelar"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
