import { describe, expect, it } from 'vitest';
import { foodDrivesSchema, possibleActionsSchema, centersSchema, storeListsSchema, createdFoodDriveSchema } from './index.js';

const drive = { id: 'drive', name: 'Autumn', startDay: '2027-10-01', endDay: '2027-10-03', status: 'preparation', closureRequested: false };

describe('the administrator reads the API', () => {
  it('accepts every food drive status and an empty list', () => {
    expect(foodDrivesSchema.parse([])).toEqual([]);
    for (const status of ['preparation', 'running', 'finished', 'correcting']) {
      expect(foodDrivesSchema.parse([{ ...drive, status }])[0].status).toBe(status);
    }
  });
  it.each([{ ...drive, id: '' }, { ...drive, startDay: '2027-02-30' }, { ...drive, status: 'unknown' }, { ...drive, closureRequested: 'false' }])('refuses malformed food drive %j', (body) => {
    expect(foodDrivesSchema.safeParse([body]).success).toBe(false);
  });
  it('accepts new API actions without inventing any', () => {
    const body = { foodDrive: ['edit', 'future-action'], centers: [{ id: 'north', actions: [] }] };
    expect(possibleActionsSchema.parse(body)).toEqual(body);
    expect(possibleActionsSchema.safeParse({ foodDrive: ['edit'] }).success).toBe(false);
  });
  it('checks center progress and store list validation', () => {
    expect(centersSchema.parse([{ id: 'north', name: 'North', completed: true, weighings: 0, kilograms: 0, history: [{ type: 'completed', at: '2027-10-03T12:00:00Z', reason: 'No delivery' }] }])).toHaveLength(1);
    expect(centersSchema.safeParse([{ id: 'north', completed: false, kilograms: -1 }]).success).toBe(false);
    expect(storeListsSchema.parse([{ centerId: 'north', name: 'North' }])).toHaveLength(1);
    expect(storeListsSchema.safeParse([{ centerId: 'north', name: 'North', validatedAt: 'yesterday' }]).success).toBe(false);
  });
  it('checks the identifier returned after creation', () => {
    expect(createdFoodDriveSchema.parse({ id: 'drive' })).toEqual({ id: 'drive' });
    expect(createdFoodDriveSchema.safeParse({}).success).toBe(false);
  });
});
