// Limits shared by the forms in the browser and the checks on the server.

export const MAX_TASK_LENGTH = 300
export const MAX_ANSWER_LENGTH = 1000
/** Longest answer time we accept: a day. Anything longer is a broken clock, not a tester. */
export const MAX_TIME_MS = 24 * 60 * 60 * 1000
/** How long a five-second test shows the page. */
export const FIVE_SECONDS_MS = 5000
