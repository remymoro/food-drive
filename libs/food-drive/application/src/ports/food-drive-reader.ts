import type {
  CenterProgressEvent,
  FoodDriveStatus,
  ParticipationStatus,
} from '@food-drive/food-drive-domain';
import type { Viewer } from '../viewer.js';
import type { Notification } from './notification.repository.js';

/** What the screens show. Nothing here can be changed: actions go through the use cases. */
export interface FoodDriveView {
  id: string;
  name: string;
  /** Civil days, in Paris. */
  startDay: string;
  endDay: string;
  status: FoodDriveStatus;
  closureRequested: boolean;
}

/** What counts: the cancelled weighings do not. */
export interface Totals {
  weighings: number;
  kilograms: number;
}

/** Tells two stores with the same name apart. */
export interface AddressView {
  street: string;
  postalCode: string;
  city: string;
}

export interface StoreView extends Totals {
  id: string;
  name: string;
  address: AddressView;
  centerId: string;
  status: ParticipationStatus;
  /** When this answer was given, whoever gave it. Absent without any answer. */
  answeredAt?: string;
  /** Only the administrator can still change the answer, even while the list is open. */
  answerClosed?: boolean;
}

export interface UnansweredStoreView {
  id: string;
  name: string;
  address: AddressView;
  centerId: string;
}

/** A center of the directory, whether it takes part in a food drive or not. */
export interface CenterNameView {
  id: string;
  name: string;
}

/** Where a center stands with its list of stores, in one food drive. */
export interface StoreListView {
  centerId: string;
  name: string;
  /** Absent as long as the center has not validated its list. */
  validatedAt?: string;
}

export interface CenterView extends Totals {
  id: string;
  name: string;
  completed: boolean;
  /** Who did it stays out: accounts are not for the screens of the others. */
  history: { type: CenterProgressEvent['type']; at: string; reason?: string }[];
}

export interface WeighingView {
  id: string;
  number: number;
  recordedAt: string;
  /** The code and the family are those of that day. The name is the one of today: see the products. */
  lines: { productId: string; productCode: string; productFamilyId: string; kilograms: number }[];
  /** Present once cancelled: the weighing stays visible but no longer counts. */
  cancellation?: { reason: string; at: string };
}

/** The screen turns the type into a sentence. */
export interface NotificationView {
  id: string;
  type: Notification['type'];
  foodDriveId: string;
  foodDriveName: string;
  /** The store that it is about, with its name of today. */
  storeName?: string;
  at: string;
  /** Absent as long as the center has not marked it as read. */
  readAt?: string;
}

export interface ProductFamilyView {
  id: string;
  name: string;
}

/**
 * What a code stands for in one food drive. The id is the one to send back in a weighing.
 * The code and the family are those of the start; the name is the one of today.
 */
export interface ProductView {
  id: string;
  code: string;
  /** What people call its subfamily. */
  name: string;
  productFamilyId: string;
}

/**
 * Port: reads what the screens need. A center only sees its own stores and weighings; for
 * it, those of the others do not exist. Refuses with `food-drive-not-found` or
 * `store-not-found`, in the same way whether it is hidden or really absent.
 */
export interface FoodDriveReader {
  /** The most recent first. Everybody sees them: they hold nothing of a center. */
  foodDrives(): Promise<FoodDriveView[]>;
  /** The stores that answered, or that the administrator added. */
  stores(viewer: Viewer, foodDriveId: string): Promise<StoreView[]>;
  /** The stores of the directory that gave no answer for this food drive. */
  unansweredStores(viewer: Viewer, foodDriveId: string): Promise<UnansweredStoreView[]>;
  /** Every center of the directory for the administrator, only itself for a center. */
  centerNames(viewer: Viewer): Promise<CenterNameView[]>;
  /** One for each center of the directory; only its own for a center. */
  storeLists(viewer: Viewer, foodDriveId: string): Promise<StoreListView[]>;
  /** The centers with a participating store. */
  centers(viewer: Viewer, foodDriveId: string): Promise<CenterView[]>;
  /** In the order of their numbers, cancelled ones included. */
  weighings(viewer: Viewer, foodDriveId: string, storeId: string): Promise<WeighingView[]>;
  /** What this center was told, the most recent first. */
  notifications(centerId: string): Promise<NotificationView[]>;
  productFamilies(): Promise<ProductFamilyView[]>;
  /**
   * All those that this food drive weighs, by code: a screen that has them can go on without
   * the network. Refuses with `catalog-not-frozen` before the start.
   */
  products(foodDriveId: string): Promise<ProductView[]>;
  /** Refuses in the same way, or with `product-not-found`: an unknown code is never guessed. */
  product(foodDriveId: string, code: string): Promise<ProductView>;
}
