// Field limits for agents and versions, shared by the forms (maxLength) and the server-side checks.
// The database allows a little more (migration 0001), so these are the ones that bite.

export const LIMITS = { name: 80, description: 400, label: 30, notes: 600 } as const;
