export type EmailReadiness = {
  provider: 'ready' | 'missing_key' | 'invalid_key' | 'permission_error' | 'unavailable';
  senderDomainVerified: boolean;
  senderDomain: string;
  promotionsEnabled: boolean;
  partnerOutreachEnabled: boolean;
  canSendPromotions: boolean;
  canSendPartnerEnquiries: boolean;
};
