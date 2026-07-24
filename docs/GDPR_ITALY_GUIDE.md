# Pharmavia Launch Checklist: Italy & GDPR Compliance

This document outlines the critical steps and considerations for launching Pharmavia in the Italian healthcare market, focusing on data protection and regulatory compliance.

## 1. High-Priority Checklist (Pre-Launch)
- [ ] **Data Processing Agreement (DPA)**: Sign a DPA with Supabase (as your primary cloud provider) and any other third-party processors.
- [ ] **Explicit Consent (Art. 9 GDPR)**: Confirm that the newly added consent checkbox in the registration flow is active and that users cannot register without accepting the Privacy Policy.
- [ ] **Privacy Policy Review**: Have a legal expert review the `data/legalContent.ts` to ensure it accurately describes the processing of health data.
- [ ] **DPIA (Data Protection Impact Assessment)**: Conduct a DPIA. Processing health data at scale for monitoring purposes typically triggers this requirement under Italian Garante rules.
- [ ] **Appointment of DPO**: Verify if the scale of processing health data requires the appointment of a Data Protection Officer (DPO).
- [ ] **Admin Security PIN**: Set a strong `ADMIN_SECRET_PIN` in Supabase Dashboard → Settings → Edge Function Secrets to protect the administrative access point. **Never** expose this as a `VITE_` environment variable, which would leak it into the client bundle.
- [ ] **Supabase RLS Activation**: Manually verify in the Supabase Dashboard that RLS is enabled for *all* tables mentioned in Section 3.

## 2. Health Data Specifics (Italy)
- **Sensitive Categories**: Medication adherence and vitals are "particular categories of data." Ensure that access is strictly limited via Row Level Security (RLS).
- **Transparency**: The privacy notice must explicitly mention that data is processed for medical/health purposes and whether any automated decision-making is involved.
- **Data Minimization**: The app currently requests name, email, and optionally phone/tax code. Ensure these are strictly necessary for the service.

## 3. Row Level Security (RLS) Requirements
The following policies are MANDATORY for production and must be enabled on all sensitive tables (`profiles`, `medications`, `vitals`, `connections`, `doses`, `refill_requests`, `hub_requests`, `licenses`, `pharmacies`, `offers`, `notifications`):
- **Patients**: Can only see/edit their own data (Filter: `auth.uid() = patient_id`).
- **Caregivers**: Can only see data of patients who have granted them permissions in the `connections` table.
- **Pharmacies**: Can only see data of patients linked via the `licenses` table.
- **Super Admins**: Limited to administrative metadata; access to health data (`medications`, `vitals`, `doses`) should be restricted or audited.
- **WITH CHECK**: All `INSERT` and `UPDATE` policies must include `WITH CHECK` clauses to prevent users from inserting data for other users or bypassing role constraints.

## 4. Rights of the Data Subject
- **Access/Export**: Users can see their data in the app. A "Data Export" feature (CSV/JSON) should be considered for full portability compliance.
- **Right to be Forgotten**: The "Delete Account" feature in `store.ts` must ensure that all associated health data is purged from all backups within the legal timeframe.

## 5. Security Posture
- **Encryption**: Data is encrypted at rest by Supabase.
- **Logging**: Ensure no health data is logged in plain text on server-side logs or client-side consoles (already hardened in this update).

---
*Disclaimer: This checklist is for informational purposes and does not constitute legal advice. Please consult with an Italian privacy lawyer before going live.*
