import { supabase } from '@/lib/supabase/client';

export interface RegistrationDetails {
  record_id: string;
  signup_type: 'buyer' | 'student' | 'external_vendor' | null;
  signup_at: string;
  email_verified: boolean;
  campus: string | null;
  programme: string | null;
  faculty: string | null;
  department: string | null;
  study_level: string | null;
  student_verification: string | null;
  business_name: string | null;
  business_type: string | null;
  business_phone: string | null;
  business_email: string | null;
}

export function signupTypeLabel(type: RegistrationDetails['signup_type']) {
  switch (type) {
    case 'buyer': return 'Student buyer';
    case 'student': return 'Student seller';
    case 'external_vendor': return 'Business user';
    default: return 'Not recorded';
  }
}

export async function getRegistrationDetails(ids: string[], alertIds = false) {
  if (!ids.length) return new Map<string, RegistrationDetails>();
  const { data, error } = await supabase.rpc('admin_registration_details', { p_ids: ids, p_alert_ids: alertIds });
  if (error) return null; // Keep the existing directory usable during rollout or a transient error.
  return new Map((data as RegistrationDetails[]).map(row => [row.record_id, row]));
}
