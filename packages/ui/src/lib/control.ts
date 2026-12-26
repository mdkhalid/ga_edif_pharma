/**
 * The chrome shared by every text-entry control in the system: `Input`,
 * `Select` and `Textarea`.
 *
 * One copy lives here because the apps used to carry their own. Before this
 * package gained the select primitive, both web apps held thirty-odd
 * hand-pasted variants of these classes across screens — thirteen separate
 * `SELECT_CLASS` constants alone, in three drifted shapes (some `ring`, some
 * `border`, some with no focus outline, some with no disabled states). A
 * token change now lands once, in one file, for every control.
 */
export const CONTROL_RING =
  'rounded-[var(--radius-control)] bg-white text-sm text-slate-900 ' +
  'ring-1 ring-inset ring-slate-300 placeholder:text-slate-400 ' +
  'focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-brand-700 ' +
  'disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500';

/**
 * The invalid treatment. Applied after `CONTROL_RING` so that `cn`'s merge
 * keeps it: the danger ring and outline must win over the resting ones.
 */
export const CONTROL_INVALID = 'ring-danger-500 focus:outline-danger-500';
