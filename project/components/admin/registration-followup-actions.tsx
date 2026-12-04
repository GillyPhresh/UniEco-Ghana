import { ChevronDown, MessageCircle, Phone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { followupPhoneDigits } from '@/lib/registration/phone';

export function FollowupActions({ name, accountPhone, businessPhone, email }: {
  name: string | null; accountPhone: string | null; businessPhone: string | null; email: string | undefined;
}) {
  const numbers = [
    { label: 'Account phone', digits: followupPhoneDigits(accountPhone) },
    { label: 'Business phone', digits: followupPhoneDigits(businessPhone) },
  ].filter((entry, i, all) => entry.digits && all.findIndex(other => other.digits === entry.digits) === i);
  if (!numbers.length && !email) return <p className="text-sm text-muted-foreground">No contact method on file.</p>;

  return <details className="group border-t pt-3">
    <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground focus-visible:outline focus-visible:outline-2 [&::-webkit-details-marker]:hidden">
      Follow up<span className="sr-only">{name ? ` with ${name}` : ''}</span>
      <ChevronDown aria-hidden="true" size={16} className="group-open:rotate-180" />
    </summary>
    <div className="mt-3 space-y-3">
      {numbers.map(({ label, digits }) => <div key={digits} className="space-y-1">
        <p className="text-xs text-muted-foreground">{label} · +{digits}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="min-h-11" asChild><a href={`https://wa.me/${digits}`} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" />WhatsApp</a></Button>
          <Button variant="outline" className="min-h-11" asChild><a href={`tel:+${digits}`}><Phone aria-hidden="true" />Call</a></Button>
        </div>
      </div>)}
      {!numbers.length && email && <div><p className="text-sm text-muted-foreground">No usable phone number on file. Follow up by email instead.</p>
        <Button variant="outline" className="mt-2 min-h-11" asChild><a href={email}>Email</a></Button></div>}
    </div>
  </details>;
}
