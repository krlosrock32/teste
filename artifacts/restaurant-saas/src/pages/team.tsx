import { useState } from "react";
import { useListEmployees, useListInvites, useSendInvite, useRemoveEmployee, useUpdateEmployee, useResendInvite, useCancelInvite, getListEmployeesQueryKey, getListInvitesQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Users, Plus, Trash2, RefreshCw, X } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/components/auth/AuthContext";
import { cn } from "@/lib/utils";

const ROLE_COLORS: Record<string, string> = {
  owner: "bg-primary/15 text-primary",
  admin: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
  manager: "bg-purple-500/15 text-purple-600 dark:text-purple-400",
  employee: "bg-muted text-muted-foreground",
};

const inviteSchema = z.object({
  email: z.string().email("Valid email required"),
  role: z.enum(["admin", "manager", "employee"]),
});

export default function Team() {
  const { toast } = useToast();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [dialog, setDialog] = useState(false);

  const { data: employees, isLoading: empLoading } = useListEmployees({ query: { queryKey: getListEmployeesQueryKey() } });
  const { data: invites, isLoading: invLoading } = useListInvites({ query: { queryKey: getListInvitesQueryKey() } });

  const sendInvite = useSendInvite();
  const removeEmployee = useRemoveEmployee();
  const updateEmployee = useUpdateEmployee();
  const resendInvite = useResendInvite();
  const cancelInvite = useCancelInvite();

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: getListEmployeesQueryKey() });
    qc.invalidateQueries({ queryKey: getListInvitesQueryKey() });
  };

  const form = useForm<z.infer<typeof inviteSchema>>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { email: "", role: "employee" },
  });

  const onSubmit = (vals: z.infer<typeof inviteSchema>) => {
    sendInvite.mutate({ data: vals }, {
      onSuccess: () => { toast({ title: "Invite sent!" }); invalidateAll(); setDialog(false); form.reset(); },
      onError: () => toast({ title: "Failed to send invite", variant: "destructive" }),
    });
  };

  const isOwner = user?.role === "owner";

  return (
    <div className="flex-1 overflow-y-auto p-6 md:p-8 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Team</h1>
          <p className="text-sm text-muted-foreground">{employees?.length ?? 0} member{employees?.length !== 1 ? "s" : ""}</p>
        </div>
        <Button data-testid="button-invite" onClick={() => setDialog(true)}>
          <Plus className="w-4 h-4 mr-2" />Invite Member
        </Button>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Team Members</CardTitle></CardHeader>
        <CardContent className="p-0">
          {empLoading ? (
            <div className="space-y-px px-4">{[1, 2, 3].map(i => <Skeleton key={i} className="h-14 w-full my-1" />)}</div>
          ) : !employees?.length ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Users className="w-8 h-8 text-muted-foreground/30 mb-2" />
              <p className="text-sm text-muted-foreground">No team members yet</p>
            </div>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="border-b bg-muted/30">
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Member</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Role</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Joined</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody>
                {employees.map(emp => (
                  <tr key={emp.id} data-testid={`row-employee-${emp.id}`} className="border-b last:border-0 hover:bg-muted/20 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary text-sm font-semibold">
                          {emp.name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="text-sm font-medium">{emp.name}{emp.id === user?.id && <span className="text-xs text-muted-foreground ml-1">(you)</span>}</p>
                          <p className="text-xs text-muted-foreground">{emp.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {isOwner && emp.role !== "owner" && emp.id !== user?.id ? (
                        <Select value={emp.role} onValueChange={v => updateEmployee.mutate({ id: emp.id, data: { role: v as "admin" | "manager" | "employee" } }, { onSuccess: invalidateAll })}>
                          <SelectTrigger className="w-32 h-7 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="admin">Admin</SelectItem>
                            <SelectItem value="manager">Manager</SelectItem>
                            <SelectItem value="employee">Employee</SelectItem>
                          </SelectContent>
                        </Select>
                      ) : (
                        <span className={cn("text-xs font-medium px-2 py-0.5 rounded-full capitalize", ROLE_COLORS[emp.role] ?? "")}>
                          {emp.role}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">{new Date(emp.joinedAt).toLocaleDateString()}</td>
                    <td className="px-4 py-3">
                      {isOwner && emp.role !== "owner" && emp.id !== user?.id && (
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive"
                          onClick={() => removeEmployee.mutate({ id: emp.id }, { onSuccess: () => { toast({ title: "Member removed" }); invalidateAll(); } })}>
                          <Trash2 className="w-3.5 h-3.5" />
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

      {((invites?.length ?? 0) > 0 || invLoading) && (
        <Card>
          <CardHeader><CardTitle className="text-base">Pending Invitations</CardTitle></CardHeader>
          <CardContent className="p-0">
            {invLoading ? (
              <div className="px-4 space-y-2">{[1, 2].map(i => <Skeleton key={i} className="h-12" />)}</div>
            ) : (
              <table className="w-full">
                <thead>
                  <tr className="border-b bg-muted/30">
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Email</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Role</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Status</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Expires</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {invites?.map(inv => (
                    <tr key={inv.id} data-testid={`row-invite-${inv.id}`} className="border-b last:border-0">
                      <td className="px-4 py-3 text-sm">{inv.email}</td>
                      <td className="px-4 py-3 text-sm capitalize text-muted-foreground">{inv.role}</td>
                      <td className="px-4 py-3">
                        <span className={cn("text-xs px-2 py-0.5 rounded-full capitalize",
                          inv.status === "pending" ? "bg-yellow-500/15 text-yellow-600" : "bg-blue-500/15 text-blue-600")}>
                          {inv.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(inv.expiresAt).toLocaleDateString()}</td>
                      <td className="px-4 py-3">
                        <div className="flex gap-1">
                          <Button size="icon" variant="ghost" className="h-7 w-7" title="Resend"
                            onClick={() => resendInvite.mutate({ id: inv.id }, { onSuccess: () => { toast({ title: "Invite resent" }); invalidateAll(); } })}>
                            <RefreshCw className="w-3.5 h-3.5" />
                          </Button>
                          <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" title="Cancel"
                            onClick={() => cancelInvite.mutate({ id: inv.id }, { onSuccess: () => { toast({ title: "Invite cancelled" }); invalidateAll(); } })}>
                            <X className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      )}

      <Dialog open={dialog} onOpenChange={setDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Invite Team Member</DialogTitle></DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 mt-2">
              <FormField control={form.control} name="email" render={({ field }) => (
                <FormItem><FormLabel>Email</FormLabel><FormControl><Input placeholder="colleague@example.com" {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <FormField control={form.control} name="role" render={({ field }) => (
                <FormItem><FormLabel>Role</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                    <SelectContent>
                      <SelectItem value="admin">Admin</SelectItem>
                      <SelectItem value="manager">Manager</SelectItem>
                      <SelectItem value="employee">Employee</SelectItem>
                    </SelectContent>
                  </Select><FormMessage />
                </FormItem>
              )} />
              <div className="flex gap-2 justify-end">
                <Button type="button" variant="outline" onClick={() => setDialog(false)}>Cancel</Button>
                <Button type="submit" disabled={sendInvite.isPending}>Send Invite</Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
