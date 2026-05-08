import { Router, type IRouter } from "express";
import { db, categoriesTable, productsTable } from "@workspace/db";
import { eq, and, count } from "drizzle-orm";
import { requireAuth } from "../lib/auth";
import {
  ListCategoriesResponse,
  CreateCategoryBody,
  UpdateCategoryParams,
  UpdateCategoryBody,
  UpdateCategoryResponse,
  DeleteCategoryParams,
  ListProductsQueryParams,
  ListProductsResponse,
  CreateProductBody,
  GetProductParams,
  GetProductResponse,
  UpdateProductParams,
  UpdateProductBody,
  UpdateProductResponse,
  DeleteProductParams,
  ToggleProductAvailabilityParams,
  ToggleProductAvailabilityBody,
  ToggleProductAvailabilityResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

function serializeCat(cat: typeof categoriesTable.$inferSelect, productCount = 0) {
  return {
    ...cat,
    productCount,
    createdAt: cat.createdAt.toISOString(),
    updatedAt: cat.updatedAt.toISOString(),
  };
}

function serializeProduct(product: typeof productsTable.$inferSelect, categoryName = "") {
  return {
    ...product,
    price: parseFloat(product.price),
    categoryName,
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
  };
}

// Categories
router.get("/menu/categories", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const categories = await db.select().from(categoriesTable)
    .where(eq(categoriesTable.companyId, companyId))
    .orderBy(categoriesTable.sortOrder);

  const result = await Promise.all(categories.map(async cat => {
    const [{ productCount }] = await db.select({ productCount: count() }).from(productsTable)
      .where(and(eq(productsTable.categoryId, cat.id), eq(productsTable.companyId, companyId)));
    return serializeCat(cat, productCount);
  }));

  res.json(ListCategoriesResponse.parse(result));
});

router.post("/menu/categories", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const parsed = CreateCategoryBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [cat] = await db.insert(categoriesTable).values({ companyId, ...parsed.data }).returning();
  res.status(201).json(serializeCat(cat, 0));
});

router.patch("/menu/categories/:id", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const params = UpdateCategoryParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = UpdateCategoryBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const [cat] = await db.update(categoriesTable).set(body.data)
    .where(and(eq(categoriesTable.id, params.data.id), eq(categoriesTable.companyId, companyId)))
    .returning();

  if (!cat) {
    res.status(404).json({ error: "Category not found" });
    return;
  }

  res.json(UpdateCategoryResponse.parse(serializeCat(cat, 0)));
});

router.delete("/menu/categories/:id", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const params = DeleteCategoryParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  await db.delete(categoriesTable).where(
    and(eq(categoriesTable.id, params.data.id), eq(categoriesTable.companyId, companyId))
  );
  res.sendStatus(204);
});

// Products
router.get("/menu/products", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const parsed = ListProductsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { categoryId } = parsed.data;
  const conditions = [eq(productsTable.companyId, companyId)];
  if (categoryId) conditions.push(eq(productsTable.categoryId, categoryId));

  const products = await db.select({
    id: productsTable.id,
    companyId: productsTable.companyId,
    categoryId: productsTable.categoryId,
    name: productsTable.name,
    description: productsTable.description,
    price: productsTable.price,
    imageUrl: productsTable.imageUrl,
    available: productsTable.available,
    stock: productsTable.stock,
    createdAt: productsTable.createdAt,
    updatedAt: productsTable.updatedAt,
    categoryName: categoriesTable.name,
  }).from(productsTable)
    .leftJoin(categoriesTable, eq(productsTable.categoryId, categoriesTable.id))
    .where(and(...conditions))
    .orderBy(productsTable.name);

  res.json(ListProductsResponse.parse(products.map(p => ({
    ...p,
    price: parseFloat(p.price),
    categoryName: p.categoryName ?? "",
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  }))));
});

router.post("/menu/products", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const parsed = CreateProductBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [product] = await db.insert(productsTable).values({
    companyId,
    ...parsed.data,
    price: parsed.data.price.toString(),
  }).returning();

  res.status(201).json(GetProductResponse.parse(serializeProduct(product, "")));
});

router.get("/menu/products/:id", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const params = GetProductParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [product] = await db.select({
    id: productsTable.id,
    companyId: productsTable.companyId,
    categoryId: productsTable.categoryId,
    name: productsTable.name,
    description: productsTable.description,
    price: productsTable.price,
    imageUrl: productsTable.imageUrl,
    available: productsTable.available,
    stock: productsTable.stock,
    createdAt: productsTable.createdAt,
    updatedAt: productsTable.updatedAt,
    categoryName: categoriesTable.name,
  }).from(productsTable)
    .leftJoin(categoriesTable, eq(productsTable.categoryId, categoriesTable.id))
    .where(and(eq(productsTable.id, params.data.id), eq(productsTable.companyId, companyId)));

  if (!product) {
    res.status(404).json({ error: "Product not found" });
    return;
  }

  res.json(GetProductResponse.parse({
    ...product,
    price: parseFloat(product.price),
    categoryName: product.categoryName ?? "",
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
  }));
});

router.patch("/menu/products/:id", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const params = UpdateProductParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = UpdateProductBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const updateData: Record<string, unknown> = { ...body.data };
  if (body.data.price !== undefined) updateData.price = body.data.price.toString();

  const [product] = await db.update(productsTable).set(updateData)
    .where(and(eq(productsTable.id, params.data.id), eq(productsTable.companyId, companyId)))
    .returning();

  if (!product) {
    res.status(404).json({ error: "Product not found" });
    return;
  }

  res.json(UpdateProductResponse.parse(serializeProduct(product, "")));
});

router.delete("/menu/products/:id", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const params = DeleteProductParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  await db.delete(productsTable).where(
    and(eq(productsTable.id, params.data.id), eq(productsTable.companyId, companyId))
  );
  res.sendStatus(204);
});

router.patch("/menu/products/:id/availability", requireAuth, async (req, res): Promise<void> => {
  const companyId = req.companyId!;
  const params = ToggleProductAvailabilityParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = ToggleProductAvailabilityBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const [product] = await db.update(productsTable).set({ available: body.data.available })
    .where(and(eq(productsTable.id, params.data.id), eq(productsTable.companyId, companyId)))
    .returning();

  if (!product) {
    res.status(404).json({ error: "Product not found" });
    return;
  }

  res.json(ToggleProductAvailabilityResponse.parse(serializeProduct(product, "")));
});

export default router;
