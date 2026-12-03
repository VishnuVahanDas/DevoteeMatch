/**
 * Minimal admin audit logger.
 * Logs admin actions to console with timestamp for production logging.
 * In production, these should be sent to a proper logging service (Sentry, DataDog, etc.)
 * or stored in a dedicated audit_log table.
 */

const LOG_PREFIX = '[ADMIN-AUDIT]';

/**
 * Log an admin action for audit trail purposes.
 *
 * @param {object} params
 * @param {string} params.adminId - The ID of the admin performing the action
 * @param {string} params.adminEmail - The email of the admin
 * @param {string} params.action - A short action descriptor (e.g. "approve_profile", "view_profile")
 * @param {string} params.targetId - The ID of the user/profile being acted upon
 * @param {string} [params.details] - Optional additional context
 */
export function logAdminAction({ adminId, adminEmail, action, targetId, details = '' }) {
  const timestamp = new Date().toISOString();
  const logEntry = {
    timestamp,
    type: 'admin_audit',
    adminId,
    adminEmail,
    action,
    targetId,
    details,
  };

  // Always log to console with structured format for log aggregators
  console.log(
    `${LOG_PREFIX} ${JSON.stringify(logEntry)}`
  );

  // In production, you would also:
  // - Send to a logging service (e.g., Sentry, DataDog, LogTail)
  // - Store in a dedicated audit_log database table
  // - Alert on suspicious patterns (e.g., mass approval, off-hours access)
}

/**
 * Log an admin viewing a specific user profile.
 */
export function logAdminProfileView(admin, targetUserId) {
  logAdminAction({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'view_profile',
    targetId: targetUserId,
    details: 'Admin viewed full profile details including questionnaire data',
  });
}

/**
 * Log an admin approving a temple profile.
 */
export function logAdminProfileApproval(admin, targetUserId, targetEmail) {
  logAdminAction({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'approve_profile',
    targetId: targetUserId,
    details: `Approved profile for temple_verified status (${targetEmail})`,
  });
}

/**
 * Log an admin reverting a profile from temple_verified back to the review queue.
 */
export function logAdminProfileUnverify(admin, targetUserId, targetEmail) {
  logAdminAction({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'unverify_profile',
    targetId: targetUserId,
    details: `Reverted profile from temple_verified status back to review queue (${targetEmail})`,
  });
}

/**
 * Log an admin permanently deleting a profile/account.
 */
export function logAdminProfileDeletion(admin, targetUserId, targetEmail) {
  logAdminAction({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'permanent_delete_profile',
    targetId: targetUserId,
    details: `Permanently deleted account (${targetEmail})`,
  });
}

/**
 * Log an admin downloading a devotee's profile as a PDF.
 */
export function logAdminProfilePdfDownload(admin, targetUserId, targetEmail) {
  logAdminAction({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'download_profile_pdf',
    targetId: targetUserId,
    details: `Downloaded PDF profile export (${targetEmail})`,
  });
}

/**
 * Log an admin resolving a user report (marking it action-taken or dismissed).
 */
export function logAdminReportResolution(admin, reportId, resolutionStatus, reportedUserId) {
  logAdminAction({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'resolve_report',
    targetId: reportId,
    details: `Report resolved as ${resolutionStatus} (reported user: ${reportedUserId})`,
  });
}

/**
 * Log an admin enabling or disabling messaging access for a user.
 */
export function logAdminMessagingToggle(admin, targetUserId, targetEmail, enabled, reason) {
  logAdminAction({
    adminId: admin.id,
    adminEmail: admin.email,
    action: enabled ? 'enable_messaging' : 'disable_messaging',
    targetId: targetUserId,
    details: enabled
      ? `Re-enabled messaging for ${targetEmail}`
      : `Disabled messaging for ${targetEmail}${reason ? ` (reason: ${reason})` : ''}`,
  });
}

/**
 * Log an admin suggesting a profile to a user ("Recommended by Temple").
 */
export function logAdminProfileSuggestion(admin, suggestedToUserId, suggestedProfileId) {
  logAdminAction({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'suggest_profile',
    targetId: suggestedToUserId,
    details: `Suggested profile ${suggestedProfileId} to user ${suggestedToUserId}`,
  });
}

/**
 * Log an admin approving or rejecting edits a verified devotee made to their profile.
 */
export function logAdminProfileChangesReview(admin, targetUserId, targetEmail, action, details = '') {
  logAdminAction({
    adminId: admin.id,
    adminEmail: admin.email,
    action,
    targetId: targetUserId,
    details: `${details} (${targetEmail})`.trim(),
  });
}

/**
 * Log a temple admin launching the site, or switching maintenance mode on/off.
 */
export function logAdminSiteStatusChange(admin, action, details = '') {
  logAdminAction({
    adminId: admin.id,
    adminEmail: admin.email,
    action,
    targetId: 'site',
    details,
  });
}
