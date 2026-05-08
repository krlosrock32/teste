import { useState } from "react";
import { useLocation, Link } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useRegister, getGetMeQueryKey } from "@workspace/api-client-react";
import type { AuthResponse } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { UtensilsCrossed, Loader2, Check } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { useQueryClient } from "@tanstack/react-query";

const plans = [
  { id: "basic", name: "Basic", price: "R$49", users: "Up to 3 users", features: ["500 orders/mo", "Basic analytics", "Email support"], highlighted: false },
  { id: "pro", name: "Pro", price: "R$149", users: "Up to 15 users", features: ["Unlimited orders", "Advanced analytics", "Priority support"], highlighted: true },
  { id: "enterprise", name: "Enterprise", price: "R$399", users: "Unlimited users", features: ["Unlimited orders", "Multiple branches", "24/7 support"], highlighted: false },
];

const registerSchema = z.object({
  companyName: z.string().min(2, "Company name must be at least 2 characters"),
  ownerName: z.string().min(2, "Owner name is required"),
  email: z.string().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  planId: z.string().min(1, "Please select a plan"),
});

export default function Register() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const registerMutation = useRegister();
  const [step, setStep] = useState(1);

  const form = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    defaultValues: { companyName: "", ownerName: "", email: "", password: "", planId: "pro" },
  });

  const goNext = async () => {
    const valid = await form.trigger(["companyName", "ownerName", "email", "password"]);
    if (valid) setStep(2);
  };

  const onSubmit = (values: z.infer<typeof registerSchema>) => {
    if (step === 1) { goNext(); return; }
    registerMutation.mutate(
      { data: values },
      {
        onSuccess: (data: AuthResponse) => {
          localStorage.setItem("auth_token", data.token);
          queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
          toast({ title: "Account created!", description: `Welcome to RestaurantOS, ${data.user.name}` });
          setLocation("/dashboard");
        },
        onError: (err: Error) => {
          toast({ title: "Registration failed", description: err.message || "Try again.", variant: "destructive" });
        },
      }
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="p-6 flex items-center justify-between border-b bg-card">
        <div className="flex items-center gap-2 text-xl font-bold text-primary">
          <UtensilsCrossed className="w-5 h-5" />
          RestaurantOS
        </div>
        <Link href="/login" className="text-sm font-medium text-muted-foreground hover:text-primary transition-colors">Sign in instead</Link>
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
                    <h2 className="text-2xl font-bold">Create your account</h2>
                    <p className="text-muted-foreground text-sm">Tell us about you and your restaurant</p>
                  </div>
                  <div className="space-y-4">
                    <FormField control={form.control} name="companyName" render={({ field }) => (
                      <FormItem><FormLabel>Restaurant Name</FormLabel><FormControl><Input data-testid="input-company" placeholder="Acme Bistro" {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="ownerName" render={({ field }) => (
                      <FormItem><FormLabel>Your Name</FormLabel><FormControl><Input data-testid="input-name" placeholder="Jane Doe" {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="email" render={({ field }) => (
                      <FormItem><FormLabel>Work Email</FormLabel><FormControl><Input data-testid="input-email" placeholder="jane@acmebistro.com" {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="password" render={({ field }) => (
                      <FormItem><FormLabel>Password</FormLabel><FormControl><Input data-testid="input-password" type="password" placeholder="••••••••" {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                  </div>
                  <Button data-testid="button-continue" type="button" className="w-full" size="lg" onClick={goNext}>Continue</Button>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-8">
                  <div className="text-center space-y-1">
                    <h2 className="text-2xl font-bold">Choose your plan</h2>
                    <p className="text-muted-foreground text-sm">Select the plan that fits your needs. You can change anytime.</p>
                  </div>
                  <div className="grid md:grid-cols-3 gap-6">
                    {plans.map(plan => (
                      <div key={plan.id} data-testid={`plan-${plan.id}`}
                        className={cn("relative bg-card rounded-xl p-6 border-2 cursor-pointer transition-all",
                          form.watch("planId") === plan.id ? "border-primary shadow-lg" : "border-border hover:border-primary/40")}
                        onClick={() => form.setValue("planId", plan.id)}>
                        {plan.highlighted && (
                          <div className="absolute -top-3 inset-x-0 flex justify-center">
                            <span className="bg-primary text-primary-foreground text-xs font-bold px-3 py-1 rounded-full">Most Popular</span>
                          </div>
                        )}
                        <div className="space-y-4">
                          <div>
                            <h3 className="font-semibold text-lg">{plan.name}</h3>
                            <div className="mt-1 flex items-baseline gap-1">
                              <span className="text-3xl font-bold">{plan.price}</span>
                              <span className="text-muted-foreground text-sm">/mo</span>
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
                    <Button type="button" variant="outline" className="flex-1" onClick={() => setStep(1)}>Back</Button>
                    <Button data-testid="button-create" type="submit" className="flex-1" disabled={registerMutation.isPending}>
                      {registerMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                      Create Account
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
