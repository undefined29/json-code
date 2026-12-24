export const UpdateProblem = Object.freeze({
  Offline: 'offline',
  NoRelease: 'noRelease',
  Damaged: 'damaged',
  OldBrowser: 'oldBrowser',
  NoAccess: 'noAccess',
  Busy: 'busy',
  Disk: 'disk',
});

export class UpdateError extends Error {
  constructor(problem, cause) {
    super(problem, { cause });
    this.name = 'UpdateError';
  }

  static codeOf(error) {
    return Object.values(UpdateProblem).includes(error?.message) ? error.message : UpdateProblem.Disk;
  }
}
