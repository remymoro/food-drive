import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/** The whole site. Its screens are in routes.ts. */
@Component({
  selector: 'fd-root',
  imports: [RouterOutlet],
  template: '<router-outlet />',
})
export class App {}
