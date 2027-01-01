import { Component, input } from '@angular/core';
import type { StoreView } from '@food-drive/food-drive-contract';
import { formatAddress } from './merge-stores.js';

/** Reusable presentation of a store's name and address across screens. */
@Component({
  selector: 'fd-store-identity',
  template: `
    <div class="grid gap-1">
      <div class="flex flex-wrap items-baseline gap-x-2">
        <strong class="text-lg font-extrabold text-base-content">{{ name() }}</strong>
        @if (centerName(); as center) {
          <span class="text-sm font-semibold text-primary">{{ center }}</span>
        }
      </div>
      <p class="text-base text-slate-700">{{ formatAddress(address()) }}</p>
    </div>
  `,
})
export class StoreIdentity {
  readonly name = input.required<string>();
  readonly address = input.required<StoreView['address']>();
  readonly centerName = input<string>();

  protected readonly formatAddress = formatAddress;
}
