import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CenterNotifications } from './center-notifications.js';

let api: HttpTestingController;
let fixture: ComponentFixture<CenterNotifications>;
let page: HTMLElement;

const started = {
  id: '10',
  type: 'food-drive-started',
  foodDriveId: 'drive-1',
  foodDriveName: 'Collecte 2027',
  at: '2027-10-01T08:00:00.000Z',
};

const tick = async () => {
  await new Promise((resolve) => setTimeout(resolve));
  fixture.detectChanges();
};
const button = (text: string) =>
  [...page.querySelectorAll('button')].find((b) => b.textContent?.includes(text));
const answer = async (url: string, body: object | null, status = 200) => {
  api.expectOne(url).flush(body, { status, statusText: 'test' });
  await tick();
};

beforeEach(async () => {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  api = TestBed.inject(HttpTestingController);
  fixture = TestBed.createComponent(CenterNotifications);
  page = fixture.nativeElement;
  document.body.append(page);
  fixture.detectChanges();
  await tick();
});

afterEach(() => {
  try {
    api.verify();
  } finally {
    page.remove();
    TestBed.resetTestingModule();
  }
});

describe('CenterNotifications', () => {
  it('shows the unread count on the bell, lists messages, and marks one as read once per click', async () => {
    await answer('/api/notifications', [
      started,
      {
        ...started,
        id: '9',
        foodDriveId: 'drive-0',
        foodDriveName: 'Collecte 2026',
        readAt: '2026-10-01T09:00:00.000Z',
      },
    ]);

    const bell = button('Notifications')!;
    expect(bell.textContent).toContain('1 non lue');
    expect(bell.getAttribute('aria-expanded')).toBe('false');

    bell.click();
    await tick();
    await answer('/api/notifications', [
      started,
      {
        ...started,
        id: '9',
        foodDriveId: 'drive-0',
        foodDriveName: 'Collecte 2026',
        readAt: '2026-10-01T09:00:00.000Z',
      },
    ]);

    expect(bell.getAttribute('aria-expanded')).toBe('true');
    expect(page.textContent).toContain('La collecte «\u00a0Collecte 2027\u00a0» a démarré.');
    expect(page.textContent).toContain('Collecte 2026');

    const markBtn = button('Marquer comme lue')!;
    markBtn.click();
    markBtn.click();
    await tick();

    const post = api.expectOne('/api/notifications/10/read');
    expect(post.request.method).toBe('POST');
    post.flush(null, { status: 204, statusText: 'ok' });
    await tick();

    await answer('/api/notifications', [
      { ...started, readAt: '2027-10-01T10:00:00.000Z' },
      {
        ...started,
        id: '9',
        foodDriveId: 'drive-0',
        foodDriveName: 'Collecte 2026',
        readAt: '2026-10-01T09:00:00.000Z',
      },
    ]);

    expect(bell.textContent).not.toContain('non lue');
    expect(button('Marquer comme lue')).toBeUndefined();
  });

  it('opens the selected food drive, marks an unread notification as read, and closes on Escape', async () => {
    const selected: string[] = [];
    fixture.componentInstance.foodDriveSelected.subscribe((id) => selected.push(id));
    await answer('/api/notifications', [started]);

    const bell = button('Notifications')!;
    bell.click();
    await tick();
    await answer('/api/notifications', [started]);

    const heading = page.querySelector('#center-notifications-title') as HTMLElement;
    expect(document.activeElement).toBe(heading);

    heading.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await tick();
    expect(bell.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(bell);

    bell.click();
    await tick();
    await answer('/api/notifications', [started]);

    button('Ouvrir la collecte')!.click();
    await tick();

    expect(selected).toEqual(['drive-1']);
    expect(bell.getAttribute('aria-expanded')).toBe('false');
    api.expectOne('/api/notifications/10/read').flush(null, { status: 204, statusText: 'ok' });
    await tick();
    await answer('/api/notifications', [{ ...started, readAt: '2027-10-01T10:00:00.000Z' }]);
  });

  it('explains read and write failures and recovers on retry', async () => {
    await answer('/api/notifications', [], 503);

    button('Notifications')!.click();
    await tick();
    await answer('/api/notifications', [], 503);

    expect(page.textContent).toContain('Impossible de charger les notifications.');

    const retry = button('Réessayer les notifications')!;
    retry.focus();
    retry.click();
    await tick();
    await answer('/api/notifications', [started]);

    expect(page.textContent).toContain('Collecte 2027');
    expect(document.activeElement).toBe(page.querySelector('#center-notifications-title'));

    button('Marquer comme lue')!.click();
    await tick();
    api
      .expectOne('/api/notifications/10/read')
      .flush(null, { status: 503, statusText: 'unavailable' });
    await tick();

    expect(page.textContent).toContain('Impossible d’enregistrer la lecture de cette notification.');
    expect(button('Notifications')!.textContent).toContain('1 non lue');

    button('Réessayer la lecture')!.click();
    await tick();
    api.expectOne('/api/notifications/10/read').flush(null, { status: 204, statusText: 'ok' });
    await tick();
    await answer('/api/notifications', [{ ...started, readAt: '2027-10-01T10:00:00.000Z' }]);
    expect(button('Réessayer la lecture')).toBeUndefined();
    expect(button('Notifications')!.textContent).not.toContain('non lue');
  });

  it('keeps the marking error visible after navigating from the closed panel', async () => {
    await answer('/api/notifications', [started]);
    button('Notifications')!.click();
    await tick();
    await answer('/api/notifications', [started]);
    button('Ouvrir la collecte')!.click();
    await tick();
    api.expectOne('/api/notifications/10/read').flush(null, { status: 503, statusText: 'unavailable' });
    await tick();
    expect(page.querySelector('#center-notifications-panel')).toBeNull();
    expect(page.textContent).toContain('Impossible d’enregistrer la lecture de cette notification.');
    button('Réessayer la lecture')!.click();
    await tick();
    api.expectOne('/api/notifications/10/read').flush(null, { status: 204, statusText: 'ok' });
    await tick();
    await answer('/api/notifications', [{ ...started, readAt: '2027-10-01T10:00:00.000Z' }]);
    expect(button('Réessayer la lecture')).toBeUndefined();
    expect(button('Notifications')!.textContent).not.toContain('non lue');
  });

  it('renders an empty message and supports unknown future notification types', async () => {
    await answer('/api/notifications', []);

    button('Notifications')!.click();
    await tick();
    await answer('/api/notifications', []);
    expect(page.textContent).toContain('Aucune notification pour le moment.');

    button('Actualiser les notifications')!.click();
    await tick();
    await answer('/api/notifications', [{ ...started, type: 'future-kind' }]);
    expect(page.textContent).toContain('Nouvelle information pour «\u00a0Collecte 2027\u00a0».');
  });

  it('says what to do when the administrator awaits the list of stores', async () => {
    await answer('/api/notifications', []);
    button('Notifications')!.click();
    await tick();
    await answer('/api/notifications', [{ ...started, type: 'store-list-awaited' }]);

    expect(page.textContent).toContain(
      'Votre liste de magasins est attendue pour «\u00a0Collecte 2027\u00a0».',
    );
  });

  it('names the store that the center receives, or no longer has', async () => {
    await answer('/api/notifications', []);
    button('Notifications')!.click();
    await tick();
    await answer('/api/notifications', [
      { ...started, type: 'store-received', storeName: 'Halle' },
      { ...started, id: '11', type: 'store-handed-over', storeName: 'Marché' },
    ]);

    expect(page.textContent).toContain('Le magasin «\u00a0Halle\u00a0» vous est confié');
    expect(page.textContent).toContain('Le magasin «\u00a0Marché\u00a0» est confié à un autre centre');
  });
});
