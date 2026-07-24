
import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1"

function corsHeaders(origin: string | null) {
  const siteUrl = (globalThis as any).Deno.env.get('SITE_URL') ?? '';
  const allowed = new Set([
    ...(siteUrl ? [siteUrl] : []),
    'http://localhost:5173',
    'http://localhost:3000',
  ]);
  const allowedOrigin = origin && allowed.has(origin) ? origin : (siteUrl || 'http://localhost:5173');
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

serve(async (req) => {
  const origin = req.headers.get('Origin');
  const CORS = corsHeaders(origin);

  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: CORS })
  }

  const supabaseUrl = (globalThis as any).Deno.env.get('SUPABASE_URL') ?? ''
  const supabaseServiceKey = (globalThis as any).Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  // SITE_URL must be set as an Edge Function secret (supabase secrets set SITE_URL=https://...)
  // so invite and recovery email links redirect to the deployed app, not Supabase's default.
  const siteUrl = (globalThis as any).Deno.env.get('SITE_URL') ?? ''
  const supabaseClient = createClient(supabaseUrl, supabaseServiceKey)

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) throw new Error("ERRORE: SESSIONE NON TROVATA")
    
    const token = authHeader.replace('Bearer ', '')
    const { data: { user: adminUser }, error: authError } = await supabaseClient.auth.getUser(token)
    
    if (authError || !adminUser) {
      return new Response(JSON.stringify({ error: "SESSIONE SCADUTA" }), { 
        status: 401, headers: { ...CORS, 'Content-Type': 'application/json' } 
      })
    }

    const body = await req.json().catch(() => ({}))
    const { action, patientEmail, licenseId, name, phone, password, taxCode, role, address, lat, lng, website, openingHours, totalLicenses } = body

    // Server-side email format validation
    if (action === 'assign-license' && patientEmail) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
      if (!emailRegex.test((patientEmail as string).toLowerCase().trim())) {
        return new Response(JSON.stringify({ success: false, error: 'FORMATO EMAIL NON VALIDO' }), {
          status: 400, headers: { ...CORS, 'Content-Type': 'application/json' }
        });
      }
    }

    const { data: adminProfile, error: profileError } = await supabaseClient
      .from('profiles')
      .select('pharmacy_id, role')
      .eq('id', adminUser.id)
      .single()

    if (profileError || !adminProfile) throw new Error("PROFILO AMMINISTRATORE NON TROVATO")

    // ── Hard role check — pharmacy_id alone is NOT sufficient ────────────────
    // A user can update their own pharmacy_id via the client API; accepting it
    // as proof of admin privilege would allow any authenticated user to invoke
    // pharmacy-admin actions on any hub.  We explicitly require PHARMACY_ADMIN
    // or SUPER_ADMIN role, and for PHARMACY_ADMIN we also verify they are the
    // registered admin_id of the target pharmacy (server-side source of truth).
    const isSuper = adminProfile.role === 'SUPER_ADMIN';
    const isPharmAdmin = adminProfile.role === 'PHARMACY_ADMIN';
    if (!isSuper && !isPharmAdmin) {
      return new Response(JSON.stringify({ error: "NON AUTORIZZATO: RUOLO NON VALIDO" }), {
        status: 403, headers: { ...CORS, 'Content-Type': 'application/json' }
      });
    }

    const myPharmacyId = adminProfile.pharmacy_id
    if (!myPharmacyId && !isSuper) throw new Error("NON AUTORIZZATO: FARMACIA MANCANTE")

    // For PHARMACY_ADMIN: cross-check that they are truly the admin_id of their pharmacy.
    // This blocks the pharmacy_id-manipulation attack vector.
    if (isPharmAdmin && myPharmacyId) {
      const { data: phOwnership } = await supabaseClient
        .from('pharmacies')
        .select('id')
        .eq('id', myPharmacyId)
        .eq('admin_id', adminUser.id)
        .maybeSingle();
      if (!phOwnership) {
        return new Response(JSON.stringify({ error: "NON AUTORIZZATO: NON SEI L'ADMIN DI QUESTA FARMACIA" }), {
          status: 403, headers: { ...CORS, 'Content-Type': 'application/json' }
        });
      }
    }

    if (action === 'assign-license') {
      if (!patientEmail) throw new Error("EMAIL PAZIENTE OBBLIGATORIA")
      const email = patientEmail.toLowerCase().trim()
      const { loyaltyCardNumber } = body
      const normalizedName = (name || 'Nuovo Paziente').trim()
      const firstName = normalizedName.split(/\s+/)[0] || 'Utente'

      const { data: existingLicense } = await supabaseClient
        .from('licenses')
        .select('id')
        .eq('pharmacy_id', myPharmacyId)
        .eq('patient_email', email)
        .maybeSingle()

      if (existingLicense) throw new Error("LICENZA GIÀ ATTIVA PER QUESTO UTENTE")

      const { data: phData, error: phFetchError } = await supabaseClient
        .from('pharmacies')
        .select('total_licenses, used_licenses, name')
        .eq('id', myPharmacyId)
        .single()

      if (phFetchError) throw new Error("ERRORE DATI FARMACIA")
      if (phData.used_licenses >= phData.total_licenses) throw new Error("LIMITE LICENZE RAGGIUNTO")

      // Check if user already has a profile (existing PharmaVia user)
      const { data: existingProfile } = await supabaseClient
        .from('profiles')
        .select('id, role, name, phone, tax_code, loyalty_card_number')
        .eq('email', email)
        .maybeSingle()

      let targetUserId: string | null = existingProfile?.id || null

      // For new users: send a branded invite email so the user sets their own password
      if (!targetUserId) {
        const { data: inviteData, error: inviteError } = await supabaseClient.auth.admin.inviteUserByEmail(email, {
          redirectTo: siteUrl || undefined,
          data: {
            full_name: normalizedName,
            first_name: firstName,
            pharmacy_name: phData.name,
            created_at_iso: new Date().toISOString()
          }
        })
        if (inviteData?.user) {
          targetUserId = inviteData.user.id
        } else if (inviteError) {
          console.error("Invite error:", inviteError.message)
        }
      }

      const { data: newLic, error: insertError } = await supabaseClient
        .from('licenses')
        .insert([{ pharmacy_id: myPharmacyId, patient_email: email }])
        .select()
        .single()

      if (insertError) throw new Error("CREAZIONE LICENZA FALLITA")

      // Preserve existing role for CAREGIVER / admin accounts
      let newRole = 'HUB_PATIENT'
      if (existingProfile?.role === 'CAREGIVER') newRole = 'CAREGIVER'
      else if (existingProfile?.role === 'PHARMACY_ADMIN' || existingProfile?.role === 'SUPER_ADMIN') {
        newRole = existingProfile.role
      }

      const profileData: any = {
        email,
        name: normalizedName !== 'Nuovo Paziente' ? normalizedName : (existingProfile?.name || 'Nuovo Paziente'),
        phone: phone || existingProfile?.phone || null,
        tax_code: taxCode || existingProfile?.tax_code || null,
        loyalty_card_number: loyaltyCardNumber || existingProfile?.loyalty_card_number || null,
        role: newRole,
        pharmacy_id: myPharmacyId,
        status: 'active',
        registration_status: targetUserId ? 'invited' : 'provisioned'
      }
      if (targetUserId) profileData.id = targetUserId

      const { error: upsertError } = await supabaseClient
        .from('profiles')
        .upsert(profileData, { onConflict: 'email' })
      if (upsertError) console.error("Profile Upsert Error:", upsertError)

      return new Response(JSON.stringify({ success: true, license: newLic }), {
        headers: { ...CORS, 'Content-Type': 'application/json' }
      })
    }

    if (action === 'revoke-license') {
      const { data: license } = await supabaseClient.from('licenses').select('*').eq('id', licenseId).single();
      if (!license) throw new Error("LICENZA NON TROVATA")
      if (license.pharmacy_id !== myPharmacyId && adminProfile.role !== 'SUPER_ADMIN') throw new Error("NON AUTORIZZATO")

      await supabaseClient.from('licenses').delete().eq('id', licenseId);
      const { data: profile } = await supabaseClient.from('profiles').select('id').eq('email', license.patient_email).maybeSingle();
      if (profile) await supabaseClient.from('profiles').update({ pharmacy_id: null }).eq('id', profile.id);

      return new Response(JSON.stringify({ success: true }), { headers: { ...CORS, 'Content-Type': 'application/json' } })
    }

    if (action === 'provision-pharmacy') {
      if (adminProfile.role !== 'SUPER_ADMIN') throw new Error("NON AUTORIZZATO")
      if (!patientEmail) throw new Error("EMAIL ADMIN OBBLIGATORIA")
      if (!name) throw new Error("NOME FARMACIA OBBLIGATORIO")
      const email = patientEmail.toLowerCase().trim()
      const normalizedName = name.trim()
      const firstName = normalizedName.split(/\s+/)[0] || 'Admin'
      const tempPharmacyId = crypto.randomUUID()

      // 1. Invite pharmacy admin first — this creates the auth user immediately
      //    (DB trigger will create the profile row from user_metadata)
      const { data: inviteData, error: inviteError } = await supabaseClient.auth.admin.inviteUserByEmail(email, {
        redirectTo: siteUrl || undefined,
        data: {
          full_name: normalizedName,
          first_name: firstName,
          pharmacy_name: normalizedName,
          role: 'PHARMACY_ADMIN',
          pharmacy_id: tempPharmacyId,
          created_at_iso: new Date().toISOString()
        }
      })
      if (inviteError) throw new Error("ERRORE INVITO ADMIN: " + inviteError.message)

      const adminUserId = inviteData.user?.id
      if (!adminUserId) throw new Error("ERRORE: ID ADMIN NON RICEVUTO")

      // 2. Ensure the profile row exists with the correct role & pharmacy_id
      //    (The trigger may have already created it; upsert is safe either way)
      const { error: profError } = await supabaseClient.from('profiles').upsert({
        id: adminUserId,
        email,
        name: normalizedName,
        role: 'PHARMACY_ADMIN',
        pharmacy_id: tempPharmacyId,
        status: 'active',
        registration_status: 'invited'
      }, { onConflict: 'id' })
      if (profError) {
        await supabaseClient.auth.admin.deleteUser(adminUserId)
        throw new Error("ERRORE PROFILO: " + profError.message)
      }

      // 3. Now create pharmacy with a real admin_id (NOT NULL FK constraint satisfied)
      const { error: phError } = await supabaseClient
        .from('pharmacies')
        .insert({
          id: tempPharmacyId,
          name: normalizedName,
          address: (address || '').trim(),
          lat: parseFloat(String(lat)) || 0,
          lng: parseFloat(String(lng)) || 0,
          total_licenses: Math.max(10, parseInt(String(totalLicenses)) || 50),
          used_licenses: 0,
          phone: phone || '',
          website: website || '',
          opening_hours: openingHours || '',
          admin_id: adminUserId
        })
      if (phError) {
        await supabaseClient.auth.admin.deleteUser(adminUserId)
        throw new Error("ERRORE CREAZIONE FARMACIA: " + phError.message)
      }

      return new Response(JSON.stringify({ success: true, pharmacyId: tempPharmacyId }), {
        headers: { ...CORS, 'Content-Type': 'application/json' }
      })
    }

    return new Response(JSON.stringify({ success: false, error: 'AZIONE NON VALIDA' }), { status: 200, headers: CORS })
  } catch (err: any) {
    console.error("Deno Edge Function Error:", err.message);
    // Return 200 so supabase-js exposes the body; the store checks data.success
    return new Response(JSON.stringify({ success: false, error: err.message.toUpperCase() }), {
      status: 200, headers: { ...CORS, 'Content-Type': 'application/json' }
    })
  }
})