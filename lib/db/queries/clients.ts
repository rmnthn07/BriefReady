import { getSupabaseAdmin, unwrap, unwrapNullable } from '../client';
import type { BuilderDashboardClientRow, ClientRow } from '../types';

/**
 * Lists clients for the logged-in builder from the builder_dashboard_clients view.
 */
export async function listBuilderClients(
  builderId: string,
  options?: { includeArchived?: boolean }
): Promise<BuilderDashboardClientRow[]> {
  const db = getSupabaseAdmin();
  let query = db
    .from('builder_dashboard_clients')
    .select('*')
    .eq('builder_id', builderId);

  if (!options?.includeArchived) {
    query = query.eq('is_archived', false);
  }

  const result = await query.order('last_activity', {
    ascending: false,
    nullsFirst: false,
  });

  return unwrap<BuilderDashboardClientRow[]>(result, 'listBuilderClients');
}

/**
 * Fetches a single client owned by the given builder (returns null if not found/owned).
 */
export async function getClientById(
  clientId: string,
  builderId: string
): Promise<ClientRow | null> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('clients')
    .select('*')
    .eq('id', clientId)
    .eq('builder_id', builderId)
    .maybeSingle();

  return unwrapNullable<ClientRow>(result, 'getClientById');
}

/**
 * Creates a client scoped to the logged-in builder.
 */
export async function createClient(input: {
  builderId: string;
  name: string;
  email?: string | null;
  company?: string | null;
  phone?: string | null;
  notes?: string | null;
}): Promise<ClientRow> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('clients')
    .insert({
      builder_id: input.builderId,
      name: input.name.trim(),
      email: input.email?.trim() || null,
      company: input.company?.trim() || null,
      phone: input.phone?.trim() || null,
      notes: input.notes ?? null,
    })
    .select('*')
    .single();

  return unwrap<ClientRow>(result, 'createClient');
}

/**
 * Updates client details or archive state, scoped to the owning builder.
 */
export async function updateClient(
  clientId: string,
  builderId: string,
  patch: {
    name?: string;
    email?: string | null;
    company?: string | null;
    phone?: string | null;
    notes?: string | null;
    isArchived?: boolean;
  }
): Promise<ClientRow | null> {
  const db = getSupabaseAdmin();
  const updates: Record<string, unknown> = {};

  if (patch.name !== undefined) updates.name = patch.name.trim();
  if (patch.email !== undefined) updates.email = patch.email?.trim() || null;
  if (patch.company !== undefined) updates.company = patch.company?.trim() || null;
  if (patch.phone !== undefined) updates.phone = patch.phone?.trim() || null;
  if (patch.notes !== undefined) updates.notes = patch.notes;
  if (patch.isArchived !== undefined) updates.is_archived = patch.isArchived;

  const result = await db
    .from('clients')
    .update(updates)
    .eq('id', clientId)
    .eq('builder_id', builderId)
    .select('*')
    .maybeSingle();

  return unwrapNullable<ClientRow>(result, 'updateClient');
}
