export const WELCOME_TOUR_CARD_COUNT = 3;

export function shouldTriggerWelcomeTour(params: {
  previousStudentCount: number;
  nextStudentCount: number;
  tourCompleted?: boolean;
}): boolean {
  if (params.tourCompleted) {
    return false;
  }
  return params.previousStudentCount === 0 && params.nextStudentCount > 0;
}
