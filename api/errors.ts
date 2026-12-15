export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}
export function missing(resource: string): never {
  throw new HttpError(404, 'NOT_FOUND', resource + ' not found')
}
