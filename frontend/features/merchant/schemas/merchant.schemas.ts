import { z } from 'zod';

export const StoreAddressSchema = z
  .object({
    region: z.string().optional(),
    governorate: z.string().optional().default(''),
    city: z.string().optional().default(''),
    detailedAddress: z.string().optional().default(''),
    coordinates: z
      .object({
        lat: z.number().optional(),
        lng: z.number().optional(),
      })
      .nullish().transform(value => value ?? undefined),
  })
  .passthrough();

export const StoreProfileSchema = z
  .object({
    _id: z.string().min(1),
    name: z.string().min(1),
    storeType: z.enum(['general', 'restaurant']).optional().default('general'),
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
      .nullish()
      .transform((value) => value ?? ''),
    status: z.enum(['active', 'inActive']),
    approveStatus: z.enum(['pending', 'approved', 'rejected']),
    logo: z.string().optional(),
    description: z.string().optional(),
    phoneNumber: z.string().optional(),
    address: StoreAddressSchema.optional().default({
      governorate: '',
      city: '',
      detailedAddress: '',
      coordinates: undefined,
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

export const DashboardSalesRangeSchema = z.object({
  period: z.string(),
  start: z.string(),
  endExclusive: z.string(),
  timezone: z.string().optional(),
});

export const DashboardSalesChartPointSchema = z.object({
  period: z.string(),
  sales: z.number().nonnegative(),
  orders: z.number().nonnegative(),
});

export const DashboardSalesOverviewSchema = z.object({
  range: DashboardSalesRangeSchema,
  totalSales: z.number().nonnegative(),
  completedOrders: z.number().nonnegative(),
  averageOrderValue: z.number().nonnegative(),
  previousPeriodSales: z.number().nonnegative(),
  growthPercentage: z.number().nullable(),
  todaySales: z.number().nonnegative(),
  thisWeekSales: z.number().nonnegative(),
  thisMonthSales: z.number().nonnegative(),
  chart: z.array(DashboardSalesChartPointSchema).default([]),
  basis: z.string().optional(),
});

export const DashboardTopSellingProductSchema = z.object({
  productId: z.string(),
  title: z.string(),
  image: z.string().nullable().optional(),
  quantitySold: z.number().nonnegative(),
  sales: z.number().nonnegative(),
});

export const MerchantDashboardPeriodSchema = z.enum([
  'today',
  'last7Days',
  'last30Days',
  'thisMonth',
]);
export type MerchantDashboardPeriod = z.infer<typeof MerchantDashboardPeriodSchema>;

export const DashboardFinancialOverviewSchema = z
  .object({
    availableBalance: z.number(),
    pendingBalance: z.number(),
    pendingStoreEarnings: z.number().optional(),
    grossStoreSales: z.number().optional(),
    salesRange: DashboardSalesRangeSchema.optional(),
    completedEarningsBeforeRefunds: z.number().optional(),
    completedStoreEarnings: z.number().optional(),
    refundedStoreEarnings: z.number().optional(),
    grossRefunds: z.number().optional(),
    platformCommissionEarnings: z.number().optional(),
    platformCommissionRefunds: z.number().optional(),
    netPlatformCommission: z.number().optional(),
    withdrawnPayouts: z.number().optional(),
  })
  .passthrough();

export const MerchantDashboardOverviewSchema = z.object({
  sales: DashboardSalesOverviewSchema.optional(),
  orders: DashboardOrdersOverviewSchema,
  products: z.object({
    inventory: DashboardInventoryOverviewSchema,
    topSellingProducts: z.array(DashboardTopSellingProductSchema).optional().default([]),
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
  orderGroup: z.object({
    orderTiming: z.enum(['immediate', 'scheduled']).optional(),
    scheduledAt: z.string().nullish(),
  }).nullish(),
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
export type DashboardSalesOverview = z.infer<typeof DashboardSalesOverviewSchema>;
export type DashboardSalesChartPoint = z.infer<typeof DashboardSalesChartPointSchema>;
export type DashboardTopSellingProduct = z.infer<typeof DashboardTopSellingProductSchema>;
export type CollectingQueueOrder = z.infer<typeof CollectingQueueOrderSchema>;
