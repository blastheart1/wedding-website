/** Which RSVP answer to bring the guest to when they press Send too early. Pure, so it is easy to test. */
export type MissingAnswer = 'attending' | 'acknowledged'

export interface AnswerState {
  attending: '' | 'yes' | 'no'
  acknowledged: boolean
}

/** The first thing still missing, in the order the guest meets it on the page, or null when the form is complete. */
export function firstMissingAnswer(state: AnswerState): MissingAnswer | null {
  if (!state.attending) return 'attending'
  if (!state.acknowledged) return 'acknowledged'
  return null
}

export const MISSING_MESSAGES: Readonly<Record<MissingAnswer, string>> = {
  attending: 'Please tell us if you can make it.',
  acknowledged: 'Please confirm you have read the reminders.',
}
