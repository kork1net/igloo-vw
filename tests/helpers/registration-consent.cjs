const { legalVersions } = require('../../shared/registration-consent.js');
// Unrelated network fixtures run without the release's first-deploy update lock.
process.env.VW_UPDATE_MODE_DEFAULT_ENABLED ??= 'false';

// Explicit consent for unrelated account fixtures. Consent-specific tests build
// their own payloads and exercise missing, stale and false declarations.
module.exports = Object.freeze({ rulesAccepted: true, privacyAccepted: true,
    rulesVersion: legalVersions.rules, privacyVersion: legalVersions.privacy,
    guardianDeclared: true });
