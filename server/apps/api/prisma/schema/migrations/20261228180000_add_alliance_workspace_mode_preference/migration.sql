-- Add workspace mode onboarding preference columns for Upward Alliance profiles
ALTER TABLE "upward_alliance_pm_profile"
  ADD COLUMN IF NOT EXISTS "selectedWorkspaceMode" VARCHAR(16),
  ADD COLUMN IF NOT EXISTS "workspaceModeSelectedAt" TIMESTAMP(3);
