import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { By } from '@angular/platform-browser';
import { CenterFoodDrives } from '@food-drive/food-drive-web';
import { CurrentSession } from '@food-drive/identity-web';
import { describe, expect, it, vi } from 'vitest';
import { CenterSpace } from './center-space.js';

describe('CenterSpace notifications', () => {
  it('shows the notification bell, navigates to the chosen food drive, and hides the bell while weighing', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: CurrentSession,
          useValue: {
            account: () => ({ accountId: 'account-1', login: 'agen', role: 'center', centerId: 'north' }),
          },
        },
      ],
    });

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(CenterSpace);
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();

    const api = TestBed.inject(HttpTestingController);
    api.expectOne('/api/notifications').flush([
      {
        id: '1',
        type: 'food-drive-started',
        foodDriveId: 'drive-2027',
        foodDriveName: 'Collecte 2027',
        at: '2027-10-01T08:00:00.000Z',
      },
    ]);
    api.expectOne('/api/food-drives').flush([
      {
        id: 'drive-2027',
        name: 'Collecte 2027',
        startDay: '2027-10-01',
        endDay: '2027-10-03',
        status: 'running',
        closureRequested: false,
      },
    ]);
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const bell = [...root.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Notifications'),
    )!;
    expect(bell.textContent).toContain('1 non lue');

    bell.click();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    api.expectOne('/api/notifications').flush([
      {
        id: '1',
        type: 'food-drive-started',
        foodDriveId: 'drive-2027',
        foodDriveName: 'Collecte 2027',
        at: '2027-10-01T08:00:00.000Z',
      },
    ]);
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();

    const openDrive = [...root.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Ouvrir la collecte'),
    )!;
    openDrive.click();
    await new Promise((resolve) => setTimeout(resolve));

    expect(navigate).toHaveBeenCalledWith(['/centre/collectes', 'drive-2027']);
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve));
    api.expectOne('/api/food-drives').flush([
      {
        id: 'drive-2027',
        name: 'Collecte 2027',
        startDay: '2027-10-01',
        endDay: '2027-10-03',
        status: 'running',
        closureRequested: false,
      },
    ]);
    api.expectOne('/api/notifications/1/read').flush(null, { status: 204, statusText: 'ok' });
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    api.expectOne('/api/notifications').flush([
      {
        id: '1',
        type: 'food-drive-started',
        foodDriveId: 'drive-2027',
        foodDriveName: 'Collecte 2027',
        at: '2027-10-01T08:00:00.000Z',
        readAt: '2027-10-01T08:05:00.000Z',
      },
    ]);
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    expect(bell.textContent).not.toContain('non lue');

    const drives = fixture.debugElement.query(By.directive(CenterFoodDrives))
      .componentInstance as CenterFoodDrives;
    drives.weighingActive.emit(true);
    fixture.detectChanges();
    expect(
      [...root.querySelectorAll('button')].find((b) => b.textContent?.includes('Notifications')),
    ).toBeUndefined();

    api.verify();
  });
});
