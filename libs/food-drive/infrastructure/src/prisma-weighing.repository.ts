import type { WeighingRepository } from '@food-drive/food-drive-application';
import { Weighing } from '@food-drive/food-drive-domain';
import { DomainError } from '@food-drive/shared-domain';
import {
  connectionOf,
  type Database,
  isUniqueViolation,
  type Prisma,
} from '@food-drive/shared-infrastructure';

const WITH_LINES = {
  lines: { orderBy: { position: 'asc' } },
} satisfies Prisma.WeighingInclude;

type Row = Prisma.WeighingGetPayload<{ include: typeof WITH_LINES }>;

export class PrismaWeighingRepository implements WeighingRepository {
  constructor(private readonly database: Database) {}

  async save(weighing: Weighing): Promise<void> {
    const { id, lines, cancellation, ...recorded } = weighing.toSnapshot();
    const cancelled = cancellation && {
      cancelReason: cancellation.reason,
      cancelledBy: cancellation.by,
      cancelledAt: cancellation.at,
    };
    try {
      if (cancelled) {
        // A recorded weighing never changes, except to be cancelled once.
        const { count } = await connectionOf(this.database).weighing.updateMany({
          where: { id, cancelledAt: null },
          data: cancelled,
        });
        if (count === 1) {
          return;
        }
      }
      // The weighing and its lines are written together. A known id is refused.
      await connectionOf(this.database).weighing.create({
        data: {
          id,
          ...recorded,
          ...cancelled,
          lines: { create: lines.map((line, position) => ({ position, ...line })) },
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new DomainError(
          'weighing-conflict',
          'Another weighing was recorded at the same time. Send this one again.',
        );
      }
      throw error;
    }
  }

  async findById(id: string): Promise<Weighing | undefined> {
    const row = await connectionOf(this.database).weighing.findUnique({
      where: { id },
      include: WITH_LINES,
    });
    return row ? restore(row) : undefined;
  }

  countFor(foodDriveId: string, storeId: string): Promise<number> {
    return connectionOf(this.database).weighing.count({ where: { foodDriveId, storeId } });
  }

  countActiveForStore(foodDriveId: string, storeId: string): Promise<number> {
    return connectionOf(this.database).weighing.count({
      where: { foodDriveId, storeId, cancelledAt: null },
    });
  }

  countActiveForCenter(foodDriveId: string, centerId: string): Promise<number> {
    return connectionOf(this.database).weighing.count({
      where: { foodDriveId, centerId, cancelledAt: null },
    });
  }
}

function restore(row: Row): Weighing {
  const { lines, recordedAt, cancelReason, cancelledBy, cancelledAt, ...recorded } = row;
  return Weighing.restore({
    ...recorded,
    lines: lines.map(({ productId, productCode, productFamilyId, kilograms }) => ({
      productId,
      productCode,
      productFamilyId,
      kilograms,
    })),
    recordedAt: recordedAt.toISOString(),
    ...(cancelledAt && {
      cancellation: {
        reason: cancelReason ?? '',
        by: cancelledBy ?? '',
        at: cancelledAt.toISOString(),
      },
    }),
  });
}
