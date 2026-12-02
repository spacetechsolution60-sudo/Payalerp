import { prisma, MovementType, OrderChannel, OrderStatus } from "@payalerp/database";

export interface WooConfig {
  url: string;
  consumerKey: string;
  consumerSecret: string;
}

export function getWooConfig(overrideUrl?: string): WooConfig {
  const rawUrl = overrideUrl || process.env.WOOCOMMERCE_URL || "https://payaltrends.com";
  const url = rawUrl.replace(/\/+$/, "");
  const consumerKey = process.env.WOOCOMMERCE_CONSUMER_KEY || "";
  const consumerSecret = process.env.WOOCOMMERCE_CONSUMER_SECRET || "";
  return { url, consumerKey, consumerSecret };
}

async function wooFetch<T>(endpoint: string, overrideUrl?: string): Promise<T> {
  const { url, consumerKey, consumerSecret } = getWooConfig(overrideUrl);
  if (!consumerKey || !consumerSecret) {
    throw new Error("WooCommerce Consumer Key / Secret not configured in .env");
  }

  const target = `${url}/wp-json/wc/v3${endpoint}`;
  const auth = Buffer.from(`${consumerKey}:${consumerSecret}`).toString("base64");

  const res = await fetch(target, {
    headers: {
      Authorization: `Basic ${auth}`,
      Accept: "application/json",
      "User-Agent": "PayalERP/1.0",
    },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`WooCommerce API ${res.status} (${res.statusText}): ${body.slice(0, 240)}`);
  }

  return (await res.json()) as T;
}

async function wooPut<T>(endpoint: string, payload: Record<string, unknown>, overrideUrl?: string): Promise<T> {
  const { url, consumerKey, consumerSecret } = getWooConfig(overrideUrl);
  if (!consumerKey || !consumerSecret) {
    throw new Error("WooCommerce Consumer Key / Secret not configured in .env");
  }

  const target = `${url}/wp-json/wc/v3${endpoint}`;
  const auth = Buffer.from(`${consumerKey}:${consumerSecret}`).toString("base64");

  const res = await fetch(target, {
    method: "PUT",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": "PayalERP/1.0",
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`WooCommerce PUT ${res.status}: ${body.slice(0, 240)}`);
  }

  return (await res.json()) as T;
}

export async function pushStockToWooCommerce(variantId: string, newQty: number): Promise<{ pushed: boolean; reason?: string }> {
  try {
    const variant = await prisma.productVariant.findUnique({
      where: { id: variantId },
      include: { product: { select: { wooProductId: true, name: true } } },
    });

    if (!variant?.product?.wooProductId) {
      return { pushed: false, reason: "Not linked to WooCommerce" };
    }

    const endpoint = variant.wooVariationId
      ? `/products/${variant.product.wooProductId}/variations/${variant.wooVariationId}`
      : `/products/${variant.product.wooProductId}`;

    await wooPut(endpoint, {
      manage_stock: true,
      stock_quantity: Math.max(0, newQty),
    });

    await prisma.integrationSyncLog.create({
      data: {
        provider: "WOOCOMMERCE",
        syncType: "STOCK_PUSH",
        status: "SUCCESS",
        itemsSynced: 1,
        details: { sku: variant.sku, newQty, endpoint },
      },
    });

    return { pushed: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Stock push failed";
    await prisma.integrationSyncLog.create({
      data: {
        provider: "WOOCOMMERCE",
        syncType: "STOCK_PUSH",
        status: "FAILED",
        itemsSynced: 0,
        errorMessage: message,
      },
    });
    return { pushed: false, reason: message };
  }
}

export async function testWooConnection(overrideUrl?: string) {
  const { url, consumerKey } = getWooConfig(overrideUrl);
  const products = await wooFetch<Array<{ id: number; name: string }>>(
    "/products?per_page=1",
    overrideUrl
  );
  return {
    connected: true,
    storeUrl: url,
    keyPrefix: consumerKey ? `${consumerKey.slice(0, 8)}...` : "missing",
    sampleProductCount: products.length,
  };
}

interface WooProduct {
  id: number;
  name: string;
  slug: string;
  type: string;
  sku: string;
  price: string;
  regular_price: string;
  stock_quantity: number | null;
  short_description?: string;
  categories?: Array<{ id: number; name: string; slug: string }>;
  images?: Array<{ id: number; src: string; alt?: string }>;
  attributes?: Array<{ name: string; options: string[] }>;
}

interface WooVariation {
  id: number;
  sku: string;
  price: string;
  regular_price: string;
  stock_quantity: number | null;
  image?: { src: string };
  attributes?: Array<{ name: string; option: string }>;
}

export async function syncWooProducts(storeId: string, userId?: string, overrideUrl?: string) {
  let syncedCount = 0;
  try {
    const wooProducts: WooProduct[] = [];
    let page = 1;
    while (true) {
      const batch = await wooFetch<WooProduct[]>(
        `/products?per_page=50&page=${page}&status=publish`,
        overrideUrl
      );
      wooProducts.push(...batch);
      if (batch.length < 50) break;
      page++;
    }

    for (const wp of wooProducts) {
      let categoryId: string | undefined;
      if (wp.categories && wp.categories.length > 0) {
        const wcCat = wp.categories[0];
        const cat = await prisma.category.upsert({
          where: { slug: wcCat.slug || `cat-${wcCat.id}` },
          update: { name: wcCat.name, wooCatId: wcCat.id },
          create: {
            name: wcCat.name,
            slug: wcCat.slug || `cat-${wcCat.id}`,
            wooCatId: wcCat.id,
          },
        });
        categoryId = cat.id;
      }

      const mainImage = wp.images?.[0]?.src || null;
      const slug = `${wp.slug || "product"}-${wp.id}`;

      const product = await prisma.product.upsert({
        where: { wooProductId: wp.id },
        update: {
          name: wp.name,
          imageUrl: mainImage,
          categoryId,
          description: wp.short_description?.replace(/<[^>]*>/g, "") || null,
          isActive: true,
        },
        create: {
          name: wp.name,
          slug,
          wooProductId: wp.id,
          imageUrl: mainImage,
          categoryId,
          description: wp.short_description?.replace(/<[^>]*>/g, "") || null,
          gstRate: 5,
        },
      });

      if (wp.type === "variable") {
        const variations = await wooFetch<WooVariation[]>(
          `/products/${wp.id}/variations?per_page=50`,
          overrideUrl
        );

        for (const v of variations) {
          const sizeAttr = v.attributes?.find((a) => /size/i.test(a.name))?.option || null;
          const colorAttr = v.attributes?.find((a) => /colou?r/i.test(a.name))?.option || null;
          const rawSku = v.sku?.trim() || `WC-${wp.id}-${v.id}`;
          const skuConflict = await prisma.productVariant.findUnique({ where: { sku: rawSku } });
          const sku =
            skuConflict && skuConflict.wooVariationId !== v.id ? `${rawSku}-${v.id}` : rawSku;
          const sellingPrice = parseFloat(v.price || wp.price || "0") || 0;
          const mrp = parseFloat(v.regular_price || v.price || "0") || sellingPrice;
          const qty = typeof v.stock_quantity === "number" ? Math.max(0, v.stock_quantity) : 0;

          const variant = await prisma.productVariant.upsert({
            where: { wooVariationId: v.id },
            update: {
              sku,
              size: sizeAttr,
              color: colorAttr,
              mrp,
              sellingPrice,
              imageUrl: v.image?.src || mainImage,
            },
            create: {
              productId: product.id,
              wooVariationId: v.id,
              sku,
              size: sizeAttr,
              color: colorAttr,
              mrp,
              sellingPrice,
              purchaseCost: Math.round(sellingPrice * 0.55),
              imageUrl: v.image?.src || mainImage,
            },
          });

          const existingBal = await prisma.inventoryBalance.findUnique({
            where: { variantId_storeId: { variantId: variant.id, storeId } },
          });

          if (!existingBal) {
            await prisma.inventoryBalance.create({
              data: { variantId: variant.id, storeId, availableQty: qty, lowStockThreshold: 5 },
            });
            if (qty > 0) {
              await prisma.stockMovement.create({
                data: {
                  variantId: variant.id,
                  storeId,
                  userId,
                  type: MovementType.OPENING,
                  quantity: qty,
                  balanceAfter: qty,
                  referenceType: "WOOCOMMERCE_SYNC",
                  referenceId: String(wp.id),
                  notes: `Imported from WooCommerce product #${wp.id}`,
                },
              });
            }
          }
          syncedCount++;
        }
      } else {
        const sku = wp.sku?.trim() || `WC-${wp.id}`;
        const sellingPrice = parseFloat(wp.price || "0") || 0;
        const mrp = parseFloat(wp.regular_price || wp.price || "0") || sellingPrice;
        const qty = typeof wp.stock_quantity === "number" ? Math.max(0, wp.stock_quantity) : 0;

        const existingBySku = await prisma.productVariant.findUnique({ where: { sku } });
        const variant = existingBySku
          ? await prisma.productVariant.update({
              where: { id: existingBySku.id },
              data: { mrp, sellingPrice, imageUrl: mainImage },
            })
          : await prisma.productVariant.create({
              data: {
                productId: product.id,
                sku,
                mrp,
                sellingPrice,
                purchaseCost: Math.round(sellingPrice * 0.55),
                imageUrl: mainImage,
              },
            });

        const existingBal = await prisma.inventoryBalance.findUnique({
          where: { variantId_storeId: { variantId: variant.id, storeId } },
        });
        if (!existingBal) {
          await prisma.inventoryBalance.create({
            data: { variantId: variant.id, storeId, availableQty: qty, lowStockThreshold: 5 },
          });
          if (qty > 0) {
            await prisma.stockMovement.create({
              data: {
                variantId: variant.id,
                storeId,
                userId,
                type: MovementType.OPENING,
                quantity: qty,
                balanceAfter: qty,
                referenceType: "WOOCOMMERCE_SYNC",
                referenceId: String(wp.id),
                notes: `Imported from WooCommerce product #${wp.id}`,
              },
            });
          }
        }
        syncedCount++;
      }
    }

    await prisma.integrationSyncLog.create({
      data: {
        provider: "WOOCOMMERCE",
        syncType: "PRODUCTS",
        status: "SUCCESS",
        itemsSynced: syncedCount,
      },
    });

    return { syncedCount };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown WooCommerce sync error";
    await prisma.integrationSyncLog.create({
      data: {
        provider: "WOOCOMMERCE",
        syncType: "PRODUCTS",
        status: "FAILED",
        itemsSynced: syncedCount,
        errorMessage: message,
      },
    });
    throw err;
  }
}

interface WooOrder {
  id: number;
  number: string;
  status: string;
  total: string;
  total_tax: string;
  discount_total: string;
  payment_method_title: string;
  date_created: string;
  customer_id: number;
  billing: {
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
    city: string;
    address_1: string;
  };
  line_items: Array<{
    id: number;
    name: string;
    product_id: number;
    variation_id: number;
    sku: string;
    quantity: number;
    total: string;
    total_tax: string;
  }>;
}

function mapWooStatus(status: string): OrderStatus {
  switch (status) {
    case "completed":
      return OrderStatus.COMPLETED;
    case "processing":
      return OrderStatus.PROCESSING;
    case "cancelled":
    case "failed":
      return OrderStatus.CANCELLED;
    case "refunded":
      return OrderStatus.RETURNED;
    default:
      return OrderStatus.PENDING;
  }
}

export async function syncWooOrders(storeId: string, userId?: string, overrideUrl?: string) {
  let syncedCount = 0;
  try {
    const wooOrders = await wooFetch<WooOrder[]>("/orders?per_page=50", overrideUrl);

    for (const wo of wooOrders) {
      const existing = await prisma.order.findUnique({ where: { wooOrderId: wo.id } });
      if (existing) {
        await prisma.order.update({
          where: { id: existing.id },
          data: { status: mapWooStatus(wo.status) },
        });
        continue;
      }

      // Upsert Customer
      const fullName = `${wo.billing?.first_name || ""} ${wo.billing?.last_name || ""}`.trim() || "Website Customer";
      const email = wo.billing?.email?.trim() || undefined;
      const phone = wo.billing?.phone?.trim() || undefined;
      const orderTotal = parseFloat(wo.total || "0") || 0;

      let customerId: string | undefined;
      if (email || phone) {
        const existingCust = await prisma.customer.findFirst({
          where: {
            OR: [
              ...(email ? [{ email }] : []),
              ...(phone ? [{ phone }] : []),
            ],
          },
        });
        if (existingCust) {
          const updated = await prisma.customer.update({
            where: { id: existingCust.id },
            data: {
              totalSpent: { increment: orderTotal },
              ordersCount: { increment: 1 },
              loyaltyPoints: { increment: Math.floor(orderTotal / 100) },
            },
          });
          customerId = updated.id;
        } else {
          const created = await prisma.customer.create({
            data: {
              name: fullName,
              email,
              phone,
              city: wo.billing?.city || null,
              address: wo.billing?.address_1 || null,
              wooCustomerId: wo.customer_id || null,
              totalSpent: orderTotal,
              ordersCount: 1,
              loyaltyPoints: Math.floor(orderTotal / 100),
            },
          });
          customerId = created.id;
        }
      }

      const taxAmount = parseFloat(wo.total_tax || "0") || 0;
      const discountAmount = parseFloat(wo.discount_total || "0") || 0;
      const subtotal = Math.max(0, orderTotal - taxAmount);

      await prisma.$transaction(async (tx) => {
        const createdOrder = await tx.order.create({
          data: {
            orderNumber: `WEB-${wo.number || wo.id}`,
            channel: OrderChannel.WEBSITE,
            status: mapWooStatus(wo.status),
            storeId,
            customerId,
            paymentMethod: wo.payment_method_title || "ONLINE",
            subtotal,
            taxAmount,
            discountAmount,
            totalAmount: orderTotal,
            wooOrderId: wo.id,
            externalEventId: `woo-order-${wo.id}`,
            orderedAt: new Date(wo.date_created || Date.now()),
          },
        });

        for (const li of wo.line_items || []) {
          const variant = await tx.productVariant.findFirst({
            where: {
              OR: [
                ...(li.variation_id ? [{ wooVariationId: li.variation_id }] : []),
                ...(li.sku ? [{ sku: li.sku }] : []),
              ],
            },
          });

          const lineTotal = parseFloat(li.total || "0") || 0;
          const lineTax = parseFloat(li.total_tax || "0") || 0;

          await tx.orderItem.create({
            data: {
              orderId: createdOrder.id,
              variantId: variant?.id,
              title: li.name,
              sku: li.sku || variant?.sku || null,
              quantity: li.quantity,
              unitPrice: li.quantity > 0 ? lineTotal / li.quantity : lineTotal,
              taxAmount: lineTax,
              totalPrice: lineTotal + lineTax,
            },
          });

          if (variant && mapWooStatus(wo.status) !== OrderStatus.CANCELLED) {
            const bal = await tx.inventoryBalance.findUnique({
              where: { variantId_storeId: { variantId: variant.id, storeId } },
            });
            if (bal) {
              const newAvail = Math.max(0, bal.availableQty - li.quantity);
              await tx.inventoryBalance.update({
                where: { id: bal.id },
                data: { availableQty: newAvail },
              });
              await tx.stockMovement.create({
                data: {
                  variantId: variant.id,
                  storeId,
                  userId,
                  type: MovementType.WEB_DISPATCH,
                  quantity: -li.quantity,
                  balanceAfter: newAvail,
                  referenceType: "WOOCOMMERCE_ORDER",
                  referenceId: createdOrder.orderNumber,
                  notes: `Deducted via WooCommerce Order #${wo.number}`,
                },
              });
            }
          }
        }
      });

      syncedCount++;
    }

    await prisma.integrationSyncLog.create({
      data: {
        provider: "WOOCOMMERCE",
        syncType: "ORDERS",
        status: "SUCCESS",
        itemsSynced: syncedCount,
      },
    });

    return { syncedCount };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown WooCommerce order sync error";
    await prisma.integrationSyncLog.create({
      data: {
        provider: "WOOCOMMERCE",
        syncType: "ORDERS",
        status: "FAILED",
        itemsSynced: syncedCount,
        errorMessage: message,
      },
    });
    throw err;
  }
}
