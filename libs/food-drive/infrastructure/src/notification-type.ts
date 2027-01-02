/** An enum of the database has no hyphen. Both directions, side by side. */
export const COLUMN_TYPE = {
  'food-drive-started': 'food_drive_started',
  'store-list-awaited': 'store_list_awaited',
} as const;
export const NOTIFICATION_TYPE = {
  food_drive_started: 'food-drive-started',
  store_list_awaited: 'store-list-awaited',
} as const;
