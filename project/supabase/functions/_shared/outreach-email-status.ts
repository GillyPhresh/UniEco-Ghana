const statusLabels: Record<string, string> = {
  sent: 'Sent by Resend',
  delivered: 'Delivered to recipient mail server',
  delivery_delayed: 'Delivery delayed',
  bounced: 'Bounced',
  complained: 'Reported as spam',
  opened: 'Opened',
  clicked: 'Link clicked',
  failed: 'Failed',
  suppressed: 'Suppressed by Resend',
  scheduled: 'Scheduled',
};

export function labelResendEvent(event: unknown): string | null {
  return typeof event === 'string' ? statusLabels[event.toLowerCase()] ?? null : null;
}
