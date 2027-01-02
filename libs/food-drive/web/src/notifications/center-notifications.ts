import { DatePipe } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { notificationsSchema, type NotificationView } from '@food-drive/food-drive-contract';
import { firstValueFrom } from 'rxjs';

const SENTENCES: Record<string, (name: string) => string> = {
  'food-drive-started': (name) => `La collecte «\u00a0${name}\u00a0» a démarré.`,
};

/** The notification bell of a center: unread count, messages, and marking one as read. */
@Component({
  selector: 'fd-center-notifications',
  imports: [DatePipe],
  host: { '(document:keydown.escape)': 'closeOnEscape($event)' },
  template: `
    <div class="grid gap-3">
      <div class="flex flex-wrap items-center gap-3">
        <button
          #bell
          class="btn fd-btn"
          [class]="
            unreadCount() > 0
              ? 'border-2 border-primary bg-[#e8f1fa] text-primary hover:bg-blue-100'
              : 'border-slate-300 bg-base-100 text-primary hover:border-primary hover:bg-base-200'
          "
          type="button"
          [attr.aria-expanded]="isOpen()"
          aria-controls="center-notifications-panel"
          (click)="toggle()"
        >
          <svg
            class="h-5 w-5 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 1 0-12 0v3.2a2 2 0 0 1-.6 1.4L4 17h5" />
            <path d="M9 17v1a3 3 0 0 0 6 0v-1" />
          </svg>
          <span>Notifications</span>
          @if (unreadCount() > 0) {
            <span class="fd-num rounded-full bg-primary px-2.5 py-0.5 text-sm font-extrabold text-primary-content">
              {{ unreadCount() }} {{ unreadCount() === 1 ? 'non lue' : 'non lues' }}
            </span>
          }
        </button>
      </div>

      @if (isOpen()) {
        <section
          id="center-notifications-panel"
          class="fd-card grid gap-4 p-4 sm:p-5"
          aria-labelledby="center-notifications-title"
        >
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-base-300 pb-3">
            <h2
              id="center-notifications-title"
              tabindex="-1"
              class="text-xl font-extrabold text-base-content"
            >
              Notifications
            </h2>
            <div class="flex flex-wrap gap-2">
              <button
                class="btn fd-btn border-slate-300 bg-base-100 text-primary hover:border-primary hover:bg-base-200"
                type="button"
                (click)="reload()"
              >
                Actualiser les notifications
              </button>
              <button
                class="btn fd-btn border-slate-300 bg-base-100 text-base-content hover:bg-base-200"
                type="button"
                (click)="close()"
              >
                Fermer
              </button>
            </div>
          </div>

          @if (markError(); as message) {
            <p class="fd-alert-error flex items-start gap-2 text-base" role="alert">
              <span aria-hidden="true">!</span>
              <span>{{ message }}</span>
            </p>
          }

          @if (items() === undefined && notifications.isLoading()) {
            <p class="text-base font-semibold text-slate-700" role="status">
              Chargement des notifications…
            </p>
          } @else if (notifications.error()) {
            <div class="fd-alert-error grid gap-3 sm:flex sm:items-center sm:justify-between" role="alert">
              <p>Impossible de charger les notifications.</p>
              <button
                class="btn fd-btn border-error bg-base-100 text-error hover:bg-red-100"
                type="button"
                (click)="retry()"
              >
                Réessayer les notifications
              </button>
            </div>
          } @else if (items(); as list) {
            @if (list.length === 0) {
              <p class="text-base text-slate-700">Aucune notification pour le moment.</p>
            } @else {
              <ul class="grid gap-3">
                @for (item of list; track item.id) {
                  <li
                    class="grid gap-3 rounded-xl border p-4 sm:flex sm:items-center sm:justify-between"
                    [class]="
                      isRead(item)
                        ? 'border-base-300 bg-base-100'
                        : 'border-2 border-primary bg-[#e8f1fa]'
                    "
                  >
                    <div class="grid min-w-0 gap-1">
                      <div class="flex flex-wrap items-center gap-2">
                        @if (isRead(item)) {
                          <span class="fd-badge fd-badge-neutral">
                            <span aria-hidden="true">✓</span>
                            <span>Lue</span>
                          </span>
                        } @else {
                          <span class="fd-badge fd-badge-run">
                            <span aria-hidden="true">●</span>
                            <span>Non lue</span>
                          </span>
                        }
                        <span class="fd-num text-sm text-slate-700">
                          Reçue le {{ item.at | date: 'dd/MM/yyyy HH:mm' }}
                        </span>
                      </div>
                      <p class="max-w-full min-w-0 [overflow-wrap:anywhere] text-lg font-bold text-base-content">
                        {{ sentenceFor(item) }}
                      </p>
                    </div>

                    <div class="flex flex-wrap items-center gap-3">
                      <button
                        class="btn btn-primary fd-btn"
                        type="button"
                        (click)="openFoodDrive(item)"
                      >
                        Ouvrir la collecte
                      </button>
                      @if (!isRead(item)) {
                        <button
                          class="btn fd-btn border-slate-300 bg-base-100 text-primary hover:border-primary hover:bg-base-200 aria-disabled:opacity-60"
                          type="button"
                          [attr.aria-disabled]="isMarking(item.id) || null"
                          (click)="markAsRead(item.id)"
                        >
                          {{ isMarking(item.id) ? 'Enregistrement…' : 'Marquer comme lue' }}
                        </button>
                      }
                    </div>
                  </li>
                }
              </ul>
            }
          }
        </section>
      }
    </div>
  `,
})
export class CenterNotifications {
  readonly foodDriveSelected = output<string>();

  protected readonly notifications = httpResource(
    () => ({ url: '/api/notifications', timeout: 15_000 }),
    { parse: notificationsSchema.parse },
  );
  protected readonly isOpen = signal(false);
  protected readonly markError = signal<string | undefined>(undefined);

  private readonly http = inject(HttpClient);
  private readonly injector = inject(Injector);
  private readonly element = inject(ElementRef<HTMLElement>);
  private readonly bell = viewChild<ElementRef<HTMLButtonElement>>('bell');
  private readonly markingIds = signal<readonly string[]>([]);
  private readonly locallyReadIds = signal<readonly string[]>([]);
  private lastKnown: readonly NotificationView[] | undefined;

  /** Keeps the list visible during reloads so buttons and focus do not flicker. */
  protected readonly items = computed(() => {
    if (this.notifications.hasValue()) {
      this.lastKnown = this.notifications.value();
    }
    return this.lastKnown;
  });

  protected readonly unreadCount = computed(() => {
    const list = this.items();
    if (!list) {
      return 0;
    }
    return list.filter((item) => !this.isRead(item)).length;
  });

  reload(): void {
    this.markError.set(undefined);
    this.notifications.reload();
  }

  protected toggle(): void {
    if (this.isOpen()) {
      this.close();
      return;
    }
    this.markError.set(undefined);
    this.isOpen.set(true);
    this.notifications.reload();
    afterNextRender(
      () => document.getElementById('center-notifications-title')?.focus(),
      { injector: this.injector },
    );
  }

  protected close(): void {
    if (!this.isOpen()) {
      return;
    }
    this.isOpen.set(false);
    afterNextRender(() => this.bell()?.nativeElement.focus(), { injector: this.injector });
  }

  protected retry(): void {
    this.reload();
    afterNextRender(
      () => document.getElementById('center-notifications-title')?.focus(),
      { injector: this.injector },
    );
  }

  protected closeOnEscape(event: Event): void {
    if (!this.isOpen()) {
      return;
    }
    const active = document.activeElement;
    if (!active || active === document.body || this.element.nativeElement.contains(active)) {
      event.preventDefault();
      this.close();
    }
  }

  protected isRead(item: NotificationView): boolean {
    return item.readAt !== undefined || this.locallyReadIds().includes(item.id);
  }

  protected isMarking(id: string): boolean {
    return this.markingIds().includes(id);
  }

  protected sentenceFor(item: NotificationView): string {
    const format = SENTENCES[item.type];
    return format ? format(item.foodDriveName) : `Nouvelle information pour «\u00a0${item.foodDriveName}\u00a0».`;
  }

  protected openFoodDrive(item: NotificationView): void {
    this.isOpen.set(false);
    if (!this.isRead(item)) {
      void this.markAsRead(item.id);
    }
    this.foodDriveSelected.emit(item.foodDriveId);
  }

  protected async markAsRead(id: string): Promise<void> {
    if (this.isMarking(id)) {
      return;
    }
    this.markError.set(undefined);
    this.markingIds.update((current) => [...current, id]);
    try {
      await firstValueFrom(
        this.http.post(`/api/notifications/${encodeURIComponent(id)}/read`, {}),
      );
      this.locallyReadIds.update((current) =>
        current.includes(id) ? current : [...current, id],
      );
      this.notifications.reload();
    } catch {
      this.markError.set('Impossible d’enregistrer la lecture de cette notification. Réessayez.');
    } finally {
      this.markingIds.update((current) => current.filter((item) => item !== id));
    }
  }
}
