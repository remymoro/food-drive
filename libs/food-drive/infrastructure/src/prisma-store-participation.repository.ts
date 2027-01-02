import type { StoreParticipationRepository } from '@food-drive/food-drive-application';
import { StoreParticipation, type ParticipationEvent } from '@food-drive/food-drive-domain';
import {
  connectionOf,
  type Database,
  inTransaction,
  type Prisma,
} from '@food-drive/shared-infrastructure';

const WITH_HISTORY = {
  history: { orderBy: { position: 'asc' } },
} satisfies Prisma.StoreParticipationInclude;

type Row = Prisma.StoreParticipationGetPayload<{ include: typeof WITH_HISTORY }>;

export class PrismaStoreParticipationRepository implements StoreParticipationRepository {
  constructor(private readonly database: Database) {}

  async save(participation: StoreParticipation): Promise<void> {
    const {
      foodDriveId,
      storeId,
      managingCenterId,
      history,
      answerClosed = false,
    } = participation.toSnapshot();
    await inTransaction(this.database, async () => {
      const connection = connectionOf(this.database);
      await connection.storeParticipation.upsert({
        where: { foodDriveId_storeId: { foodDriveId, storeId } },
        create: { foodDriveId, storeId, managingCenterId, answerClosed },
        update: { managingCenterId, answerClosed },
      });
      // The past never changes: only the new events are added.
      await connection.participationEvent.createMany({
        data: history.map((event, position) => ({ foodDriveId, storeId, position, ...event })),
        skipDuplicates: true,
      });
    });
  }

  async find(foodDriveId: string, storeId: string): Promise<StoreParticipation | undefined> {
    const row = await connectionOf(this.database).storeParticipation.findUnique({
      where: { foodDriveId_storeId: { foodDriveId, storeId } },
      include: WITH_HISTORY,
    });
    return row ? restore(row) : undefined;
  }

  async findByFoodDrive(foodDriveId: string): Promise<StoreParticipation[]> {
    const rows = await connectionOf(this.database).storeParticipation.findMany({
      where: { foodDriveId },
      include: WITH_HISTORY,
      orderBy: { storeId: 'asc' },
    });
    return rows.map(restore);
  }
}

function restore({ history, ...row }: Row): StoreParticipation {
  return StoreParticipation.restore({ ...row, history: history.map(toEvent) });
}

/** The columns that a kind of event does not use are empty. */
function toEvent(row: Row['history'][number]): ParticipationEvent {
  const signature = { by: row.by, at: row.at.toISOString() };
  const participates = row.participates ?? false;
  const reason = row.reason ?? '';
  switch (row.type) {
    case 'answered':
      return { type: row.type, participates, ...signature };
    case 'corrected':
      return { type: row.type, participates, reason, ...signature };
    case 'added':
    case 'removed':
      return { type: row.type, reason, ...signature };
    case 'reassigned':
      return {
        type: row.type,
        fromCenterId: row.fromCenterId ?? '',
        toCenterId: row.toCenterId ?? '',
        ...signature,
      };
  }
}
