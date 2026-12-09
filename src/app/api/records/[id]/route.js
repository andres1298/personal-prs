import { NextResponse } from 'next/server';
import { getAccess, hasSameOrigin } from '../../../../lib/server/auth';
import { deleteRecord, RecordInputError, RecordNotFoundError, toLegacyRecord, updateRecord } from '../../../../lib/server/records';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function json(body, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

async function requireAccess(request) {
  if (!hasSameOrigin(request)) return { response: json({ error: 'Solicitud no permitida.' }, 403) };
  const access = await getAccess();
  if (!access.user) return { response: json({ error: 'Inicia sesión para acceder a tus registros.' }, 401) };
  if (!access.authorized) return { response: json({ error: 'Tu cuenta todavía no tiene acceso.' }, 403) };
  return access;
}

// Only the signed-in member's own records can be changed; any other id reads as missing.
function failure(error, fallback) {
  if (error instanceof RecordNotFoundError) return json({ error: 'El registro no existe.' }, 404);
  if (error instanceof RecordInputError) return json({ error: 'Revisa el movimiento, valor, fecha y repeticiones.' }, 400);
  return json({ error: fallback }, 503);
}

// The whole record is replaced with the same fields the create form sends.
export async function PATCH(request, { params }) {
  try {
    const access = await requireAccess(request);
    if (access.response) return access.response;
    let input;
    try {
      const body = await request.text();
      if (body.length > 12000) return json({ error: 'Registro demasiado grande.' }, 413);
      input = JSON.parse(body);
    } catch { return json({ error: 'Registro inválido.' }, 400); }
    if (!input || typeof input !== 'object' || Array.isArray(input) ||
        Object.keys(input).some((key) => !['move', 'value', 'date', 'rm', 'notes'].includes(key)) ||
        typeof input.move !== 'string' || typeof input.value !== 'number' || !Number.isFinite(input.value) ||
        input.move.length > 100 || (input.notes != null && (typeof input.notes !== 'string' || input.notes.length > 5000))) {
      return json({ error: 'Revisa los datos del registro.' }, 400);
    }
    const { id } = await params;
    const record = await updateRecord(access.user.id, id, {
      movementName: input.move,
      value: input.value,
      performedOn: input.date,
      repetitionMax: input.rm ?? null,
      notes: input.notes,
    });
    return json({ record: toLegacyRecord(record) });
  } catch (error) {
    return failure(error, 'No se pudo actualizar el registro. Inténtalo de nuevo.');
  }
}

export async function DELETE(request, { params }) {
  try {
    const access = await requireAccess(request);
    if (access.response) return access.response;
    const { id } = await params;
    await deleteRecord(access.user.id, id);
    return json({ deleted: true });
  } catch (error) {
    return failure(error, 'No se pudo eliminar el registro. Inténtalo de nuevo.');
  }
}
