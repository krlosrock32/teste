import { useState } from "react";
import {
  useListCategories, useListProducts,
  useCreateCategory, useUpdateCategory, useDeleteCategory,
  useCreateProduct, useUpdateProduct, useDeleteProduct, useToggleProductAvailability,
  getListCategoriesQueryKey, getListProductsQueryKey,
} from "@workspace/api-client-react";
import type { Category, Product } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Plus, Pencil, Trash2, UtensilsCrossed } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const catSchema = z.object({ name: z.string().min(1), description: z.string().optional() });
const prodSchema = z.object({
  name: z.string().min(1),
  price: z.coerce.number().positive("Price must be positive"),
  categoryId: z.string().min(1),
  description: z.string().optional(),
  available: z.boolean().default(true),
});

export default function Menu() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [selectedCat, setSelectedCat] = useState<string | null>(null);
  const [catDialog, setCatDialog] = useState<{ open: boolean; editing?: Category }>({ open: false });
  const [prodDialog, setProdDialog] = useState<{ open: boolean; editing?: Product }>({ open: false });

  const { data: categories, isLoading: catsLoading } = useListCategories({ query: { queryKey: getListCategoriesQueryKey() } });
  const { data: products, isLoading: prodsLoading } = useListProducts(
    selectedCat ? { categoryId: selectedCat } : {},
    { query: { queryKey: getListProductsQueryKey(selectedCat ? { categoryId: selectedCat } : {}) } }
  );

  const createCat = useCreateCategory();
  const updateCat = useUpdateCategory();
  const deleteCat = useDeleteCategory();
  const createProd = useCreateProduct();
  const updateProd = useUpdateProduct();
  const deleteProd = useDeleteProduct();
  const toggleAvail = useToggleProductAvailability();

  const invalidateCats = () => qc.invalidateQueries({ queryKey: getListCategoriesQueryKey() });
  const invalidateProds = () => qc.invalidateQueries({ queryKey: getListProductsQueryKey() });

  const catForm = useForm<z.infer<typeof catSchema>>({
    resolver: zodResolver(catSchema),
    defaultValues: { name: "", description: "" },
  });

  const prodForm = useForm<z.infer<typeof prodSchema>>({
    resolver: zodResolver(prodSchema),
    defaultValues: { name: "", price: 0, categoryId: selectedCat ?? "", description: "", available: true },
  });

  const openCatDialog = (cat?: Category) => {
    catForm.reset(cat ? { name: cat.name, description: cat.description ?? "" } : { name: "", description: "" });
    setCatDialog({ open: true, editing: cat });
  };

  const openProdDialog = (prod?: Product) => {
    prodForm.reset(prod
      ? { name: prod.name, price: prod.price, categoryId: prod.categoryId, description: prod.description ?? "", available: prod.available }
      : { name: "", price: 0, categoryId: selectedCat ?? categories?.[0]?.id ?? "", description: "", available: true });
    setProdDialog({ open: true, editing: prod });
  };

  const onCatSubmit = (vals: z.infer<typeof catSchema>) => {
    const action = catDialog.editing
      ? updateCat.mutateAsync({ id: catDialog.editing.id, data: vals })
      : createCat.mutateAsync({ data: vals });
    action.then(() => { toast({ title: catDialog.editing ? "Category updated" : "Category created" }); invalidateCats(); setCatDialog({ open: false }); })
      .catch(() => toast({ title: "Failed", variant: "destructive" }));
  };

  const onProdSubmit = (vals: z.infer<typeof prodSchema>) => {
    const action = prodDialog.editing
      ? updateProd.mutateAsync({ id: prodDialog.editing.id, data: vals })
      : createProd.mutateAsync({ data: vals });
    action.then(() => { toast({ title: prodDialog.editing ? "Product updated" : "Product created" }); invalidateProds(); setProdDialog({ open: false }); })
      .catch(() => toast({ title: "Failed", variant: "destructive" }));
  };

  const handleToggle = (prod: Product) => {
    toggleAvail.mutate({ id: prod.id, data: { available: !prod.available } }, {
      onSuccess: () => invalidateProds(),
    });
  };

  return (
    <div className="flex-1 flex overflow-hidden">
      <div className="w-64 border-r flex flex-col bg-sidebar/50">
        <div className="p-4 border-b flex items-center justify-between">
          <h2 className="font-semibold text-sm">Categories</h2>
          <Button size="sm" variant="ghost" className="h-7 w-7 p-0" data-testid="button-add-category" onClick={() => openCatDialog()}>
            <Plus className="w-4 h-4" />
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {catsLoading ? [1, 2, 3].map(i => <Skeleton key={i} className="h-9 w-full" />) : (
            <>
              <button
                className={cn("w-full text-left px-3 py-2 rounded-md text-sm transition-colors", !selectedCat ? "bg-primary/10 text-primary font-medium" : "text-muted-foreground hover:bg-accent")}
                onClick={() => setSelectedCat(null)}>
                All Products
              </button>
              {categories?.map(cat => (
                <div key={cat.id} className="group flex items-center">
                  <button
                    className={cn("flex-1 text-left px-3 py-2 rounded-md text-sm transition-colors", selectedCat === cat.id ? "bg-primary/10 text-primary font-medium" : "text-muted-foreground hover:bg-accent")}
                    onClick={() => setSelectedCat(cat.id)} data-testid={`cat-${cat.id}`}>
                    <span className="block truncate">{cat.name}</span>
                    <span className="text-xs opacity-60">{cat.productCount} items</span>
                  </button>
                  <div className="flex opacity-0 group-hover:opacity-100 transition-opacity pr-1 gap-0.5">
                    <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => openCatDialog(cat)}><Pencil className="w-3 h-3" /></Button>
                    <Button size="icon" variant="ghost" className="h-6 w-6 text-destructive" onClick={() => deleteCat.mutate({ id: cat.id }, { onSuccess: () => { invalidateCats(); if (selectedCat === cat.id) setSelectedCat(null); } })}><Trash2 className="w-3 h-3" /></Button>
                  </div>
                </div>
              ))}
              {!categories?.length && !catsLoading && (
                <p className="text-xs text-muted-foreground text-center py-4">No categories yet</p>
              )}
            </>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="p-6 space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Menu</h1>
              <p className="text-sm text-muted-foreground">{products?.length ?? 0} products</p>
            </div>
            <Button data-testid="button-add-product" onClick={() => openProdDialog()} disabled={!categories?.length}>
              <Plus className="w-4 h-4 mr-2" />Add Product
            </Button>
          </div>

          {prodsLoading ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-32 rounded-lg" />)}
            </div>
          ) : !products?.length ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <UtensilsCrossed className="w-10 h-10 text-muted-foreground/40 mb-3" />
              <p className="font-medium">No products yet</p>
              <p className="text-sm text-muted-foreground mt-1">Add your first menu item to get started</p>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {products.map(prod => (
                <Card key={prod.id} data-testid={`card-product-${prod.id}`} className="group hover:shadow-md transition-shadow">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex-1 min-w-0">
                        <h3 className="font-medium text-sm truncate">{prod.name}</h3>
                        <p className="text-xs text-muted-foreground">{prod.categoryName}</p>
                      </div>
                      <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity ml-2">
                        <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => openProdDialog(prod)}><Pencil className="w-3 h-3" /></Button>
                        <Button size="icon" variant="ghost" className="h-6 w-6 text-destructive" onClick={() => deleteProd.mutate({ id: prod.id }, { onSuccess: invalidateProds })}><Trash2 className="w-3 h-3" /></Button>
                      </div>
                    </div>
                    {prod.description && <p className="text-xs text-muted-foreground mb-3 line-clamp-2">{prod.description}</p>}
                    <div className="flex items-center justify-between mt-3">
                      <span className="font-semibold text-primary">R${prod.price.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">{prod.available ? "Available" : "Unavailable"}</span>
                        <Switch checked={prod.available} onCheckedChange={() => handleToggle(prod)} className="scale-75" />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>

      <Dialog open={catDialog.open} onOpenChange={open => setCatDialog({ open })}>
        <DialogContent>
          <DialogHeader><DialogTitle>{catDialog.editing ? "Edit Category" : "New Category"}</DialogTitle></DialogHeader>
          <Form {...catForm}>
            <form onSubmit={catForm.handleSubmit(onCatSubmit)} className="space-y-4 mt-2">
              <FormField control={catForm.control} name="name" render={({ field }) => (
                <FormItem><FormLabel>Name</FormLabel><FormControl><Input placeholder="Appetizers" {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <FormField control={catForm.control} name="description" render={({ field }) => (
                <FormItem><FormLabel>Description</FormLabel><FormControl><Input placeholder="Optional description" {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <div className="flex gap-2 justify-end">
                <Button type="button" variant="outline" onClick={() => setCatDialog({ open: false })}>Cancel</Button>
                <Button type="submit" disabled={createCat.isPending || updateCat.isPending}>{catDialog.editing ? "Save Changes" : "Create"}</Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={prodDialog.open} onOpenChange={open => setProdDialog({ open })}>
        <DialogContent>
          <DialogHeader><DialogTitle>{prodDialog.editing ? "Edit Product" : "New Product"}</DialogTitle></DialogHeader>
          <Form {...prodForm}>
            <form onSubmit={prodForm.handleSubmit(onProdSubmit)} className="space-y-4 mt-2">
              <FormField control={prodForm.control} name="name" render={({ field }) => (
                <FormItem><FormLabel>Name</FormLabel><FormControl><Input placeholder="Margherita Pizza" {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <div className="grid grid-cols-2 gap-4">
                <FormField control={prodForm.control} name="price" render={({ field }) => (
                  <FormItem><FormLabel>Price (R$)</FormLabel><FormControl><Input type="number" step="0.01" placeholder="0.00" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={prodForm.control} name="categoryId" render={({ field }) => (
                  <FormItem><FormLabel>Category</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl><SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger></FormControl>
                      <SelectContent>{categories?.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
              <FormField control={prodForm.control} name="description" render={({ field }) => (
                <FormItem><FormLabel>Description</FormLabel><FormControl><Input placeholder="Optional description" {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <div className="flex gap-2 justify-end">
                <Button type="button" variant="outline" onClick={() => setProdDialog({ open: false })}>Cancel</Button>
                <Button type="submit" disabled={createProd.isPending || updateProd.isPending}>{prodDialog.editing ? "Save Changes" : "Create"}</Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
