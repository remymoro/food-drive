import type {
  AddressView,
  CenterNameView,
  CenterView,
  FoodDriveReader,
  FoodDriveView,
  NotificationView,
  ProductFamilyView,
  ProductView,
  StoreListView,
  StoreView,
  UnansweredStoreView,
  Totals,
  Viewer,
  WeighingView,
} from '@food-drive/food-drive-application';
import { ProductCode } from '@food-drive/food-drive-domain';
import { DomainError } from '@food-drive/shared-domain';
import { connectionOf, type Database } from '@food-drive/shared-infrastructure';
import { NOTIFICATION_TYPE } from './notification-type.js';
import { PrismaCenterProgressRepository } from './prisma-center-progress.repository.js';
import { PrismaStoreListValidationRepository } from './prisma-store-list-validation.repository.js';
import { PrismaStoreParticipationRepository } from './prisma-store-participation.repository.js';

interface Named {
  readonly id: string;
  readonly name: string;
}

const NOTHING: Totals = { weighings: 0, kilograms: 0 };
/** Only the name comes from the directory: once corrected, it is for every year. */
const WITH_NAME = { product: { select: { name: true } } } as const;
/** For a store that left the directory, which nothing allows today. */
const NO_ADDRESS: AddressView = { street: '', postalCode: '', city: '' };

export class PrismaFoodDriveReader implements FoodDriveReader {
  private readonly participations: PrismaStoreParticipationRepository;
  private readonly progresses: PrismaCenterProgressRepository;
  private readonly validations: PrismaStoreListValidationRepository;

  constructor(private readonly database: Database) {
    this.participations = new PrismaStoreParticipationRepository(database);
    this.progresses = new PrismaCenterProgressRepository(database);
    this.validations = new PrismaStoreListValidationRepository(database);
  }

  async foodDrives(): Promise<FoodDriveView[]> {
    const rows = await connectionOf(this.database).foodDrive.findMany({
      orderBy: { year: 'desc' },
    });
    return rows.map(({ id, name, startDay, endDay, status, closureRequested }) => ({
      id,
      name,
      startDay: startDay.toISOString().slice(0, 10),
      endDay: endDay.toISOString().slice(0, 10),
      status,
      closureRequested,
    }));
  }

  async stores(viewer: Viewer, foodDriveId: string): Promise<StoreView[]> {
    await this.assertFoodDrive(foodDriveId);
    const participations = await this.participations.findByFoodDrive(foodDriveId);
    const visible = participations.filter(({ managingCenterId }) => sees(viewer, managingCenterId));
    const totals = await this.totalsByStore(foodDriveId);
    const rows = await connectionOf(this.database).store.findMany({
      where: { id: { in: visible.map(({ storeId }) => storeId) } },
    });
    const details = new Map(rows.map((row) => [row.id, row]));
    return visible
      .map(({ storeId, managingCenterId, status, answeredAt, isAnswerClosed }) => ({
        id: storeId,
        ...nameAndAddress(details.get(storeId) ?? { ...NO_ADDRESS, name: storeId }),
        centerId: managingCenterId,
        status,
        ...(answeredAt !== undefined && { answeredAt }),
        ...(isAnswerClosed && { answerClosed: true }),
        ...(totals.get(storeId) ?? NOTHING),
      }))
      .sort(byNameThenAddress);
  }

  /** The directory of today, until the closure writes them down for ever. */
  async unansweredStores(viewer: Viewer, foodDriveId: string): Promise<UnansweredStoreView[]> {
    if (await this.isPast(foodDriveId)) {
      return (await this.stores(viewer, foodDriveId))
        .filter(({ status }) => status === 'unanswered')
        .map(({ id, name, address, centerId }) => ({ id, name, address, centerId }));
    }
    const participations = new Map(
      (await this.participations.findByFoodDrive(foodDriveId)).map((one) => [one.storeId, one]),
    );
    const rows = await connectionOf(this.database).store.findMany();
    // A reassigned store has a participation, and may still not have answered.
    return rows
      .filter(({ id }) => (participations.get(id)?.status ?? 'unanswered') === 'unanswered')
      .map(({ id, centerId, ...store }) => ({
        id,
        ...nameAndAddress(store),
        centerId: participations.get(id)?.managingCenterId ?? centerId,
      }))
      .filter(({ centerId }) => sees(viewer, centerId))
      .sort(byNameThenAddress);
  }

  async centerNames(viewer: Viewer): Promise<CenterNameView[]> {
    const rows = await connectionOf(this.database).center.findMany();
    return rows
      .filter(({ id }) => sees(viewer, id))
      .map(({ id, name }) => ({ id, name }))
      .sort(byName);
  }

  async storeLists(viewer: Viewer, foodDriveId: string): Promise<StoreListView[]> {
    await this.assertFoodDrive(foodDriveId);
    const validations = new Map(
      (await this.validations.findByFoodDrive(foodDriveId)).map(({ centerId, signature }) => [
        centerId,
        signature.at,
      ]),
    );
    const names = await this.centerNames(viewer);
    const managing = (await this.participations.findByFoodDrive(foodDriveId)).map(
      ({ managingCenterId }) => managingCenterId,
    );
    const ofThatTime = new Set([...validations.keys(), ...managing]);
    const centers = (await this.isPast(foodDriveId))
      ? names.filter(({ id }) => ofThatTime.has(id))
      : names;
    return centers.map(({ id, name }) => {
      const validatedAt = validations.get(id);
      return { centerId: id, name, ...(validatedAt !== undefined && { validatedAt }) };
    });
  }

  async centers(viewer: Viewer, foodDriveId: string): Promise<CenterView[]> {
    const stores = await this.stores(viewer, foodDriveId);
    const participating = stores.filter(({ status }) => status === 'participates');
    const ids = [...new Set(participating.map(({ centerId }) => centerId))];
    const names = namesOf(
      await connectionOf(this.database).center.findMany({ where: { id: { in: ids } } }),
    );
    const views = ids.map(async (id) => {
      const progress = await this.progresses.find(foodDriveId, id);
      return {
        id,
        name: names.get(id) ?? id,
        completed: progress?.isCompleted ?? false,
        history: (progress?.toSnapshot().history ?? []).map((event) => ({
          type: event.type,
          at: event.at,
          ...('reason' in event && { reason: event.reason }),
        })),
        ...sum(stores.filter(({ centerId }) => centerId === id)),
      };
    });
    return (await Promise.all(views)).sort(byName);
  }

  async weighings(viewer: Viewer, foodDriveId: string, storeId: string): Promise<WeighingView[]> {
    await this.assertFoodDrive(foodDriveId);
    const participation = await this.participations.find(foodDriveId, storeId);
    if (!participation || !sees(viewer, participation.managingCenterId)) {
      throw new DomainError('store-not-found', `There is no store "${storeId}".`);
    }
    const rows = await connectionOf(this.database).weighing.findMany({
      where: { foodDriveId, storeId },
      include: { lines: { orderBy: { position: 'asc' } } },
      orderBy: { number: 'asc' },
    });
    return rows.map(({ id, number, recordedAt, lines, cancelReason, cancelledAt }) => ({
      id,
      number,
      recordedAt: recordedAt.toISOString(),
      lines: lines.map(({ productId, productCode, productFamilyId, kilograms }) => ({
        productId,
        productCode,
        productFamilyId,
        kilograms,
      })),
      ...(cancelledAt && {
        cancellation: { reason: cancelReason ?? '', at: cancelledAt.toISOString() },
      }),
    }));
  }

  async notifications(centerId: string): Promise<NotificationView[]> {
    const rows = await connectionOf(this.database).notification.findMany({
      where: { centerId },
      include: { foodDrive: { select: { name: true } } },
      orderBy: [{ at: 'desc' }, { id: 'desc' }],
    });
    const ids = rows.flatMap(({ storeId }) => storeId ?? []);
    const names = namesOf(
      await connectionOf(this.database).store.findMany({ where: { id: { in: ids } } }),
    );
    return rows.map(({ id, type, foodDriveId, foodDrive, storeId, at, readAt }) => ({
      id: String(id),
      type: NOTIFICATION_TYPE[type],
      foodDriveId,
      foodDriveName: foodDrive.name,
      ...(storeId !== null && { storeName: names.get(storeId) ?? storeId }),
      at: at.toISOString(),
      ...(readAt && { readAt: readAt.toISOString() }),
    }));
  }

  async productFamilies(): Promise<ProductFamilyView[]> {
    const rows = await connectionOf(this.database).productFamily.findMany();
    return rows.map(({ id, name }) => ({ id, name })).sort(byName);
  }

  async products(foodDriveId: string): Promise<ProductView[]> {
    await this.assertCatalog(foodDriveId);
    const rows = await connectionOf(this.database).catalogProduct.findMany({
      where: { foodDriveId },
      include: WITH_NAME,
      orderBy: { code: 'asc' },
    });
    return rows.map(toProductView);
  }

  async product(foodDriveId: string, code: string): Promise<ProductView> {
    await this.assertCatalog(foodDriveId);
    const parsed = ProductCode.parse(code);
    const row =
      parsed &&
      (await connectionOf(this.database).catalogProduct.findUnique({
        where: { foodDriveId_code: { foodDriveId, code: parsed.value } },
        include: WITH_NAME,
      }));
    if (!row) {
      throw new DomainError('product-not-found', 'No product of this food drive has this code.');
    }
    return toProductView(row);
  }

  private async assertCatalog(foodDriveId: string): Promise<void> {
    await this.assertFoodDrive(foodDriveId);
    const catalogs = connectionOf(this.database).foodDriveCatalog;
    if ((await catalogs.count({ where: { foodDriveId } })) === 0) {
      throw new DomainError(
        'catalog-not-frozen',
        'The products of a food drive are known once it starts.',
      );
    }
  }

  /** It was closed once: what the directory became since is not its business. */
  private async isPast(foodDriveId: string): Promise<boolean> {
    const row = await connectionOf(this.database).foodDrive.findUnique({
      where: { id: foodDriveId },
      select: { status: true },
    });
    if (!row) {
      throw new DomainError('food-drive-not-found', `There is no food drive "${foodDriveId}".`);
    }
    return row.status === 'finished' || row.status === 'correcting';
  }

  private async assertFoodDrive(id: string): Promise<void> {
    if ((await connectionOf(this.database).foodDrive.count({ where: { id } })) === 0) {
      throw new DomainError('food-drive-not-found', `There is no food drive "${id}".`);
    }
  }

  private async totalsByStore(foodDriveId: string): Promise<Map<string, Totals>> {
    const rows = await connectionOf(this.database).$queryRaw<(Totals & { storeId: string })[]>`
      SELECT weighing.store_id AS "storeId",
        count(DISTINCT weighing.id)::int AS weighings,
        sum(line.kilograms)::int AS kilograms
      FROM food_drive.weighing
      JOIN food_drive.weighing_line AS line ON line.weighing_id = weighing.id
      WHERE weighing.food_drive_id = ${foodDriveId} AND weighing.cancelled_at IS NULL
      GROUP BY weighing.store_id`;
    return new Map(rows.map(({ storeId, ...totals }) => [storeId, totals]));
  }
}

function toProductView(row: {
  productId: string;
  code: string;
  productFamilyId: string;
  product: { name: string };
}): ProductView {
  const { productId, code, productFamilyId, product } = row;
  return { id: productId, code, name: product.name, productFamilyId };
}

function sees(viewer: Viewer, centerId: string): boolean {
  return viewer.role === 'administrator' || viewer.centerId === centerId;
}

function sum(all: Totals[]): Totals {
  return {
    weighings: all.reduce((total, { weighings }) => total + weighings, 0),
    kilograms: all.reduce((total, { kilograms }) => total + kilograms, 0),
  };
}

function namesOf(rows: { id: string; name: string }[]): Map<string, string> {
  return new Map(rows.map(({ id, name }) => [id, name]));
}

function nameAndAddress({ name, street, postalCode, city }: AddressView & { name: string }): {
  name: string;
  address: AddressView;
} {
  return { name, address: { street, postalCode, city } };
}

function byNameThenAddress(
  one: Named & { address: AddressView },
  other: Named & { address: AddressView },
): number {
  return (
    asRead(one.name, other.name) ||
    asRead(one.address.city, other.address.city) ||
    asRead(one.address.postalCode, other.address.postalCode) ||
    asRead(one.address.street, other.address.street) ||
    byId(one, other)
  );
}

function byName(one: Named, other: Named): number {
  return asRead(one.name, other.name) || byId(one, other);
}

/** As a French reader expects: accents and capitals do not count first. */
function asRead(one: string, other: string): number {
  return one.localeCompare(other, 'fr');
}

/** Settles what nothing else tells apart, so that a list never changes its order. */
function byId(one: Named, other: Named): number {
  return one.id < other.id ? -1 : Number(one.id > other.id);
}
