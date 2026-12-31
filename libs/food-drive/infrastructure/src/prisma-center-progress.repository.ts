import type { CenterProgressRepository } from '@food-drive/food-drive-application';
import { CenterProgress, type CenterProgressEvent } from '@food-drive/food-drive-domain';
import {
  connectionOf,
  type Database,
  inTransaction,
  type Prisma,
} from '@food-drive/shared-infrastructure';

type EventRow = Prisma.CenterProgressEventGetPayload<object>;

/** An enum of the database has no hyphen. */
const COLUMN_TYPE = {
  completed: 'completed',
  'completion-forced': 'completion_forced',
  reopened: 'reopened',
} as const satisfies Record<CenterProgressEvent['type'], EventRow['type']>;

export class PrismaCenterProgressRepository implements CenterProgressRepository {
  constructor(private readonly database: Database) {}

  async save(progress: CenterProgress): Promise<void> {
    const { foodDriveId, centerId, history } = progress.toSnapshot();
    const key = { foodDriveId, centerId };
    await inTransaction(this.database, async () => {
      const connection = connectionOf(this.database);
      await connection.centerProgress.upsert({
        where: { foodDriveId_centerId: key },
        create: key,
        update: {},
      });
      // The past never changes: only the new events are added.
      await connection.centerProgressEvent.createMany({
        data: history.map((event, position) => ({
          ...key,
          position,
          ...event,
          type: COLUMN_TYPE[event.type],
        })),
        skipDuplicates: true,
      });
    });
  }

  async find(foodDriveId: string, centerId: string): Promise<CenterProgress | undefined> {
    const row = await connectionOf(this.database).centerProgress.findUnique({
      where: { foodDriveId_centerId: { foodDriveId, centerId } },
      include: { history: { orderBy: { position: 'asc' } } },
    });
    return row
      ? CenterProgress.restore({ foodDriveId, centerId, history: row.history.map(toEvent) })
      : undefined;
  }
}

function toEvent({ type, reason, by, at }: EventRow): CenterProgressEvent {
  const signature = { by, at: at.toISOString() };
  switch (type) {
    case 'completed':
      return { type, ...(reason !== null && { reason }), ...signature };
    case 'completion_forced':
      return { type: 'completion-forced', ...signature };
    case 'reopened':
      return { type, reason: reason ?? '', ...signature };
  }
}
