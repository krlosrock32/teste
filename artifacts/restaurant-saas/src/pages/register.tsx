import { useState } from "react";
import { useLocation, Link } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useRegister, useCreateCheckout, getGetMeQueryKey } from "@workspace/api-client-react";
import type { AuthResponse, CheckInviteResponse } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { UtensilsCrossed, Loader2, Check, CreditCard, ArrowRight } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { useQueryClient } from "@tanstack/react-query";

const plans = [
  {
    id: "basic", name: "Basic", price: "R$49", period: "/mês",
    users: "Até 3 usuários",
    features: ["500 pedidos/mês", "Analytics básico", "Suporte por email"],
    highlighted: false,
  },
  {
    id: "pro", name: "Pro", price: "R$149", period: "/mês",
    users: "Até 15 usuários",
    features: ["Pedidos ilimitados", "Analytics avançado", "Suporte prioritário"],
    highlighted: true,
  },
  {
    id: "enterprise", name: "Enterprise", price: "R$399", period: "/mês",
    users: "Usuários ilimitados",
    features: ["Pedidos ilimitados", "Multi-filial", "Suporte 24/7"],
    highlighted: false,
  },
];

function formatCPF(v: string) {
  return v.replace(/\D/g, "").slice(0, 11)
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}
function formatPhone(v: string) {
  return v.replace(/\D/g, "").slice(0, 11)
    .replace(/(\d{2})(\d)/, "($1) $2")
    .replace(/(\d{5})(\d{4})$/, "$1-$2");
}

const schema = z.object({
  companyName: z.string().optional(),
  ownerName: z.string().min(2, "Nome obrigatório"),
  email: z.string().email("E-mail inválido"),
  password: z.string().min(6, "Mínimo 6 caracteres"),
  planId: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

export default function Register() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const registerMutation = useRegister();
  const createCheckout = useCreateCheckout();

  const [step, setStep] = useState(1);
  const [checking, setChecking] = useState(false);
  const [invite, setInvite] = useState<CheckInviteResponse | null>(null);
  const [registeredName, setRegisteredName] = useState("");
  const [selectedPlanId, setSelectedPlanId] = useState("pro");

  // Payment step state
  const [cpf, setCpf] = useState("");
  const [phone, setPhone] = useState("");
  const [billingPeriod, setBillingPeriod] = useState<"monthly" | "annual">("monthly");

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { companyName: "", ownerName: "", email: "", password: "", planId: "pro" },
  });

  const goToDashboard = () => {
    queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
    setLocation("/dashboard");
  };

  const submitRegister = (values: FormValues, resolvedInvite: CheckInviteResponse | null) => {
    registerMutation.mutate(
      {
        data: {
          ownerName: values.ownerName,
          email: values.email,
          password: values.password,
          companyName: resolvedInvite?.hasInvite ? undefined : (values.companyName || undefined),
          planId: resolvedInvite?.hasInvite ? undefined : (values.planId || undefined),
        },
      },
      {
        onSuccess: (data: AuthResponse) => {
          localStorage.setItem("auth_token", data.token);
          setRegisteredName(data.user.name);
          if (resolvedInvite?.hasInvite) {
            toast({ title: "Conta criada!", description: `Bem-vindo(a), ${data.user.name}!` });
            goToDashboard();
          } else {
            setSelectedPlanId(values.planId ?? "pro");
            setStep(3);
          }
        },
        onError: (err: Error) => {
          toast({ title: "Falha no cadastro", description: err.message || "Tente novamente.", variant: "destructive" });
        },
      }
    );
  };

  const goNext = async () => {
    const valid = await form.trigger(["ownerName", "email", "password"]);
    if (!valid) return;
    setChecking(true);
    try {
      const email = form.getValues("email");
      const result = await fetch(`/api/auth/check-invite?email=${encodeURIComponent(email)}`).then(r => r.json()) as CheckInviteResponse;
      setInvite(result);
      if (result.hasInvite) {
        submitRegister(form.getValues(), result);
      } else {
        setStep(2);
      }
    } catch {
      setStep(2);
    } finally {
      setChecking(false);
    }
  };

  const onSubmit = (values: FormValues) => {
    if (step === 1) { goNext(); return; }
    if (step === 2) { submitRegister(values, invite); return; }
  };

  const handlePayment = () => {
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
      { data: { planId: selectedPlanId, billingPeriod, cpf, phone, ownerName: registeredName } },
      {
        onSuccess: (data) => {
          window.open(data.url, "_blank");
          toast({ title: "PIX gerado!", description: "Finalize o pagamento na aba aberta." });
          goToDashboard();
        },
        onError: () => {
          toast({ title: "Erro ao gerar cobrança", variant: "destructive" });
        },
      }
    );
  };

  const STEP_LABELS = ["Conta", "Plano", "Pagamento"];

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="px-4 py-4 sm:px-6 flex items-center justify-between border-b bg-card">
        <div className="flex items-center gap-2 text-lg font-bold text-primary">
          <UtensilsCrossed className="w-5 h-5" />
          RestaurantOS
        </div>
        <Link href="/login" className="text-sm font-medium text-muted-foreground hover:text-primary transition-colors">
          Já tenho conta
        </Link>
      </header>

      <main className="flex-1 py-8 px-4 overflow-y-auto">
        <div className="max-w-4xl mx-auto">
          {/* Step indicators */}
          <div className="mb-8 flex items-center justify-center gap-2">
            {STEP_LABELS.map((label, idx) => {
              const s = idx + 1;
              const done = step > s;
              const active = step === s;
              return (
                <div key={s} className="flex items-center gap-2">
                  <div className="flex flex-col items-center gap-1">
                    <div className={cn(
                      "w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-all",
                      done ? "bg-primary text-primary-foreground" :
                      active ? "bg-primary text-primary-foreground ring-4 ring-primary/20" :
                      "bg-muted text-muted-foreground border border-border"
                    )}>
                      {done ? <Check className="w-4 h-4" /> : s}
                    </div>
                    <span className={cn("text-xs font-medium hidden sm:block", active ? "text-primary" : "text-muted-foreground")}>
                      {label}
                    </span>
                  </div>
                  {s < 3 && (
                    <div className="w-12 sm:w-20 h-0.5 bg-border mb-4 sm:mb-5">
                      <div className={cn("h-full bg-primary transition-all", step > s ? "w-full" : "w-0")} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)}>
              {/* ── Step 1: Personal info ── */}
              {step === 1 && (
                <div className="bg-card border shadow-sm rounded-2xl p-6 sm:p-8 max-w-md mx-auto space-y-5">
                  <div className="text-center space-y-1">
                    <h2 className="text-2xl font-bold">Criar sua conta</h2>
                    <p className="text-muted-foreground text-sm">Preencha seus dados para começar</p>
                  </div>
                  <div className="space-y-4">
                    <FormField control={form.control} name="ownerName" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Seu Nome</FormLabel>
                        <FormControl><Input placeholder="João Silva" {...field} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="email" render={({ field }) => (
                      <FormItem>
                        <FormLabel>E-mail</FormLabel>
                        <FormControl><Input placeholder="joao@restaurante.com" {...field} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="password" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Senha</FormLabel>
                        <FormControl><Input type="password" placeholder="••••••••" {...field} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                  </div>
                  <Button
                    type="button"
                    className="w-full"
                    size="lg"
                    onClick={goNext}
                    disabled={checking || registerMutation.isPending}
                  >
                    {(checking || registerMutation.isPending) && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                    {checking ? "Verificando..." : registerMutation.isPending ? "Aguarde..." : "Continuar"}
                    {!checking && !registerMutation.isPending && <ArrowRight className="w-4 h-4 ml-2" />}
                  </Button>
                </div>
              )}

              {/* ── Step 2: Restaurant + Plan ── */}
              {step === 2 && (
                <div className="space-y-6">
                  <div className="text-center space-y-1">
                    <h2 className="text-2xl font-bold">Seu restaurante & plano</h2>
                    <p className="text-muted-foreground text-sm">Escolha o plano ideal. Você pode mudar quando quiser.</p>
                  </div>

                  <div className="bg-card border shadow-sm rounded-2xl p-5 max-w-md mx-auto">
                    <FormField control={form.control} name="companyName" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Nome do Restaurante</FormLabel>
                        <FormControl><Input placeholder="Bistrô do João" {...field} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                  </div>

                  <div className="grid sm:grid-cols-3 gap-4">
                    {plans.map(plan => (
                      <div
                        key={plan.id}
                        className={cn(
                          "relative bg-card rounded-xl p-5 border-2 cursor-pointer transition-all",
                          form.watch("planId") === plan.id
                            ? "border-primary shadow-lg"
                            : "border-border hover:border-primary/40"
                        )}
                        onClick={() => form.setValue("planId", plan.id)}
                      >
                        {plan.highlighted && (
                          <div className="absolute -top-3 inset-x-0 flex justify-center">
                            <span className="bg-primary text-primary-foreground text-xs font-bold px-3 py-1 rounded-full">Mais Popular</span>
                          </div>
                        )}
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="font-semibold">{plan.name}</h3>
                              <p className="text-xs text-muted-foreground mt-0.5">{plan.users}</p>
                            </div>
                            <div className={cn(
                              "w-4 h-4 rounded-full border-2 shrink-0 mt-0.5 transition-all",
                              form.watch("planId") === plan.id ? "border-primary bg-primary" : "border-border"
                            )} />
                          </div>
                          <div className="flex items-baseline gap-1">
                            <span className="text-2xl font-bold">{plan.price}</span>
                            <span className="text-muted-foreground text-xs">{plan.period}</span>
                          </div>
                          <ul className="space-y-1.5">
                            {plan.features.map((f) => (
                              <li key={f} className="flex items-center gap-2 text-xs text-muted-foreground">
                                <Check className="w-3 h-3 text-primary shrink-0" />
                                {f}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex gap-3 max-w-md mx-auto">
                    <Button type="button" variant="outline" className="flex-1" onClick={() => setStep(1)}>
                      Voltar
                    </Button>
                    <Button type="submit" className="flex-1" disabled={registerMutation.isPending}>
                      {registerMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                      {registerMutation.isPending ? "Criando..." : "Criar Conta"}
                    </Button>
                  </div>
                </div>
              )}
            </form>
          </Form>

          {/* ── Step 3: Payment ── */}
          {step === 3 && (
            <div className="max-w-md mx-auto space-y-6">
              <div className="text-center space-y-1">
                <h2 className="text-2xl font-bold">Finalizar pagamento</h2>
                <p className="text-muted-foreground text-sm">
                  Conta criada! Pague via PIX para ativar seu plano {plans.find(p => p.id === selectedPlanId)?.name}.
                </p>
              </div>

              <div className="bg-card border shadow-sm rounded-2xl p-6 space-y-5">
                {/* Period toggle */}
                <div>
                  <p className="text-sm font-medium mb-2">Período de cobrança</p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className={cn(
                        "flex-1 py-2 px-3 rounded-lg text-sm font-medium border-2 transition-all",
                        billingPeriod === "monthly" ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:border-primary/40"
                      )}
                      onClick={() => setBillingPeriod("monthly")}
                    >
                      Mensal
                    </button>
                    <button
                      type="button"
                      className={cn(
                        "flex-1 py-2 px-3 rounded-lg text-sm font-medium border-2 transition-all",
                        billingPeriod === "annual" ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:border-primary/40"
                      )}
                      onClick={() => setBillingPeriod("annual")}
                    >
                      Anual <span className="text-xs text-primary">(2 meses grátis)</span>
                    </button>
                  </div>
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

                <Button
                  className="w-full"
                  size="lg"
                  onClick={handlePayment}
                  disabled={createCheckout.isPending}
                >
                  {createCheckout.isPending
                    ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Gerando PIX...</>
                    : <><CreditCard className="w-4 h-4 mr-2" />Pagar via PIX</>
                  }
                </Button>
              </div>

              <button
                type="button"
                onClick={goToDashboard}
                className="w-full text-sm text-muted-foreground hover:text-foreground transition-colors text-center"
              >
                Pular por agora — ativar depois em Assinatura
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
