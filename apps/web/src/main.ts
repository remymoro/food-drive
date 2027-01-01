import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { guardSession } from '@food-drive/identity-web';
import { App } from './app/app.js';
import { routes } from './app/routes.js';

await bootstrapApplication(App, {
  providers: [provideHttpClient(withInterceptors([guardSession])), provideRouter(routes)],
});
