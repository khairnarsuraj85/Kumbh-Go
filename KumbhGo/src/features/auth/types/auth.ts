import {User} from '../../../core/types/api';

export type AuthState = {
  status: 'unknown' | 'signed_out' | 'signed_in';
  user?: User;
};

export type OtpChallenge = {
  challenge_id: string;
  expires_at?: string;
};
