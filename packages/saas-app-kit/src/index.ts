// Shared building blocks reused across episodes. Empty on purpose: a part moves here
// only after a second episode needs it, so each module has two real users.
//
// Planned areas:
//   - auth:      sign-in and session handling
//   - audit-log: who did what, when
//   - ai:        one interface over AI model calls (provider, model, token accounting)
export {};
