export const OFFLINE_MESSAGE = 'Sin conexión: no se guardó. Revisa tu internet e inténtalo de nuevo.';

/**
 * Whether `error` is the rejection `fetch` raises when the request never reached the server.
 * Browsers word it differently ("Failed to fetch", "Load failed", "NetworkError ..."), so the
 * type is what counts; an aborted request is a deliberate cancel, not a network failure.
 */
export function isNetworkError(error) {
  if (!error || error.name === 'AbortError') return false;
  return error.offline === true || error instanceof TypeError;
}

/** The message to show for `error`: the Spanish offline text for network failures, else its own message. */
export function requestErrorMessage(error, fallback = 'No se pudo completar la solicitud.') {
  if (isNetworkError(error)) return OFFLINE_MESSAGE;
  return error?.message || fallback;
}

/** `fetch` whose network failures become an Error carrying the Spanish message and `offline: true`. */
export async function fetchOrOffline(url, options) {
  try {
    return await fetch(url, options);
  } catch (error) {
    if (!isNetworkError(error)) throw error;
    throw Object.assign(new Error(OFFLINE_MESSAGE), { offline: true });
  }
}
