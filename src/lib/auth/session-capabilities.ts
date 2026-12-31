// Wire contract for /api/me/session. The API computes capabilities from current grants.
export type SessionCapabilities = {
  canAccessDashboard: boolean;
  canReadAnalytics: boolean;
  canReadBusinessManagement: boolean;
  canReadRestrictedContentManagement: boolean;
  canReadUserManagement: boolean;
  canManageUserRoles: boolean;
  canManageSecurityCenter: boolean;
  canManageCompetitions: boolean;
  canReadRegistrationPII: boolean;
  canExportRegistrationPII: boolean;
  canAccessClubManagement: boolean;
  canModerateClubContent: boolean;
  /**
   * 官方获奖名单的受限读取能力，按「当前有效 grant + 赛事范围」由 API 下发。
   * 缺失时按无权限处理（fail-closed），Web 不依据角色自行推导。
   */
  canReadOfficialAwards?: boolean;
  canManageOfficialAwards?: boolean;
  /** 仅 null 表示全站授权，不能用通用后台赛事范围代替。 */
  officialAwardsCompetitionIds?: string[] | null;
};
