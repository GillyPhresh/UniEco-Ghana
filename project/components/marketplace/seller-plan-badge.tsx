import { Check } from 'lucide-react';

export function SellerPlanBadge() {
  const label = 'Verified seller with an active paid plan';
  return <span title={label} className="ml-1 inline-flex size-4 items-center justify-center rounded-full bg-blue-600 align-middle text-white">
    <Check className="size-3" strokeWidth={3} aria-hidden /><span className="sr-only">{label}</span>
  </span>;
}
