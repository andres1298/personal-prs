import { route } from '../../../../../lib/server/api';
import { deleteSession, getSessionDetail } from '../../../../../lib/server/training';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = route({ coach: true }, async ({ userId, params }) => ({ session: await getSessionDetail(userId, params.id) }));
// ?confirmLogs=true confirms deleting a session athletes already logged, with their logs and comments.
export const DELETE = route({ coach: true }, async ({ userId, params, query }) => {
  await deleteSession(userId, params.id, { confirmLogs: query.get('confirmLogs') === 'true' });
});
