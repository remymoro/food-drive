import type { Clock, IdGenerator } from '@food-drive/shared-application';
import { AddStoreDuringFoodDrive } from './add-store-during-food-drive.js';
import { ApproveClosure } from './approve-closure.js';
import { CancelClosureRequest } from './cancel-closure-request.js';
import { CancelWeighing } from './cancel-weighing.js';
import type { CenterProgressRepository } from './center-progress.repository.js';
import { CompleteCenter } from './complete-center.js';
import { CorrectStoreAnswer } from './correct-store-answer.js';
import { CreateFoodDrive } from './create-food-drive.js';
import { DeclareStoreParticipation } from './declare-store-participation.js';
import type { Directory } from './directory.js';
import { EditFoodDrive } from './edit-food-drive.js';
import { EventBus } from './event-bus.js';
import type { FoodDriveTransaction } from './food-drive-transaction.js';
import type { FoodDriveRepository } from './food-drive.repository.js';
import { ForceCenterCompletion } from './force-center-completion.js';
import { ListPendingCenters } from './list-pending-centers.js';
import type { NotificationRepository } from './notification.repository.js';
import { NotifyCentersOfStart } from './notify-centers-of-start.js';
import { ReassignStore } from './reassign-store.js';
import { RecordWeighing } from './record-weighing.js';
import { RemoveStoreDuringFoodDrive } from './remove-store-during-food-drive.js';
import { ReopenCenter } from './reopen-center.js';
import { ReopenFoodDrive } from './reopen-food-drive.js';
import { RequestClosure } from './request-closure.js';
import { StartFoodDrive } from './start-food-drive.js';
import type { StoreListValidationRepository } from './store-list-validation.repository.js';
import type { StoreParticipationRepository } from './store-participation.repository.js';
import { ValidateStoreList } from './validate-store-list.js';
import type { WeighingRepository } from './weighing.repository.js';

export interface Adapters {
  transaction: FoodDriveTransaction;
  drives: FoodDriveRepository;
  stores: StoreParticipationRepository;
  lists: StoreListValidationRepository;
  weighings: WeighingRepository;
  progresses: CenterProgressRepository;
  notifications: NotificationRepository;
  directory: Directory;
  ids: IdGenerator;
  clock: Clock;
}

/** Every use case with its listeners. The program and the tests share it: none is forgotten. */
export function wireApplication({
  transaction,
  drives,
  stores,
  lists,
  weighings,
  progresses,
  notifications,
  directory,
  ids,
  clock,
}: Adapters) {
  const events = new EventBus();
  const requestClosure = new RequestClosure(drives, stores, progresses);
  events.subscribe('food-drive-started', new NotifyCentersOfStart(directory, notifications));
  events.subscribe('center-completed', requestClosure);
  events.subscribe('store-removed', requestClosure);
  events.subscribe('center-reopened', new CancelClosureRequest(drives));

  return {
    events,
    create: new CreateFoodDrive(drives, ids, clock),
    edit: new EditFoodDrive(transaction, drives, clock),
    declare: new DeclareStoreParticipation(transaction, drives, stores, directory, clock),
    validate: new ValidateStoreList(transaction, drives, lists, directory, clock),
    pending: new ListPendingCenters(drives, lists, directory),
    correct: new CorrectStoreAnswer(transaction, drives, stores, directory, clock),
    reassign: new ReassignStore(transaction, drives, stores, directory, clock),
    start: new StartFoodDrive(transaction, drives, stores, clock, events),
    add: new AddStoreDuringFoodDrive(
      transaction,
      drives,
      stores,
      progresses,
      directory,
      clock,
      events,
    ),
    remove: new RemoveStoreDuringFoodDrive(transaction, drives, stores, weighings, clock, events),
    record: new RecordWeighing(
      transaction,
      drives,
      stores,
      weighings,
      progresses,
      directory,
      clock,
    ),
    cancel: new CancelWeighing(transaction, drives, weighings, progresses, clock),
    complete: new CompleteCenter(
      transaction,
      drives,
      stores,
      progresses,
      weighings,
      directory,
      clock,
      events,
    ),
    force: new ForceCenterCompletion(
      transaction,
      drives,
      stores,
      progresses,
      directory,
      clock,
      events,
    ),
    reopenCenter: new ReopenCenter(
      transaction,
      drives,
      stores,
      progresses,
      directory,
      clock,
      events,
    ),
    approve: new ApproveClosure(transaction, drives, stores, progresses, clock),
    reopen: new ReopenFoodDrive(transaction, drives, clock),
  };
}
