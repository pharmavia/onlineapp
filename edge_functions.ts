
import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Max-Age': '86400',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: corsHeaders })
  }

  const supabaseUrl = (globalThis as any).Deno.env.get('SUPABASE_URL') ?? ''
  const supabaseServiceKey = (globalThis as any).Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  const supabaseClient = createClient(supabaseUrl, supabaseServiceKey)

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) throw new Error("ERRORE: SESSIONE NON TROVATA")
    
    const token = authHeader.replace('Bearer ', '')
    const { data: { user: adminUser }, error: authError } = await supabaseClient.auth.getUser(token)
    
    if (authError || !adminUser) {
      return new Response(JSON.stringify({ error: "SESSIONE SCADUTA" }), { 
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      })
    }

    const body = await req.json().catch(() => ({}))
    const { action, patientEmail, licenseId, name, phone, password, taxCode, role } = body

    const { data: adminProfile, error: profileError } = await supabaseClient
      .from('profiles')
      .select('pharmacy_id, role')
      .eq('id', adminUser.id)
      .single()

    if (profileError || !adminProfile) throw new Error("PROFILO AMMINISTRATORE NON TROVATO")
    
    const myPharmacyId = adminProfile.pharmacy_id
    if (!myPharmacyId && adminProfile.role !== 'SUPER_ADMIN') throw new Error("NON AUTORIZZATO: FARMACIA MANCANTE")

    if (action === 'assign-license') {
      if (!patientEmail) throw new Error("EMAIL PAZIENTE OBBLIGATORIA")
      const email = patientEmail.toLowerCase().trim()
      
      const { data: existingLicense } = await supabaseClient
        .from('licenses')
        .select('id')
        .eq('pharmacy_id', myPharmacyId)
        .eq('patient_email', email)
        .maybeSingle()
      
      if (existingLicense) throw new Error("LICENZA GIÀ ATTIVA PER QUESTO UTENTE")

      const { data: phData, error: phFetchError } = await supabaseClient
        .from('pharmacies')
        .select('total_licenses, used_licenses')
        .eq('id', myPharmacyId)
        .single()

      if (phFetchError) throw new Error("ERRORE DATI FARMACIA")
      if (phData.used_licenses >= phData.total_licenses) throw new Error("LIMITE LICENZE RAGGIUNTO")

      let targetUserId = null;
      if (password) {
        const { data: newAuthUser, error: createAuthError } = await supabaseClient.auth.admin.createUser({
          email: email,
          password: password,
          email_confirm: true,
          user_metadata: { full_name: name || 'Nuovo Paziente' }
        });
        if (!createAuthError) targetUserId = newAuthUser.user?.id;
      }

      const { data: newLic, error: insertError } = await supabaseClient
        .from('licenses')
        .insert([{ pharmacy_id: myPharmacyId, patient_email: email }])
        .select()
        .single()
      
      if (insertError) throw new Error("CREAZIONE LICENZA FALLITA")

      const profileData: any = {
        email: email,
        name: name || 'Nuovo Paziente',
        phone: phone || null,
        tax_code: taxCode || null,
        role: role || 'HUB_PATIENT',
        pharmacy_id: myPharmacyId,
        status: 'active'
      };
      if (targetUserId) profileData.id = targetUserId;

      const { error: upsertError } = await supabaseClient
        .from('profiles')
        .upsert(profileData, { onConflict: 'email' });
      
      if (upsertError) console.error("Profile Upsert Error:", upsertError);

      return new Response(JSON.stringify({ success: true, license: newLic }), { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      })
    }

    if (action === 'revoke-license') {
      const { data: license } = await supabaseClient.from('licenses').select('*').eq('id', licenseId).single();
      if (!license) throw new Error("LICENZA NON TROVATA")
      if (license.pharmacy_id !== myPharmacyId && adminProfile.role !== 'SUPER_ADMIN') throw new Error("NON AUTORIZZATO")

      await supabaseClient.from('licenses').delete().eq('id', licenseId);
      const { data: profile } = await supabaseClient.from('profiles').select('id').eq('email', license.patient_email).maybeSingle();
      if (profile) await supabaseClient.from('profiles').update({ pharmacy_id: null }).eq('id', profile.id);

      return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

    return new Response(JSON.stringify({ error: 'AZIONE NON VALIDA' }), { status: 400, headers: corsHeaders })
  } catch (err: any) {
    console.error("Deno Edge Function Error:", err.message);
    return new Response(JSON.stringify({ error: err.message.toUpperCase() }), { 
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
    })
  }
})