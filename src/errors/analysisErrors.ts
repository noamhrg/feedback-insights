// An analysis failure whose message is safe to show to clients. The original error, with its
// details, travels as `cause` so the server log keeps it.
export class AnalysisFailedError extends Error {
  constructor(safeMessage: string, options?: ErrorOptions) {
    super(safeMessage, options);
    this.name = new.target.name;
  }
}
