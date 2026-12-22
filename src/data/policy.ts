// The privacy page exists only when src/content/policy/privacy.md says "approved: true".
// Until then the draft is git-ignored, and only the local dev server shows it.
const files = import.meta.glob('../content/policy/privacy.md', { eager: true }) as Record<string, any>;
export const policy = Object.values(files)[0] ?? null;
export const policyApproved = policy?.frontmatter?.approved === true;
export const policyLive = Boolean(policy) && (policyApproved || import.meta.env.DEV);
