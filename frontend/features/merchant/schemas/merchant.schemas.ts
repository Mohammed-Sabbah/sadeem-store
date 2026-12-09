import { z } from 'zod';

export const StoreAddressSchema = z
  .object({
    governorate: z.string().optional().default(''),
    city: z.string().optional().default(''),
    detailedAddress: z.string().optional().default(''),
    coordinates: z
      .object({
        lat: z.number(),
        lng: z.number(),
      })
      .optional()
      .default({ lat: 0, lng: 0 }),
  })
  .passthrough();

export const StoreProfileSchema = z
  .object({
    _id: z.string().min(1),
    name: z.string().min(1),
    categoryId: z
      .union([
        z.string(),
        z.object({
          _id: z.string(),
          title: z.string(),
          slug: z.string(),
          allowedOptions: z.array(z.string()).optional(),
        }),
      ])
      .optional()
      .default(''),
    status: z.enum(['active', 'inActive']),
    approveStatus: z.enum(['pending', 'approved', 'rejected']),
    logo: z.string().optional(),
    description: z.string().optional(),
    phoneNumber: z.string().optional(),
    address: StoreAddressSchema.optional().default({
      governorate: '',
      city: '',
      detailedAddress: '',
      coordinates: { lat: 0, lng: 0 },
    }),
  })
  .passthrough();

export const StoreProfileResponseSchema = z.object({
  store: StoreProfileSchema,
});

export const DashboardOrdersOverviewSchema = z.object({
  totalOrders: z.number().nonnegative(),
  newOrders: z.number().nonnegative(),
  processingOrders: z.number().nonnegative(),
  inDeliveryOrders: z.number().nonnegative(),
  completedOrders: z.number().nonnegative(),
  cancelledOrders: z.number().nonnegative(),
  ordersWithCancelledItems: z.number().nonnegative().optional().default(0),
});

export const DashboardInventoryOverviewSchema = z.object({
  totalProducts: z.number().nonnegative(),
  activeProducts: z.number().nonnegative(),
  inactiveProducts: z.number().nonnegative(),
  pendingProducts: z.number().nonnegative(),
  totalVariants: z.number().nonnegative(),
  totalPhysicalStockUnits: z.number().nonnegative(),
  sellableStockUnits: z.number().nonnegative(),
  inactiveVariants: z.number().nonnegative(),
  unapprovedVariants: z.number().nonnegative(),
  unapprovedProducts: z.number().nonnegative(),
  inStockProducts: z.number().nonnegative(),
  lowStockVariants: z.number().nonnegative(),
  outOfStockVariants: z.number().nonnegative(),
  productsWithLowStock: z.number().nonnegative(),
  productsWithOutOfStockVariants: z.number().nonnegative(),
  lowStockThreshold: z.number().nonnegative().optional(),
});

export const DashboardFinancialOverviewSchema = z
  .object({
    availableBalance: z.number(),
    pendingBalance: z.number(),
    pendingStoreEarnings: z.number().optional(),
    grossStoreSales: z.number().optional(),
  })
  .passthrough();

export const MerchantDashboardOverviewSchema = z.object({
  orders: DashboardOrdersOverviewSchema,
  products: z.object({
    inventory: DashboardInventoryOverviewSchema,
  }),
  financial: DashboardFinancialOverviewSchema,
});

export const MerchantDashboardResponseSchema = z.object({
  dashboard: MerchantDashboardOverviewSchema,
});

export const CollectingQueueItemSchema = z
  .object({
    status: z.string().optional(),
    quantity: z.number().nonnegative().default(1),
    productTitle: z.string().optional(),
  })
  .passthrough();

export const CollectingQueueOrderSchema = z.object({
  _id: z.string().min(1),
  orderNumber: z.string().optional(),
  status: z.string(),
  createdAt: z.string(),
  subtotal: z.number().optional(),
  items: z.array(CollectingQueueItemSchema).default([]),
});

export const CollectingQueueResponseSchema = z.object({
  orders: z.union([
    z.array(CollectingQueueOrderSchema),
    z.object({
      orders: z.array(CollectingQueueOrderSchema),
    }),
  ]),
});

export type ValidatedStoreProfile = z.infer<typeof StoreProfileSchema>;
export type MerchantDashboardOverview = z.infer<typeof MerchantDashboardOverviewSchema>;
export type CollectingQueueOrder = z.infer<typeof CollectingQueueOrderSchema>;
