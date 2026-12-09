import { route } from '../../../../lib/server/api';
import { deleteLog, saveLog } from '../../../../lib/server/training';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// body: { results?, completed?, seen? }
export const PUT = route({ body: 50000 }, async ({ userId, input, params }) => ({ log: await saveLog(userId, params.id, input) }));

// Deletes the athlete's own log of the session; the comments stay.
export const DELETE = route({}, async ({ userId, params }) => { await deleteLog(userId, params.id); });
