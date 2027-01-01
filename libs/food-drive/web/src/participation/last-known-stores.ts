import type { HttpResourceRef } from '@angular/common/http';
import { linkedSignal, type Signal } from '@angular/core';
import type { StoreView, UnansweredStoreView } from '@food-drive/food-drive-contract';
import { mergeStores, type ParticipatingStoreRow } from './merge-stores.js';

/**
 * The stores of a food drive, absent until both reads have arrived. A refresh keeps the last
 * complete list on the screen, but never the one of another food drive.
 */
export function lastKnownStores(
  foodDriveId: Signal<string | undefined>,
  stores: HttpResourceRef<StoreView[] | undefined>,
  unanswered: HttpResourceRef<UnansweredStoreView[] | undefined>,
): Signal<ParticipatingStoreRow[] | undefined> {
  return linkedSignal<
    { id: string | undefined; rows: ParticipatingStoreRow[] | undefined },
    ParticipatingStoreRow[] | undefined
  >({
    source: () => ({
      id: foodDriveId(),
      rows:
        !stores.isLoading() && !unanswered.isLoading() && stores.hasValue() && unanswered.hasValue()
          ? mergeStores(stores.value(), unanswered.value())
          : undefined,
    }),
    computation: (source, previous) =>
      source.rows ?? (source.id === previous?.source.id ? previous?.value : undefined),
  });
}
