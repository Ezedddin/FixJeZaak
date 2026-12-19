/** A signed machtiging (written authorization) for one case, as the app keeps it. */
export interface CaseMandate {
  id: string;
  fullName: string;
  authority: string;
  subject: string;
  reference?: string;
  /** The full text exactly as signed. */
  text: string;
  /** Short code identifying the signed text (derived from its hash). */
  verificationCode: string;
  signedAt: string;
  revokedAt?: string;
}

/** Personal details for a machtiging, remembered on this device to prefill. */
export interface MandatePrincipalDetails {
  fullName: string;
  dateOfBirth?: string;
  address: string;
  postcode: string;
  city: string;
}
