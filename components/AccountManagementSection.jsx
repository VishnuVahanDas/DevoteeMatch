import Link from "next/link";
import { changePassword, deleteAccount, updateMobileNumber, requestEmailChange } from "@/lib/actions";

function FormField({
  label,
  name,
  type = "text",
  placeholder = "",
  helpText = "",
  required = false,
  autoComplete = "",
  minLength,
  maxLength,
  defaultValue,
}) {
  return (
    <div>
      <label className="block text-sm font-medium mb-1.5">
        {label}
        {required ? <span className="text-[#9B2335]"> *</span> : null}
      </label>
      <input
        name={name}
        type={type}
        placeholder={placeholder}
        required={required}
        autoComplete={autoComplete}
        minLength={minLength}
        maxLength={maxLength}
        defaultValue={defaultValue}
        className="sacred-input w-full rounded-xl px-4 py-3 text-[15px]"
      />
      {helpText ? <p className="mt-1 text-xs text-[#6B5B4F]">{helpText}</p> : null}
    </div>
  );
}

function AlertBanner({ tone = "neutral", children }) {
  const classes = tone === "success"
    ? "border-[#D0E7D3] bg-[#EAF6EC] text-[#16794C]"
    : tone === "danger"
      ? "border-[#E7C8C4] bg-[#FFF7F5] text-[#8D1E31]"
      : "border-[#E8DFD0] bg-white text-[#3F2A1E]";

  return (
    <div className={`rounded-2xl border px-4 py-3 text-sm ${classes}`}>
      {children}
    </div>
  );
}

export default function AccountManagementSection({
  email,
  mobile,
  passwordChanged = false,
  passwordError = "",
  deleteError = "",
  mobileUpdated = false,
  mobileError = "",
  emailChangeRequested = false,
  emailChangeError = "",
  emailChanged = false,
}) {
  return (
    <section className="sacred-card mt-8 rounded-2xl p-8">
      <div className="mb-6">
        <div className="text-xs uppercase tracking-[2px] text-[#9B2335] mb-2">Account Management</div>
        <h2 className="text-2xl font-semibold tracking-tight">Security and account controls</h2>
        <p className="mt-1 text-sm text-[#6B5B4F]">
          Update your contact details, password, or permanently close your DevoteeMatch account.
        </p>
      </div>

      <div className="space-y-3 mb-6">
        {passwordChanged ? (
          <AlertBanner tone="success">Password updated successfully. Other sessions were signed out.</AlertBanner>
        ) : null}
        {passwordError ? (
          <AlertBanner tone="danger">{passwordError}</AlertBanner>
        ) : null}
        {deleteError ? (
          <AlertBanner tone="danger">{deleteError}</AlertBanner>
        ) : null}
        {mobileUpdated ? (
          <AlertBanner tone="success">Mobile number updated successfully.</AlertBanner>
        ) : null}
        {mobileError ? (
          <AlertBanner tone="danger">{mobileError}</AlertBanner>
        ) : null}
        {emailChangeRequested ? (
          <AlertBanner tone="success">
            If that address isn&apos;t already in use, we sent a confirmation link to it. Your current email stays active until you verify the link.
          </AlertBanner>
        ) : null}
        {emailChangeError ? (
          <AlertBanner tone="danger">{emailChangeError}</AlertBanner>
        ) : null}
        {emailChanged ? (
          <AlertBanner tone="success">Your email address has been verified and updated.</AlertBanner>
        ) : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-2 mb-6">
        <form action={updateMobileNumber} className="rounded-2xl border border-[#E8DFD0] bg-[#FFFDF8] p-6">
          <div className="mb-5">
            <h3 className="text-lg font-semibold tracking-tight">Mobile Number</h3>
            <p className="mt-1 text-sm text-[#6B5B4F]">
              Only you and Temple Admin can see this. Used for account contact purposes.
            </p>
          </div>

          <FormField
            label="Mobile Number"
            name="mobile"
            type="tel"
            placeholder="9876543210"
            defaultValue={mobile || ""}
            required
            autoComplete="tel"
            helpText="10-digit Indian mobile number starting with 6, 7, 8, or 9."
          />

          <div className="mt-6">
            <button
              type="submit"
              className="sacred-button sacred-button-primary rounded-full px-6 py-3 text-sm font-medium"
            >
              Update Mobile Number
            </button>
          </div>
        </form>

        <form action={requestEmailChange} className="rounded-2xl border border-[#E8DFD0] bg-[#FFFDF8] p-6">
          <div className="mb-5">
            <h3 className="text-lg font-semibold tracking-tight">Email Address</h3>
            <p className="mt-1 text-sm text-[#6B5B4F]">
              Only you and Temple Admin can see this.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Current Email</label>
              <input
                type="email"
                value={email || ""}
                disabled
                className="sacred-input w-full rounded-xl px-4 py-3 text-[15px] opacity-70"
              />
            </div>
            <FormField
              label="New Email"
              name="newEmail"
              type="email"
              placeholder="new-address@example.com"
              required
              autoComplete="email"
            />
          </div>

          <p className="mt-4 text-xs text-[#6B5B4F]">
            Your email will change only after you verify the link sent to your new email address.
          </p>

          <div className="mt-6">
            <button
              type="submit"
              className="sacred-button sacred-button-primary rounded-full px-6 py-3 text-sm font-medium"
            >
              Send Verification Link
            </button>
          </div>
        </form>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <form action={changePassword} className="rounded-2xl border border-[#E8DFD0] bg-[#FFFDF8] p-6">
          <div className="mb-5">
            <h3 className="text-lg font-semibold tracking-tight">Change Password</h3>
            <p className="mt-1 text-sm text-[#6B5B4F]">
              Use a strong new password. Other sessions will be signed out automatically.
            </p>
          </div>

          <div className="space-y-4">
            <FormField
              label="Current Password"
              name="currentPassword"
              type="password"
              required
              autoComplete="current-password"
            />
            <FormField
              label="New Password"
              name="newPassword"
              type="password"
              required
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              helpText="Use at least 8 characters."
            />
            <FormField
              label="Confirm New Password"
              name="confirmPassword"
              type="password"
              required
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
            />
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="sacred-button sacred-button-primary rounded-full px-6 py-3 text-sm font-medium"
            >
              Update Password
            </button>
            <Link href="/forgot-password" className="text-sm font-medium text-[#9B2335] hover:underline">
              Forgot current password?
            </Link>
          </div>
        </form>

        <form action={deleteAccount} className="rounded-2xl border border-[#E7C8C4] bg-[#FFF7F5] p-6">
          <div className="mb-5">
            <h3 className="text-lg font-semibold tracking-tight text-[#8D1E31]">Delete Account Permanently</h3>
            <p className="mt-1 text-sm text-[#7C4D4A]">
              This removes your profile, matches, sessions, and auth records. The action cannot be undone.
            </p>
          </div>

          <div className="space-y-4">
            <FormField
              label="Confirm Email"
              name="confirmEmail"
              type="email"
              placeholder={email || "you@example.com"}
              required
              autoComplete="email"
              helpText="Type the email on this account exactly."
            />
            <FormField
              label="Current Password"
              name="currentPassword"
              type="password"
              required
              autoComplete="current-password"
              helpText="We verify your password before deleting the account."
            />
            <label className="flex items-start gap-3 rounded-2xl border border-[#E7C8C4] bg-white px-4 py-3">
              <input
                type="checkbox"
                name="confirmDelete"
                required
                className="mt-1 w-4 h-4 accent-[#9B2335]"
              />
              <span className="text-sm leading-6 text-[#3F2A1E]">
                I understand this action is permanent and cannot be undone.
              </span>
            </label>
          </div>

          <button
            type="submit"
            className="mt-6 inline-flex items-center justify-center rounded-full bg-[#8D1E31] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-[#721625]"
          >
            Delete Account Permanently
          </button>
        </form>
      </div>
    </section>
  );
}
