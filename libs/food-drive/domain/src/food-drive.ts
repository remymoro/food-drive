import { DomainError } from '@food-drive/shared-domain';
import { CalendarDay } from './calendar-day.js';
import { FoodDriveName } from './food-drive-name.js';
import type { FoodDriveStarted } from './food-drive-started.js';
import { Period } from './period.js';
import type { Reason } from './reason.js';
import type { Signature } from './signature.js';

/** In correction, a finished food drive was reopened: its results are provisional again. */
export type FoodDriveStatus = 'preparation' | 'running' | 'finished' | 'correcting';

/** A closure or a reopening of the food drive. Never erased. */
export type ClosureEvent = Readonly<
  { by: string; at: string } & ({ type: 'closed' } | { type: 'reopened'; reason: string })
>;

/** Plain data, the only shape that leaves the domain to be stored. */
export interface FoodDriveSnapshot {
  id: string;
  name: string;
  startDay: string;
  endDay: string;
  status: FoodDriveStatus;
  /** Present while the closure awaits the approval of the administrator. */
  closureRequested?: true;
  /** Present once a closure was approved. */
  closureHistory?: readonly ClosureEvent[];
}

/** The yearly campaign. Aggregate root of this context. */
export class FoodDrive {
  private constructor(
    readonly id: string,
    private currentName: FoodDriveName,
    private currentPeriod: Period,
    private currentStatus: FoodDriveStatus,
    private isClosureRequested = false,
    private closureEvents: readonly ClosureEvent[] = [],
  ) {}

  /**
   * Days are written YYYY-MM-DD.
   * @param now the current instant, given by the clock of the use case
   */
  static create(
    params: { id: string; name: string; startDay: string; endDay: string },
    now: Date,
  ): FoodDrive {
    const name = FoodDriveName.create(params.name);
    const period = Period.create(
      CalendarDay.parse(params.startDay),
      CalendarDay.parse(params.endDay),
    );
    assertNotInPast(period, now);
    return new FoodDrive(params.id, name, period, 'preparation');
  }

  /**
   * Rebuilds a food drive that was already accepted. The rules of its creation
   * are not replayed: they may have changed since, and time has passed.
   */
  static restore(snapshot: FoodDriveSnapshot): FoodDrive {
    return new FoodDrive(
      snapshot.id,
      FoodDriveName.restore(snapshot.name),
      Period.restore(CalendarDay.parse(snapshot.startDay), CalendarDay.parse(snapshot.endDay)),
      snapshot.status,
      snapshot.closureRequested ?? false,
      (snapshot.closureHistory ?? []).map((event) => Object.freeze({ ...event })),
    );
  }

  /**
   * Changes the name and the days, before the start only.
   * @param now the current instant, given by the clock of the use case
   */
  edit(params: { name: string; startDay: string; endDay: string }, now: Date): void {
    this.assertInPreparation();
    const name = FoodDriveName.create(params.name);
    const period = Period.create(
      CalendarDay.parse(params.startDay),
      CalendarDay.parse(params.endDay),
    );
    // A late start must not prevent fixing the name: only a new day is checked.
    if (period.start.value !== this.period.start.value) {
      assertNotInPast(period, now);
    }
    this.currentName = name;
    this.currentPeriod = period;
  }

  /**
   * Opens the weighings. Stores that have not answered do not prevent it.
   * @param now the current instant, given by the clock of the use case
   */
  start({ hasParticipatingStore }: { hasParticipatingStore: boolean }, now: Date): FoodDriveStarted {
    this.assertInPreparation();
    if (this.period.start.isAfter(CalendarDay.inParis(now))) {
      throw new DomainError(
        'food-drive-start-too-early',
        `This food drive starts on ${this.period.start.value}.`,
      );
    }
    if (!hasParticipatingStore) {
      throw new DomainError(
        'food-drive-without-store',
        'A food drive needs at least one participating store to start.',
      );
    }
    this.currentStatus = 'running';
    return { type: 'food-drive-started', foodDriveId: this.id, at: now.toISOString() };
  }

  /** Every center is done: the administrator can now approve the closure. */
  requestClosure(): void {
    this.assertRunning();
    this.isClosureRequested = true;
  }

  /** A center weighs again: the request no longer holds. */
  cancelClosureRequest(): void {
    this.assertRunning();
    this.isClosureRequested = false;
  }

  /** The weighings stop. One late center is enough to block. */
  approveClosure(
    { allCentersCompleted }: { allCentersCompleted: boolean },
    { by, at }: Signature,
  ): void {
    this.assertRunning();
    if (!this.isClosureRequested) {
      throw new DomainError('closure-not-requested', 'No closure awaits an approval.');
    }
    if (!allCentersCompleted) {
      throw new DomainError(
        'centers-not-completed',
        'Every participating center must be done before the food drive finishes.',
      );
    }
    this.currentStatus = 'finished';
    this.isClosureRequested = false;
    this.recordClosure({ type: 'closed', by, at });
  }

  /**
   * The administrator corrects a finished food drive, and says why. The centers
   * stay done until they are reopened one by one, so the closure can be approved
   * again at once.
   */
  reopen(reason: Reason, { by, at }: Signature): void {
    if (this.status !== 'finished') {
      throw new DomainError(
        'food-drive-not-finished',
        'Only a finished food drive can be reopened.',
      );
    }
    this.currentStatus = 'correcting';
    this.isClosureRequested = true;
    this.recordClosure({ type: 'reopened', reason: reason.value, by, at });
  }

  assertInPreparation(): void {
    if (this.status !== 'preparation') {
      throw new DomainError(
        'food-drive-not-in-preparation',
        'This is only possible while the food drive is in preparation.',
      );
    }
  }

  /**
   * The entries stay open until the end of the last day, Paris time. A reopened
   * center may still enter a late weighing, as long as the food drive runs. In
   * correction, only reopened centers weigh, whatever the day.
   * @param now the current instant, given by the clock of the use case
   */
  assertAcceptsWeighing({ centerReopened }: { centerReopened: boolean }, now: Date): void {
    this.assertRunning();
    if (!centerReopened && this.hasClosedEntries(now)) {
      throw new DomainError(
        'food-drive-entry-closed',
        'The entries are closed: only a reopened center can weigh.',
      );
    }
  }

  /** After the last day, Paris time, or in correction. */
  hasClosedEntries(now: Date): boolean {
    return this.status === 'correcting' || CalendarDay.inParis(now).isAfter(this.period.end);
  }

  /** A correction is a food drive that runs again. */
  assertRunning(): void {
    if (this.status !== 'running' && this.status !== 'correcting') {
      throw new DomainError(
        'food-drive-not-running',
        'This is only possible while the food drive is running.',
      );
    }
  }

  get closureRequested(): boolean {
    return this.isClosureRequested;
  }

  get status(): FoodDriveStatus {
    return this.currentStatus;
  }

  get name(): FoodDriveName {
    return this.currentName;
  }

  get period(): Period {
    return this.currentPeriod;
  }

  toSnapshot(): FoodDriveSnapshot {
    return {
      id: this.id,
      name: this.name.value,
      startDay: this.period.start.value,
      endDay: this.period.end.value,
      status: this.status,
      ...(this.isClosureRequested && { closureRequested: true }),
      ...(this.closureEvents.length > 0 && { closureHistory: [...this.closureEvents] }),
    };
  }

  /** The year of the campaign: the one of its first day. */
  get year(): number {
    return this.period.start.year;
  }

  private recordClosure(event: ClosureEvent): void {
    this.closureEvents = [...this.closureEvents, Object.freeze(event)];
  }
}

function assertNotInPast(period: Period, now: Date): void {
  if (CalendarDay.inParis(now).isAfter(period.start)) {
    throw new DomainError('food-drive-start-in-past', 'A food drive cannot start in the past.');
  }
}
