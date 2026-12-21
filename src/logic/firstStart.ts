export type FirstStartStep =
  | 'language'
  | 'name'
  | 'pin'
  | 'question'
  | 'start_data';

export const FIRST_START_STEPS: readonly FirstStartStep[] = [
  'language',
  'name',
  'pin',
  'question',
  'start_data',
] as const;

export function getNextFirstStartStep(
  current: FirstStartStep,
  options: { hasExistingFamilies: boolean } = { hasExistingFamilies: false },
): FirstStartStep | null {
  const idx = FIRST_START_STEPS.indexOf(current);
  if (idx < 0 || idx >= FIRST_START_STEPS.length - 1) {
    return null;
  }
  const next = FIRST_START_STEPS[idx + 1];
  if (next === 'start_data' && options.hasExistingFamilies) {
    return null;
  }
  return next;
}

export function getPrevFirstStartStep(
  current: FirstStartStep,
): FirstStartStep | null {
  const idx = FIRST_START_STEPS.indexOf(current);
  if (idx <= 0) {
    return null;
  }
  return FIRST_START_STEPS[idx - 1];
}
