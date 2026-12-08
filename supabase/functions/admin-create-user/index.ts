import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type PropertyRole = 'owner' | 'manager' | 'caretaker';
type PropertyPlanName = 'free' | 'building' | 'starter' | 'pro' | 'enterprise';
type PropertyApprovalStatus = 'pending' | 'approved' | 'rejected' | 'suspended';
type SubscriptionStatus = 'trial' | 'active' | 'expired' | 'suspended';

interface RequestPayload {
  mode: 'create' | 'invite';
  email: string;
  password?: string;
  ownerName?: string;
  phone?: string;
  language?: 'bn' | 'en';
  isAdmin?: boolean;
  role?: PropertyRole;
  existingPropertyId?: string;
  newProperty?: {
    name: string;
    address?: string;
    planName?: PropertyPlanName;
    roomLimit?: number;
    approvalStatus?: PropertyApprovalStatus;
    subscriptionStatus?: SubscriptionStatus;
  };
}

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
    },
  });
}

function normalizeRole(value: unknown, fallback: PropertyRole): PropertyRole {
  if (value === 'owner' || value === 'manager' || value === 'caretaker') {
    return value;
  }
  return fallback;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return json(405, { error: 'METHOD_NOT_ALLOWED' });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json(500, { error: 'SERVER_MISCONFIGURED' });
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return json(401, { error: 'NOT_AUTHENTICATED' });
  }

  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });

  const { data: userData, error: userErr } = await callerClient.auth.getUser();
  if (userErr || !userData.user) {
    return json(401, { error: 'NOT_AUTHENTICATED' });
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  const { data: adminRow, error: adminErr } = await adminClient
    .from('platform_admins')
    .select('user_id')
    .eq('user_id', userData.user.id)
    .maybeSingle();

  if (adminErr || !adminRow) {
    return json(403, { error: 'FORBIDDEN' });
  }

  let body: RequestPayload;
  try {
    body = (await req.json()) as RequestPayload;
  } catch {
    return json(400, { error: 'INVALID_JSON' });
  }

  const email = (body.email ?? '').trim().toLowerCase();
  if (!email || !email.includes('@')) {
    return json(400, { error: 'EMAIL_REQUIRED' });
  }

  const mode = body.mode === 'invite' ? 'invite' : 'create';
  const ownerName = (body.ownerName ?? '').trim();
  const phone = (body.phone ?? '').trim();
  const language = body.language === 'bn' ? 'bn' : 'en';
  const isAdmin = Boolean(body.isAdmin);

  if (mode === 'create') {
    const password = body.password ?? '';
    if (password.length < 6) {
      return json(400, { error: 'WEAK_PASSWORD' });
    }

    const { data: createdAuth, error: createErr } =
      await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: ownerName ? { owner_name: ownerName } : undefined,
      });

    if (createErr || !createdAuth.user) {
      const msg = createErr?.message ?? 'CREATE_USER_FAILED';
      if (msg.toLowerCase().includes('already') || msg.toLowerCase().includes('exists')) {
        return json(409, { error: 'USER_EXISTS', message: msg });
      }
      return json(400, { error: 'CREATE_USER_FAILED', message: msg });
    }

    const userId = createdAuth.user.id;

    const { error: profileErr } = await adminClient.from('profiles').upsert(
      {
        id: userId,
        email,
        owner_name: ownerName,
        phone,
        language,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' },
    );
    if (profileErr) {
      return json(500, { error: 'PROFILE_UPSERT_FAILED', message: profileErr.message });
    }

    if (isAdmin) {
      await adminClient.from('platform_admins').upsert(
        { user_id: userId, email },
        { onConflict: 'user_id' },
      );
    }

    let propertyId: string | undefined;

    if (body.newProperty?.name?.trim()) {
      const approvalStatus = body.newProperty.approvalStatus ?? 'approved';
      const { data: propRow, error: propErr } = await adminClient
        .from('properties')
        .insert({
          owner_id: userId,
          name: body.newProperty.name.trim(),
          address: (body.newProperty.address ?? '').trim(),
          owner_name: ownerName,
          owner_phone: phone,
          plan_name: body.newProperty.planName ?? 'free',
          room_limit: body.newProperty.roomLimit ?? 5,
          approval_status: approvalStatus,
          approved_at: approvalStatus === 'approved' ? new Date().toISOString() : null,
          approved_by: approvalStatus === 'approved' ? userData.user.id : null,
          subscription_status: body.newProperty.subscriptionStatus ?? 'trial',
        })
        .select('id')
        .single();

      if (propErr || !propRow) {
        return json(500, {
          error: 'PROPERTY_CREATE_FAILED',
          message: propErr?.message ?? '',
        });
      }

      propertyId = String(propRow.id);

      await adminClient.from('property_members').upsert(
        {
          property_id: propertyId,
          user_id: userId,
          role: 'owner',
          display_name: ownerName,
          status: 'active',
        },
        { onConflict: 'property_id,user_id' },
      );
    } else if (body.existingPropertyId) {
      const role = normalizeRole(body.role, 'manager');
      const { error: memberErr } = await adminClient
        .from('property_members')
        .upsert(
          {
            property_id: body.existingPropertyId,
            user_id: userId,
            role,
            display_name: ownerName,
            status: 'active',
          },
          { onConflict: 'property_id,user_id' },
        );

      if (memberErr) {
        return json(400, {
          error: 'PROPERTY_NOT_FOUND',
          message: memberErr.message,
        });
      }
      propertyId = body.existingPropertyId;
    }

    await adminClient.from('audit_logs').insert({
      property_id: propertyId ?? null,
      actor_id: userData.user.id,
      action: 'admin.create_user',
      entity_type: 'profile',
      entity_id: userId,
      detail: {
        email,
        is_admin: isAdmin,
        property_id: propertyId ?? null,
      },
    });

    return json(200, {
      userId,
      ...(propertyId ? { propertyId } : {}),
      emailSent: false,
    });
  }

  // mode === 'invite'
  let targetPropertyId = body.existingPropertyId;

  if (body.newProperty?.name?.trim()) {
    const approvalStatus = body.newProperty.approvalStatus ?? 'approved';
    const { data: propRow, error: propErr } = await adminClient
      .from('properties')
      .insert({
        owner_id: userData.user.id,
        name: body.newProperty.name.trim(),
        address: (body.newProperty.address ?? '').trim(),
        owner_name: ownerName,
        owner_phone: phone,
        plan_name: body.newProperty.planName ?? 'free',
        room_limit: body.newProperty.roomLimit ?? 5,
        approval_status: approvalStatus,
        approved_at: approvalStatus === 'approved' ? new Date().toISOString() : null,
        approved_by: approvalStatus === 'approved' ? userData.user.id : null,
        subscription_status: body.newProperty.subscriptionStatus ?? 'trial',
      })
      .select('id')
      .single();

    if (propErr || !propRow) {
      return json(500, {
        error: 'PROPERTY_CREATE_FAILED',
        message: propErr?.message ?? '',
      });
    }
    targetPropertyId = String(propRow.id);
  }

  let inviteRow: Record<string, unknown> | undefined;
  if (targetPropertyId) {
    const token = crypto.randomUUID();
    const { data: createdInvite, error: inviteErr } = await adminClient
      .from('property_invites')
      .insert({
        property_id: targetPropertyId,
        email,
        role: normalizeRole(body.role, 'owner'),
        token,
        invited_by: userData.user.id,
        status: 'pending',
      })
      .select('*')
      .single();

    if (inviteErr || !createdInvite) {
      return json(400, {
        error: 'INVITE_CREATE_FAILED',
        message: inviteErr?.message ?? '',
      });
    }
    inviteRow = createdInvite as Record<string, unknown>;
  }

  let invitedUserId: string | undefined;
  let emailSent = false;
  const { data: authInviteData, error: authInviteErr } =
    await adminClient.auth.admin.inviteUserByEmail(email, {
      data: ownerName ? { owner_name: ownerName } : undefined,
    });

  if (!authInviteErr && authInviteData.user) {
    invitedUserId = authInviteData.user.id;
    emailSent = true;
    await adminClient.from('profiles').upsert(
      {
        id: invitedUserId,
        email,
        owner_name: ownerName,
        phone,
        language,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' },
    );
    if (isAdmin) {
      await adminClient.from('platform_admins').upsert(
        { user_id: invitedUserId, email },
        { onConflict: 'user_id' },
      );
    }
  }

  await adminClient.from('audit_logs').insert({
    property_id: targetPropertyId ?? null,
    actor_id: userData.user.id,
    action: 'admin.invite_user',
    entity_type: inviteRow ? 'property_invite' : 'profile',
    entity_id: inviteRow ? String(inviteRow.id) : email,
    detail: {
      email,
      property_id: targetPropertyId ?? null,
      email_sent: emailSent,
    },
  });

  return json(200, {
    ...(invitedUserId ? { userId: invitedUserId } : {}),
    ...(targetPropertyId ? { propertyId: targetPropertyId } : {}),
    ...(inviteRow ? { invite: inviteRow } : {}),
    emailSent,
  });
});
