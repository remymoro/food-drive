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

export const createdFoodDriveSchema = z.object({ id });
