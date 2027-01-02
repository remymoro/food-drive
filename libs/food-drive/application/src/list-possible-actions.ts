import {
  CenterProgress,
  FoodDrive,
  FoodDriveCatalog,
  Reason,
  Signature,
} from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
import { DomainError } from '@food-drive/shared-domain';
import { allCentersCompleted } from './closing/all-centers-completed.js';
import { getFoodDrive } from './get-food-drive.js';
import { participatingCenterIds } from './participation/participating-center.js';
import { assertEveryStoreAnswered, silentStoreIds } from './participation/store-list.js';
import type { CenterProgressRepository } from './ports/center-progress.repository.js';
import type { Directory } from './ports/directory.js';
import type { FoodDriveRepository } from './ports/food-drive.repository.js';
import type { NotificationRepository } from './ports/notification.repository.js';
import type { StoreListValidationRepository } from './ports/store-list-validation.repository.js';
import type { StoreParticipationRepository } from './ports/store-participation.repository.js';
import type { Viewer } from './viewer.js';

/**
 * What the administrator does to the whole food drive. For a store, it says that this is the
 * right moment: one store may still be refused, for a reason of its own.
 */
export type FoodDriveAction =
  | 'edit'
  | 'correct-store-answer'
  | 'reassign-store'
  | 'start'
  | 'add-store'
  | 'remove-store'
  | 'approve-closure'
  | 'reopen';

/** What is done for one center: by itself, or by the administrator. */
export type CenterAction =
  | 'answer-for-store'
  | 'validate-store-list'
  | 'remind'
  | 'weigh'
  | 'cancel-weighing'
  | 'complete'
  | 'force-completion'
  | 'reopen';

export interface PossibleActions {
  foodDrive: FoodDriveAction[];
  /**
   * Why a food drive in preparation cannot start yet: the code that the start would answer. For
   * the administrator only. When there are several reasons, it is the first one.
   */
  startRefusal?: string;
  centers: { id: string; actions: CenterAction[] }[];
}

/**
 * Tells the screens which buttons to show. It opens nothing: the action itself is checked
 * again when it arrives, since everything may have changed in between.
 */
export class ListPossibleActions {
  constructor(
    private readonly foodDrives: FoodDriveRepository,
    private readonly participations: StoreParticipationRepository,
    private readonly validations: StoreListValidationRepository,
    private readonly progresses: CenterProgressRepository,
    private readonly notifications: NotificationRepository,
    private readonly directory: Directory,
    private readonly clock: Clock,
  ) {}

  /** The administrator sees every center, a center only sees itself. */
  async execute(viewer: Viewer, foodDriveId: string): Promise<PossibleActions> {
    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    const now = this.clock.now();
    const active = await this.directory.centerIds();
    const participating = await participatingCenterIds(this.participations, foodDriveId);
    if (viewer.role === 'center') {
      const id = viewer.centerId;
      const takesPart = participating.includes(id);
      return {
        foodDrive: [],
        centers: [
          {
            id,
            actions: [
              ...(active.includes(id) ? await this.beforeTheStart(foodDrive, id) : []),
              ...(takesPart ? await this.byTheCenter(foodDrive, id, now) : []),
            ],
          },
        ],
      };
    }
    // A center that left the directory since is still here: its weighings may be corrected.
    const centers = [...new Set([...active, ...participating])].map(async (id) => ({
      id,
      actions: [
        ...(active.includes(id) ? await this.onTheList(foodDrive, id) : []),
        ...(participating.includes(id) ? await this.onTheCenter(foodDrive, id, now) : []),
      ],
    }));
    return {
      ...(await this.onTheFoodDrive(foodDrive, now)),
      centers: await Promise.all(centers),
    };
  }

  private async onTheFoodDrive(
    foodDrive: FoodDrive,
    now: Date,
  ): Promise<Omit<PossibleActions, 'centers'>> {
    const stores = await this.participations.findByFoodDrive(foodDrive.id);
    const hasParticipatingStore = stores.some(({ status }) => status === 'participates');
    const products = await this.directory.products();
    const isReady = await allCentersCompleted(this.participations, this.progresses, foodDrive.id);
    const copy = () => FoodDrive.restore(foodDrive.toSnapshot());
    const start = () => {
      copy().start({ hasParticipatingStore }, now);
      FoodDriveCatalog.freeze({ foodDriveId: foodDrive.id, products }, now);
    };
    const startRefusal = foodDrive.status === 'preparation' ? refusalOf(start) : undefined;
    const actions = possible<FoodDriveAction>({
      edit: () => foodDrive.assertInPreparation(),
      'correct-store-answer': () => foodDrive.assertInPreparation(),
      'reassign-store': () => foodDrive.assertInPreparation(),
      start,
      'add-store': () => foodDrive.assertRunning(),
      'remove-store': () => foodDrive.assertRunning(),
      'approve-closure': () =>
        copy().approveClosure({ allCentersCompleted: isReady }, trial(now)),
      reopen: () => copy().reopen(TRIAL_REASON, trial(now)),
    });
    return { foodDrive: actions, ...(startRefusal !== undefined && { startRefusal }) };
  }

  private async beforeTheStart(foodDrive: FoodDrive, centerId: string): Promise<CenterAction[]> {
    const validations = await this.validations.findByFoodDrive(foodDrive.id);
    if (validations.some((validation) => validation.centerId === centerId)) {
      return [];
    }
    const silent = await silentStoreIds(
      this.directory,
      this.participations,
      foodDrive.id,
      centerId,
    );
    return possible({
      'answer-for-store': () => foodDrive.assertInPreparation(),
      'validate-store-list': () => {
        foodDrive.assertInPreparation();
        assertEveryStoreAnswered(silent);
      },
    });
  }

  /** The administrator answers store by store, by correcting. */
  private async onTheList(foodDrive: FoodDrive, centerId: string): Promise<CenterAction[]> {
    const ofTheCenter = await this.beforeTheStart(foodDrive, centerId);
    // Nothing is left to do on a closed list.
    if (!ofTheCenter.includes('answer-for-store')) {
      return [];
    }
    const validate = ofTheCenter.filter((action) => action === 'validate-store-list');
    const awaited = { foodDriveId: foodDrive.id, centerId, type: 'store-list-awaited' } as const;
    return (await this.notifications.hasUnread(awaited)) ? validate : [...validate, 'remind'];
  }

  private async byTheCenter(
    foodDrive: FoodDrive,
    centerId: string,
    now: Date,
  ): Promise<CenterAction[]> {
    const progress = await this.progressOf(foodDrive, centerId);
    const weigh = () => assertEntriesOpen(foodDrive, progress(), now);
    return possible({
      weigh,
      'cancel-weighing': weigh,
      complete: () => {
        foodDrive.assertRunning();
        progress().complete({ hasWeighed: false, reason: TRIAL_REASON }, trial(now));
      },
    });
  }

  private async onTheCenter(
    foodDrive: FoodDrive,
    centerId: string,
    now: Date,
  ): Promise<CenterAction[]> {
    const progress = await this.progressOf(foodDrive, centerId);
    return possible({
      'cancel-weighing': () => assertEntriesOpen(foodDrive, progress(), now),
      'force-completion': () => {
        foodDrive.assertRunning();
        progress().forceCompletion(trial(now));
      },
      reopen: () => {
        foodDrive.assertRunning();
        const entriesClosed = foodDrive.hasClosedEntries(now);
        progress().reopen({ entriesClosed }, TRIAL_REASON, trial(now));
      },
    });
  }

  /** @returns gives a new copy each time: one trial never changes the next one */
  private async progressOf(
    { id }: FoodDrive,
    centerId: string,
  ): Promise<() => CenterProgress> {
    const saved =
      (await this.progresses.find(id, centerId)) ?? CenterProgress.open(id, centerId);
    return () => CenterProgress.restore(saved.toSnapshot());
  }
}

/** A reason and a name for the trials below. Nothing of a trial is ever saved. */
const TRIAL_REASON = Reason.create('trial');
const trial = (now: Date) => Signature.create('trial', now);

function assertEntriesOpen(foodDrive: FoodDrive, progress: CenterProgress, now: Date): void {
  foodDrive.assertAcceptsWeighing({ centerReopened: progress.isReopened }, now);
  progress.assertCanWeigh();
}

/**
 * Each rule is asked by trying it on a copy: no second version of the rules can drift away
 * from the real ones.
 * @returns the names of the trials that no rule refuses
 */
function possible<Action extends string>(trials: Partial<Record<Action, () => void>>): Action[] {
  return (Object.keys(trials) as Action[]).filter((action) => {
    const trial = trials[action];
    return trial !== undefined && refusalOf(trial) === undefined;
  });
}

/** @returns the code of the rule that says no, or nothing when they all agree */
function refusalOf(trial: () => void): string | undefined {
  try {
    trial();
    return undefined;
  } catch (error) {
    if (error instanceof DomainError) {
      return error.code;
    }
    throw error;
  }
}
