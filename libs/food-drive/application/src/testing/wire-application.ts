import type { Clock } from '@food-drive/shared-application';
import {
  AddStoreDuringFoodDrive,
  ApproveClosure,
  CancelClosureRequest,
  CancelWeighing,
  type CenterProgressRepository,
  CompleteCenter,
  CorrectStoreAnswer,
  CreateFoodDrive,
  DeclareStoreParticipation,
  type Directory,
  EditFoodDrive,
  ForceCenterCompletion,
  type FoodDriveRepository,
  type FoodDriveTransaction,
  type IdGenerator,
  ListPendingCenters,
  type NotificationRepository,
  NotifyCentersOfStart,
  ReassignStore,
  RecordWeighing,
  RemoveStoreDuringFoodDrive,
  ReopenCenter,
  ReopenFoodDrive,
  RequestClosure,
  StartFoodDrive,
  type StoreListValidationRepository,
  type StoreParticipationRepository,
  ValidateStoreList,
  type WeighingRepository,
} from '../index.js';
import { InMemoryEventBus } from './in-memory-event-bus.js';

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

/** Every use case, wired together as the application will do. */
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
  const events = new InMemoryEventBus();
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
