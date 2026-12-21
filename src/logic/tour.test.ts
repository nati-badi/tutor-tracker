import { describe, expect, it } from 'vitest';
import { WELCOME_TOUR_CARD_COUNT, shouldTriggerWelcomeTour } from './tour';

describe('welcome tour rules', () => {
  it('has 3 cards', () => {
    expect(WELCOME_TOUR_CARD_COUNT).toBe(3);
  });

  it('triggers only when the first student is added and tour has not been completed', () => {
    expect(
      shouldTriggerWelcomeTour({
        previousStudentCount: 0,
        nextStudentCount: 1,
        tourCompleted: false,
      }),
    ).toBe(true);

    expect(
      shouldTriggerWelcomeTour({
        previousStudentCount: 0,
        nextStudentCount: 1,
        tourCompleted: undefined,
      }),
    ).toBe(true);

    expect(
      shouldTriggerWelcomeTour({
        previousStudentCount: 0,
        nextStudentCount: 1,
        tourCompleted: true,
      }),
    ).toBe(false);

    expect(
      shouldTriggerWelcomeTour({
        previousStudentCount: 1,
        nextStudentCount: 2,
        tourCompleted: false,
      }),
    ).toBe(false);
  });
});
