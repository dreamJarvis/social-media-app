import { CombinedGraphQLErrors, ServerError } from '@apollo/client';

/** A human-readable message for any Apollo / network / upload error. */
export function errorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) return '';
  if (CombinedGraphQLErrors.is(error)) return error.errors[0]?.message || fallback;
  if (ServerError.is(error)) {
    try {
      const body = JSON.parse(error.bodyText);
      const msg = body?.errors?.[0]?.message || body?.error;
      if (msg) return msg;
    } catch {
      /* not JSON */
    }
    if (error.statusCode === 429) return 'Too many requests. Please wait a moment and try again.';
    return fallback;
  }
  if (error instanceof TypeError && /fetch/i.test(error.message)) {
    return "Can't reach the server. Check your connection and try again.";
  }
  return error.message || fallback;
}

/** Per-field validation messages from BAD_USER_INPUT errors ({ username: '...' }). */
export function fieldErrors(error) {
  if (CombinedGraphQLErrors.is(error)) return error.errors[0]?.extensions?.fields ?? {};
  return {};
}
