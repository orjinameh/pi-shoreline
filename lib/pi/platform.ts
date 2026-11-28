export interface PiIdentity {
  uid: string;
  username: string;
}

export interface NotifyInput {
  userUid: string;
  title: string;
  body: string;
  subroute: string;
}

export interface NotifyResult {
  delivered: boolean;
  error?: string;
}

export interface PiPlatform {
  verifyAccessToken(accessToken: string): Promise<PiIdentity>;
  notify(input: NotifyInput): Promise<NotifyResult>;
}
