import { useState } from "react";
import { useLocation, Link } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useRegister, getGetMeQueryKey } from "@workspace/api-client-react";
import type { AuthResponse, CheckInviteResponse } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { UtensilsCrossed, Loader2, Check } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { useQueryClient } from "@tanstack/react-query";

const plans = [
  { id: "basic", name: "Basic", price: "R$49", users: "Até 3 usuários", features: ["500 pedidos/mês", "Analytics básico", "Suporte por email"], highlighted: false },
  { id: "pro", name: "Pro", price: "R$149", users: "Até 15 usuários", features: ["Pedidos ilimitados", "Analytics avançado", "Suporte prioritário"], highlighted: true },
  { id: "enterprise", name: "Enterprise", price: "R$399", users: "Usuários ilimitados", features: ["Pedidos ilimitados", "Multi-filial", "Suporte 24/7"], highlighted: false },
];

const registerSchema = z.object({
  companyName: z.string().optional(),
  ownerName: z.string().min(2, "Nome obrigatório"),
  email: z.string().email("E-mail inválido"),
  password: z.string().min(6, "Mínimo 6 caracteres"),
  planId: z.string().optional(),
});

type FormValues = z.infer<typeof registerSchema>;

export default function Register() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const registerMutation = useRegister();

  const [step, setStep] = useState(1);
  const [checking, setChecking] = useState(false);
  const [invite, setInvite] = useState<CheckInviteResponse | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { companyName: "", ownerName: "", email: "", password: "", planId: "pro" },
  });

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
          queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
          toast({ title: "Conta criada!", description: `Bem-vindo(a), ${data.user.name}!` });
          setLocation("/dashboard");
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
    submitRegister(values, invite);
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="p-6 flex items-center justify-between border-b bg-card">
        <div className="flex items-center gap-2 text-xl font-bold text-primary">
          <UtensilsCrossed className="w-5 h-5" />
          RestaurantOS
        </div>
        <Link href="/login" className="text-sm font-medium text-muted-foreground hover:text-primary transition-colors">Já tenho conta</Link>
      </header>

      <main className="flex-1 py-12 px-4">
        <div className="max-w-4xl mx-auto">
          <div className="mb-10 flex items-center justify-center gap-4 max-w-xs mx-auto">
            {[1, 2].map(s => (
              <div key={s} className="flex items-center gap-2">
                <div className={cn("w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-colors",
                  step >= s ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground border border-border")}>
                  {s < step ? <Check className="w-4 h-4" /> : s}
                </div>
                {s < 2 && <div className="w-16 h-0.5 bg-border"><div className={cn("h-full bg-primary transition-all", step > s ? "w-full" : "w-0")} /></div>}
              </div>
            ))}
          </div>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)}>
              {step === 1 && (
                <div className="bg-card border shadow-sm rounded-2xl p-8 max-w-md mx-auto space-y-6">
                  <div className="text-center space-y-1">
                    <h2 className="text-2xl font-bold">Criar sua conta</h2>
                    <p className="text-muted-foreground text-sm">Preencha seus dados para começar</p>
                  </div>
                  <div className="space-y-4">
                    <FormField control={form.control} name="ownerName" render={({ field }) => (
                      <FormItem><FormLabel>Seu Nome</FormLabel><FormControl><Input data-testid="input-name" placeholder="João Silva" {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="email" render={({ field }) => (
                      <FormItem><FormLabel>E-mail</FormLabel><FormControl><Input data-testid="input-email" placeholder="joao@restaurante.com" {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="password" render={({ field }) => (
                      <FormItem><FormLabel>Senha</FormLabel><FormControl><Input data-testid="input-password" type="password" placeholder="••••••••" {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                  </div>
                  <Button
                    data-testid="button-continue"
                    type="button"
                    className="w-full"
                    size="lg"
                    onClick={goNext}
                    disabled={checking || registerMutation.isPending}
                  >
                    {(checking || registerMutation.isPending) && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                    {checking ? "Verificando convite..." : registerMutation.isPending ? "Criando conta..." : "Continuar"}
                  </Button>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-8">
                  <div className="text-center space-y-1">
                    <h2 className="text-2xl font-bold">Seu restaurante & plano</h2>
                    <p className="text-muted-foreground text-sm">Escolha o plano ideal. Você pode mudar quando quiser.</p>
                  </div>

                  <div className="bg-card border shadow-sm rounded-2xl p-6 max-w-md mx-auto">
                    <FormField control={form.control} name="companyName" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Nome do Restaurante</FormLabel>
                        <FormControl><Input data-testid="input-company" placeholder="Bistrô do João" {...field} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                  </div>

                  <div className="grid md:grid-cols-3 gap-6">
                    {plans.map(plan => (
                      <div key={plan.id} data-testid={`plan-${plan.id}`}
                        className={cn("relative bg-card rounded-xl p-6 border-2 cursor-pointer transition-all",
                          form.watch("planId") === plan.id ? "border-primary shadow-lg" : "border-border hover:border-primary/40")}
                        onClick={() => form.setValue("planId", plan.id)}>
                        {plan.highlighted && (
                          <div className="absolute -top-3 inset-x-0 flex justify-center">
                            <span className="bg-primary text-primary-foreground text-xs font-bold px-3 py-1 rounded-full">Mais Popular</span>
                          </div>
                        )}
                        <div className="space-y-4">
                          <div>
                            <h3 className="font-semibold text-lg">{plan.name}</h3>
                            <div className="mt-1 flex items-baseline gap-1">
                              <span className="text-3xl font-bold">{plan.price}</span>
                              <span className="text-muted-foreground text-sm">/mês</span>
                            </div>
                          </div>
                          <p className="text-sm font-medium">{plan.users}</p>
                          <ul className="space-y-2 text-sm text-muted-foreground">
                            {plan.features.map((f, i) => (
                              <li key={i} className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-primary shrink-0" />{f}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-4 max-w-md mx-auto">
                    <Button type="button" variant="outline" className="flex-1" onClick={() => setStep(1)}>Voltar</Button>
                    <Button data-testid="button-create" type="submit" className="flex-1" disabled={registerMutation.isPending}>
                      {registerMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                      Criar Conta
                    </Button>
                  </div>
                </div>
              )}
            </form>
          </Form>
        </div>
      </main>
    </div>
  );
}
