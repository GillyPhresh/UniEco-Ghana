import { signupTypeLabel, type RegistrationDetails as Details } from '@/lib/data/admin-registration-details';

export function RegistrationDetails({ value }: { value: Details }) {
  const fields = [
    ['Registered as', signupTypeLabel(value.signup_type)],
    ['Signed up', new Date(value.signup_at).toLocaleString('en-GH', {dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Accra'}) + ' GMT'],
    ['Email verification', value.email_verified ? 'Confirmed' : 'Not yet confirmed'],
    ['Campus', value.campus], ['Programme', value.programme], ['Faculty', value.faculty],
    ['Department', value.department], ['Level', value.study_level], ['Student verification', value.student_verification],
    ['Business', value.business_name], ['Business type', value.business_type],
    ['Business phone', value.business_phone], ['Business email', value.business_email],
  ];
  return <dl className="grid min-w-0 gap-3 rounded-xl border border-border bg-muted/30 p-3 text-sm sm:grid-cols-2">
    {fields.filter(([, text]) => text).map(([label, text]) => <div key={label} className="min-w-0">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt><dd className="break-words [overflow-wrap:anywhere]">{text}</dd>
    </div>)}
  </dl>;
}
