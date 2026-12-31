import { describe, expect, it } from 'vitest';
import { Signature, StoreParticipation } from './index.js';

const signature = Signature.create('manager-1', new Date('2027-01-12T10:00:00Z'));
const open = () =>
  StoreParticipation.open({
    foodDriveId: 'drive-2027',
    storeId: 'store-1',
    managingCenterId: 'center-1',
  });

describe('the participation of a store in a food drive', () => {
  it('is unanswered at first: silence is not a refusal', () => {
    expect(open().status).toBe('unanswered');
  });

  it.each([
    [true, 'participates'],
    [false, 'declines'],
  ])('answer %s: the store %s', (participates, status) => {
    const participation = open();

    participation.answer(participates, signature);

    expect(participation.status).toBe(status);
  });

  it('keeps who gave the answer, and when', () => {
    const participation = open();

    participation.answer(true, signature);

    expect(participation.toSnapshot().history).toEqual([
      { type: 'answered', participates: true, by: 'manager-1', at: '2027-01-12T10:00:00.000Z' },
    ]);
  });

  it('can be corrected: the last answer counts, the first one stays in the history', () => {
    const participation = open();
    participation.answer(true, signature);

    participation.answer(
      false,
      Signature.create('admin-1', new Date('2027-01-20T15:00:00Z')),
    );

    expect(participation.status).toBe('declines');
    expect(participation.toSnapshot().history).toEqual([
      { type: 'answered', participates: true, by: 'manager-1', at: '2027-01-12T10:00:00.000Z' },
      { type: 'answered', participates: false, by: 'admin-1', at: '2027-01-20T15:00:00.000Z' },
    ]);
  });

  it('does not repeat the same answer in the history', () => {
    const participation = open();
    participation.answer(true, signature);

    participation.answer(true, Signature.create('manager-1', new Date('2027-01-13T10:00:00Z')));

    expect(participation.toSnapshot().history).toHaveLength(1);
  });

  it('changes nothing when it is given to the center it already has', () => {
    const participation = open();

    participation.reassignTo('center-1', signature);

    expect(participation.toSnapshot().history).toEqual([]);
  });

  it('is reloaded exactly as it was stored, answered or not', () => {
    const silent = open().toSnapshot();
    const answered = open();
    answered.answer(false, signature);
    answered.reassignTo('center-2', signature);

    expect(StoreParticipation.restore(silent).toSnapshot()).toEqual(silent);
    expect(StoreParticipation.restore(answered.toSnapshot()).toSnapshot()).toEqual(
      answered.toSnapshot(),
    );
  });
});
