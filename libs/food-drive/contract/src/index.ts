import { z } from 'zod';

const id = z.string().min(1);

/** The existing read routes, checked at the browser boundary. */
export const foodDrivesSchema = z.array(z.object({
  id,
  name: z.string().min(1),
  startDay: z.iso.date(),
  endDay: z.iso.date(),
  status: z.enum(['preparation', 'running', 'finished', 'correcting']),
  closureRequested: z.boolean(),
}));
export type FoodDriveView = z.infer<typeof foodDrivesSchema>[number];

/** Unknown actions remain data: a newer API must not break an older screen. */
export const possibleActionsSchema = z.object({
  foodDrive: z.array(z.string()),
  /** Why a food drive in preparation cannot start yet. Only the administrator gets it. */
  startRefusal: z.string().min(1).optional(),
  centers: z.array(z.object({ id, actions: z.array(z.string()) })),
});

export const storeListsSchema = z.array(z.object({
  centerId: id,
  name: z.string().min(1),
  validatedAt: z.iso.datetime({ offset: true }).optional(),
}));

export const centersSchema = z.array(z.object({
  id,
  name: z.string().min(1),
  completed: z.boolean(),
  weighings: z.number().int().nonnegative(),
  kilograms: z.number().nonnegative(),
  history: z.array(z.object({
    type: z.enum(['completed', 'completion-forced', 'reopened']),
    at: z.iso.datetime({ offset: true }),
    reason: z.string().optional(),
  })),
}));

/** What the start would freeze, by code. */
export const productsBeforeStartSchema = z.array(z.object({
  id,
  code: z.string().min(1),
  name: z.string().min(1),
  productFamilyId: id,
}));

export const createdFoodDriveSchema = z.object({ id });

export const addressSchema = z.object({
  street: z.string(),
  postalCode: z.string(),
  city: z.string(),
});

export const storesSchema = z.array(z.object({
  id,
  name: z.string().min(1),
  address: addressSchema,
  centerId: id,
  status: z.enum(['participates', 'declines', 'unanswered']),
  answeredAt: z.iso.datetime({ offset: true }).optional(),
  weighings: z.number().int().nonnegative(),
  kilograms: z.number().nonnegative(),
}));
export type StoreView = z.infer<typeof storesSchema>[number];

export const unansweredStoresSchema = z.array(z.object({
  id,
  name: z.string().min(1),
  address: addressSchema,
  centerId: id,
}));
export type UnansweredStoreView = z.infer<typeof unansweredStoresSchema>[number];

export const centerNamesSchema = z.array(z.object({
  id,
  name: z.string().min(1),
}));
export type CenterNameView = z.infer<typeof centerNamesSchema>[number];

export type StoreListView = z.infer<typeof storeListsSchema>[number];
export type PossibleActionsView = z.infer<typeof possibleActionsSchema>;
