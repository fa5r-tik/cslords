export type VisitorIdentityAnalytics = {
  migrationPending?: boolean;
  totals: {
    uniqueVisitors: number;
    returningVisitors: number;
    ipChangedReturningVisitors: number;
    confirmedReturningVisitors: number;
    googleLinkedVisitors: number;
    probableFpVisitors: number;
    totalDevices: number;
    totalTrackedVisits: number;
  };
  visitors: Array<{
    id: string;
    hasGoogle: boolean;
    googleEmail: string | null;
    googleName: string | null;
    consentStatus: string;
    firstSeenAt: string;
    lastSeenAt: string;
    expiresAt: string;
    deviceCount: number;
    visitCount: number;
    distinctIps: number;
    ipList: string[];
    hasProbableFp: boolean;
    devices: Array<{
      deviceId: string;
      matchConfidence: string;
      probableMatchVisitorId: string | null;
      lastIp: string | null;
      lastUa: string | null;
      firstSeenAt: string;
      lastSeenAt: string;
      expiresAt: string;
    }>;
  }>;
};

export const EMPTY_VISITOR_IDENTITY_ANALYTICS: VisitorIdentityAnalytics = {
  totals: {
    uniqueVisitors: 0,
    returningVisitors: 0,
    ipChangedReturningVisitors: 0,
    confirmedReturningVisitors: 0,
    googleLinkedVisitors: 0,
    probableFpVisitors: 0,
    totalDevices: 0,
    totalTrackedVisits: 0,
  },
  visitors: [],
};
