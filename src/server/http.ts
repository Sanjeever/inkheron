export class HttpError extends Error {
  constructor(
    public status: number,
    code: string
  ) {
    super(code)
  }
}
export const json = (
  data: unknown,
  status = 200,
  headers: Record<string, string> = {}
) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'private, no-store', ...headers },
  })
