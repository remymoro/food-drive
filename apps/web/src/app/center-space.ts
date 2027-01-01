import { Component } from '@angular/core';
import { SpaceHeader } from '@food-drive/identity-web';

@Component({
  selector: 'fd-center-space',
  imports: [SpaceHeader],
  template: `
    <fd-space-header />
    <main class="p-4">
      <h1 class="text-3xl font-bold text-primary">Mon centre</h1>
    </main>
  `,
})
export class CenterSpace {}
