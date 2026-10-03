export type ApprovalStatus = 'pending' | 'verified' | 'rejected' | 'suspended';

export type VerificationDocument = {id: string; type: string; status: ApprovalStatus};
