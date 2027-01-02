import type { Clock, IdGenerator } from '@food-drive/shared-application';
import { AddStoreDuringFoodDrive } from './participation/add-store-during-food-drive.js';
import { ApproveClosure } from './closing/approve-closure.js';
import { CancelClosureRequest } from './closing/cancel-closure-request.js';
import { CancelWeighing } from './weighing/cancel-weighing.js';
import type { CenterProgressRepository } from './ports/center-progress.repository.js';
import { CompleteCenter } from './closing/complete-center.js';
import { CorrectStoreAnswer } from './participation/correct-store-answer.js';
import { CreateFoodDrive } from './preparation/create-food-drive.js';
import { DeclareStoreParticipation } from './participation/declare-store-participation.js';
import type { Directory } from './ports/directory.js';
import { EditFoodDrive } from './preparation/edit-food-drive.js';
import { EventBus } from './event-bus.js';
import type { FoodDriveTransaction } from './ports/food-drive-transaction.js';
import type { FoodDriveCatalogRepository } from './ports/food-drive-catalog.repository.js';
import type { FoodDriveRepository } from './ports/food-drive.repository.js';
import { ForceCenterCompletion } from './closing/force-center-completion.js';
import { ListPossibleActions } from './list-possible-actions.js';
import { ListPendingCenters } from './participation/list-pending-centers.js';
import { MarkNotificationRead } from './mark-notification-read.js';
import type { NotificationRepository } from './ports/notification.repository.js';
import { NotifyCentersOfStart } from './preparation/notify-centers-of-start.js';
import { ReassignStore } from './participation/reassign-store.js';
import { RecordWeighing } from './weighing/record-weighing.js';
import { RemindCenter } from './participation/remind-center.js';
import { RemoveStoreDuringFoodDrive } from './participation/remove-store-during-food-drive.js';
import { ReopenCenter } from './closing/reopen-center.js';
import { ReopenFoodDrive } from './closing/reopen-food-drive.js';
import { RequestClosure } from './closing/request-closure.js';
import { ListProductsBeforeStart } from './preparation/list-products-before-start.js';
import { StartFoodDrive } from './preparation/start-food-drive.js';
import type { StoreListValidationRepository } from './ports/store-list-validation.repository.js';
import type { StoreParticipationRepository } from './ports/store-participation.repository.js';
import { ValidateStoreList } from './participation/validate-store-list.js';
import type { WeighingRepository } from './ports/weighing.repository.js';

export interface Adapters {
  transaction: FoodDriveTransaction;
  drives: FoodDriveRepository;
  stores: StoreParticipationRepository;
  lists: StoreListValidationRepository;
  catalogs: FoodDriveCatalogRepository;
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
  catalogs,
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
    declare: new DeclareStoreParticipation(transaction, drives, stores, lists, directory, clock),
    validate: new ValidateStoreList(transaction, drives, stores, lists, directory, clock),
    possible: new ListPossibleActions(
      drives,
      stores,
      lists,
      progresses,
      notifications,
      directory,
      clock,
    ),
    remind: new RemindCenter(transaction, drives, lists, notifications, directory, clock),
    pending: new ListPendingCenters(drives, lists, directory),
    correct: new CorrectStoreAnswer(transaction, drives, stores, directory, clock),
    reassign: new ReassignStore(
      transaction,
      drives,
      stores,
      lists,
      notifications,
      directory,
      clock,
    ),
    productsBeforeStart: new ListProductsBeforeStart(drives, directory),
    start: new StartFoodDrive(transaction, drives, stores, catalogs, directory, clock, events),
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
      catalogs,
      clock,
    ),
    cancel: new CancelWeighing(transaction, drives, weighings, progresses, clock),
    complete: new CompleteCenter(
      transaction,
      drives,
      stores,
      progresses,
      weighings,
      clock,
      events,
    ),
    force: new ForceCenterCompletion(
      transaction,
      drives,
      stores,
      progresses,
      clock,
      events,
    ),
    reopenCenter: new ReopenCenter(
      transaction,
      drives,
      stores,
      progresses,
      clock,
      events,
    ),
    approve: new ApproveClosure(transaction, drives, stores, progresses, directory, clock),
    markRead: new MarkNotificationRead(notifications, clock),
    reopen: new ReopenFoodDrive(transaction, drives, clock),
  };
}
