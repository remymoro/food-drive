import type { FoodDriveRepository } from '@food-drive/food-drive-application';
import {
  FoodDrive,
  type ClosureEvent,
  type FoodDriveSnapshot,
} from '@food-drive/food-drive-domain';
import { DomainError } from '@food-drive/shared-domain';
import {
  connectionOf,
  type Database,
  inTransaction,
  isUniqueViolation,
  type Prisma,
} from '@food-drive/shared-infrastructure';

const WITH_HISTORY = {
  closureHistory: { orderBy: { position: 'asc' } },
} satisfies Prisma.FoodDriveInclude;

type FoodDriveRow = Prisma.FoodDriveGetPayload<{ include: typeof WITH_HISTORY }>;

export class PrismaFoodDriveRepository implements FoodDriveRepository {
  constructor(private readonly database: Database) {}

  async save(foodDrive: FoodDrive): Promise<void> {
    const { id, closureHistory = [], ...snapshot } = foodDrive.toSnapshot();
    const row = {
      name: snapshot.name,
      year: foodDrive.year,
      startDay: new Date(snapshot.startDay),
      endDay: new Date(snapshot.endDay),
      status: snapshot.status,
      closureRequested: snapshot.closureRequested ?? false,
    };
    try {
      await inTransaction(this.database, async () => {
        const connection = connectionOf(this.database);
        await connection.foodDrive.upsert({
          where: { id },
          create: { id, ...row },
          update: row,
        });
        // The past never changes: only the new events are added.
        await connection.closureEvent.createMany({
          data: closureHistory.map((event, position) => ({ foodDriveId: id, position, ...event })),
          skipDuplicates: true,
        });
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new DomainError(
          'food-drive-year-taken',
          `There is already a food drive in ${foodDrive.year}.`,
        );
      }
      throw error;
    }
  }

  async findById(id: string): Promise<FoodDrive | undefined> {
    return restore(
      await connectionOf(this.database).foodDrive.findUnique({
        where: { id },
        include: WITH_HISTORY,
      }),
    );
  }

  async findByYear(year: number): Promise<FoodDrive | undefined> {
    return restore(
      await connectionOf(this.database).foodDrive.findUnique({
        where: { year },
        include: WITH_HISTORY,
      }),
    );
  }
}

function restore(row: FoodDriveRow | null): FoodDrive | undefined {
  if (!row) {
    return undefined;
  }
  const snapshot: FoodDriveSnapshot = {
    id: row.id,
    name: row.name,
    startDay: day(row.startDay),
    endDay: day(row.endDay),
    status: row.status,
    ...(row.closureRequested && { closureRequested: true }),
    ...(row.closureHistory.length > 0 && { closureHistory: row.closureHistory.map(toEvent) }),
  };
  return FoodDrive.restore(snapshot);
}

function toEvent({ type, reason, by, at }: FoodDriveRow['closureHistory'][number]): ClosureEvent {
  const signature = { by, at: at.toISOString() };
  return type === 'closed' ? { type, ...signature } : { type, reason: reason ?? '', ...signature };
}

/** A date column comes back as midnight, in UTC. */
function day(date: Date): string {
  return date.toISOString().slice(0, 10);
}
