import type { FoodDriveView } from '@food-drive/food-drive-contract';

type Status = FoodDriveView['status'];

export const FOOD_DRIVE_STATUS_LABEL: Record<Status, string> = {
  preparation: 'En préparation',
  running: 'En cours',
  finished: 'Terminée',
  correcting: 'En correction',
};

export const FOOD_DRIVE_STATUS_BADGE: Record<Status, string> = {
  preparation: 'fd-badge fd-badge-neutral',
  running: 'fd-badge fd-badge-run',
  finished: 'fd-badge fd-badge-ok',
  correcting: 'fd-badge fd-badge-warn',
};

export const FOOD_DRIVE_STATUS_SYMBOL: Record<Status, string> = {
  preparation: '•',
  running: '▶',
  finished: '✓',
  correcting: '!',
};
