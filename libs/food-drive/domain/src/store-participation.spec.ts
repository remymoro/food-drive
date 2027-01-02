import { describe, expect, it } from 'vitest';
import { type ParticipationEvent, Reason, Signature, StoreParticipation } from './index.js';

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

  it('has the date of its present answer, whoever gave it', () => {
    const on = (day: string) => Signature.create('someone', new Date(`2027-01-${day}T10:00:00Z`));
    const reason = Reason.create('The store called');
    const participation = open();
    participation.reassignTo('center-2', on('11'));
    expect(participation.answeredAt).toBeUndefined();

    participation.answer(true, on('12'));
    participation.reassignTo('center-1', on('13'));
    participation.answer(true, on('14'));
    expect(participation.answeredAt).toBe('2027-01-12T10:00:00.000Z');

    participation.correct(false, reason, on('15'));
    expect(participation.answeredAt).toBe('2027-01-15T10:00:00.000Z');
    participation.add(reason, on('16'));
    expect(participation.answeredAt).toBe('2027-01-16T10:00:00.000Z');
    participation.remove(reason, on('17'));
    expect(participation.answeredAt).toBe('2027-01-17T10:00:00.000Z');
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

describe('the history of a store', () => {
  const answered = () => {
    const participation = open();
    participation.answer(true, signature);
    return participation;
  };
  type Editable = { -readonly [Key in keyof ParticipationEvent]: ParticipationEvent[Key] };

  it('cannot be changed through what the domain gives out', () => {
    const participation = answered();
    const before = structuredClone(participation.toSnapshot());
    const history = participation.toSnapshot().history as unknown as Editable[];

    expect(() => {
      history[0].by = 'someone-else';
    }).toThrow(TypeError);
    history.pop();

    expect(participation.toSnapshot()).toEqual(before);
  });

  it('cannot be changed through the data it was reloaded from', () => {
    const stored = structuredClone(answered().toSnapshot());
    const before = structuredClone(stored);
    const participation = StoreParticipation.restore(stored);

    const history = stored.history as unknown as Editable[];
    history[0].by = 'someone-else';
    history.pop();

    expect(participation.toSnapshot()).toEqual(before);
  });
});

describe('an answer that is closed', () => {
  const at = Signature.create('someone', new Date('2027-01-12T10:00:00Z'));
  const open = () =>
    StoreParticipation.open({
      foodDriveId: 'drive-2027',
      storeId: 'store-1',
      managingCenterId: 'center-1',
    });

  it('is only changed by the administrator, wherever the store goes', () => {
    const participation = open();
    participation.answer(true, at);
    participation.closeAnswer();
    participation.reassignTo('center-2', at);
    const reloaded = StoreParticipation.restore(participation.toSnapshot());

    for (const participates of [true, false]) {
      expect(() => reloaded.answer(participates, at)).toThrow(
        expect.objectContaining({ code: 'store-answer-closed' }),
      );
    }

    reloaded.correct(false, Reason.create('The store called'), at);
    expect(reloaded.status).toBe('declines');
    expect(reloaded.isAnswerClosed).toBe(true);
  });

  it('is never a silence', () => {
    const participation = open();

    participation.closeAnswer();
    participation.answer(true, at);

    expect(participation.status).toBe('participates');
  });
});
