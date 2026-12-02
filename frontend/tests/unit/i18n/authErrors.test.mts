import assert from "node:assert/strict";
import { test } from "node:test";
import { createTranslator } from "next-intl";
import { readFileSync } from "node:fs";
import { requestErrorKey } from "../../../src/i18n/requestError.ts";
import { emailIssue, nameIssue, passwordIssue } from "../../../src/lib/authValidation.ts";

const catalogs = Object.fromEntries(["en", "pt-PT"].map(locale => [locale, JSON.parse(readFileSync(new URL(`../../../messages/${locale}.json`, import.meta.url), "utf8"))]));

test("account remedies survive HTTP status, operation fallback and both locale renders", () => {
  const remedies = {
    ACCOUNT_PENDING_APPROVAL: "accountPendingApproval", ACCOUNT_NOT_APPROVED: "accountNotApproved",
    TEMPORARY_PASSWORD_EXPIRED: "temporaryPasswordExpired", INCORRECT_CURRENT_PASSWORD: "incorrectCurrentPassword",
    INVALID_NEW_PASSWORD: "invalidNewPassword", PASSWORD_CONFIRMATION_MISMATCH: "passwordConfirmationMismatch",
    PASSWORD_UNCHANGED: "passwordUnchanged", PASSWORD_CHANGE_REQUIRED: "passwordChangeRequired",
    PROFILE_COMPLETION_REQUIRED: "profileCompletionRequired", ORGANIZATION_ACCESS_REQUIRED: "organizationAccessRequired",
    USER_NOT_FOUND: "userNotFound", EMAIL_ALREADY_EXISTS: "emailAlreadyExists", ORGANIZATION_ALREADY_EXISTS: "organizationAlreadyExists",
    ORGANIZATION_REQUIRED: "organizationRequired", ORGANIZATION_NOT_FOUND: "organizationNotFound", ACCOUNT_AFFILIATION_FIXED: "affiliationFixed",
    INVITATION_SELECTION_CONFLICT: "invitationSelectionConflict", ORGANIZATION_SELECTION_CONFLICT: "organizationSelectionConflict",
    INVITATION_EXISTING_ACCOUNT: "invitationExistingAccount", INVITATION_WRONG_RECIPIENT: "invitationWrongRecipient",
    INVITATION_NOT_PENDING: "invitationNotPending", INVALID_INVITATION: "invitationInvalid", INVITATION_NOT_FOUND: "invitationNotFound",
    ACCOUNT_REJECTED: "accountRejected",
  } as const;
  for (const [code, key] of Object.entries(remedies)) {
    const storedIssue = requestErrorKey({ response: { status: 401, data: { errorCode: code, message: "Private diagnostic" } } }, "registrationFailed");
    assert.equal(storedIssue, key);
    const renders = (["en", "pt-PT"] as const).map(locale => createTranslator({ locale, messages: catalogs[locale], namespace: "errors" })(storedIssue));
    assert.notEqual(renders[0], renders[1]);
    assert.ok(renders.every(text => !text.includes("Private diagnostic")));
  }
  assert.equal(requestErrorKey({ errorCode: "REGISTRATION_SUBMITTED" }, "registrationFailed"), "registrationFailed");
});

test("password policy counts UTF-8 bytes separately from character length", () => {
  assert.equal(passwordIssue("a".repeat(12)), null);
  assert.equal(passwordIssue("a".repeat(72)), null);
  assert.equal(passwordIssue("a".repeat(11)), "invalidNewPassword");
  assert.equal(passwordIssue("a".repeat(73)), "invalidNewPassword");
  assert.equal(passwordIssue("á".repeat(36)), null);
  assert.equal(passwordIssue("á".repeat(37)), "invalidNewPassword");
  assert.equal(passwordIssue("🔒".repeat(18)), null);
  assert.equal(passwordIssue("🔒".repeat(19)), "invalidNewPassword");
  assert.equal(passwordIssue(" ".repeat(12)), "invalidNewPassword");
});

test("required profile and registration validation provides stable issues", () => {
  assert.equal(nameIssue("   "), "nameRequired");
  assert.equal(nameIssue("A".repeat(256)), "nameRequired");
  assert.equal(nameIssue(" João Silva "), null);
  assert.equal(emailIssue(" "), "emailRequired");
  assert.equal(emailIssue("bad@"), "emailInvalid");
  assert.equal(emailIssue("a".repeat(250) + "@example.test"), "emailInvalid");
  assert.equal(emailIssue("alex@example.test"), null);
  assert.equal(emailIssue("alex@localhost"), null);
});
