import { describe, expect, it } from 'vitest';
import {
  FIRST_START_STEPS,
  getNextFirstStartStep,
  getPrevFirstStartStep,
} from './firstStart';

describe('first-run order', () => {
  it('follows the exact required order: language, name, pin, question, start_data', () => {
    expect(FIRST_START_STEPS).toEqual([
      'language',
      'name',
      'pin',
      'question',
      'start_data',
    ]);
  });

  it('steps forward through all five steps when there are no existing families', () => {
    const visited = [FIRST_START_STEPS[0]];
    let current = FIRST_START_STEPS[0];
    while (true) {
      const next = getNextFirstStartStep(current, {
        hasExistingFamilies: false,
      });
      if (!next) break;
      visited.push(next);
      current = next;
    }

    expect(visited).toEqual([
      'language',
      'name',
      'pin',
      'question',
      'start_data',
    ]);
  });

  it('finishes after security question when families already exist', () => {
    expect(
      getNextFirstStartStep('question', { hasExistingFamilies: true }),
    ).toBeNull();
  });

  it('steps backward in reverse order and stops at language', () => {
    expect(getPrevFirstStartStep('start_data')).toBe('question');
    expect(getPrevFirstStartStep('question')).toBe('pin');
    expect(getPrevFirstStartStep('pin')).toBe('name');
    expect(getPrevFirstStartStep('name')).toBe('language');
    expect(getPrevFirstStartStep('language')).toBeNull();
  });
});
