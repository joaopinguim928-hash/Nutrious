declare const process: { env: Record<string, string | undefined> }

const response = (message: string, status: number) => Response.json({ message }, { status, headers: { 'Cache-Control': 'no-store' } })

export default {
  async fetch(request: Request): Promise<Response> {
    const env = process.env
    const endpoint = (env.APPWRITE_ENDPOINT || env.VITE_APPWRITE_ENDPOINT)?.replace(/\/$/, '')
    const project = env.APPWRITE_PROJECT_ID || env.VITE_APPWRITE_PROJECT_ID
    const database = env.VITE_APPWRITE_DATABASE_ID
    const table = env.VITE_APPWRITE_TABLE_ID
    if (!endpoint || !project || !database || !table) return response('Appwrite não configurado na Vercel.', 503)

    const url = new URL(request.url)
    const origin = request.headers.get('origin')
    if (origin && origin !== url.origin) return response('Origem não permitida.', 403)
    const path = url.searchParams.get('path') || ''
    const rowBase = `/tablesdb/${encodeURIComponent(database)}/tables/${encodeURIComponent(table)}/rows`
    const rowId = path.startsWith(`${rowBase}/`) ? path.slice(rowBase.length + 1) : ''
    const rowPath = path === rowBase || Boolean(rowId && /^[A-Za-z0-9_-]+$/.test(rowId))
    const allowed =
      (path === '/account' && ['GET', 'POST'].includes(request.method)) ||
      (path === '/account/sessions/email' && request.method === 'POST') ||
      (path === '/account/sessions/current' && request.method === 'DELETE') ||
      (path === '/account/jwts' && request.method === 'POST') ||
      (rowPath && (path === rowBase ? request.method === 'POST' : ['GET', 'PATCH'].includes(request.method)))
    if (!allowed) return response('Rota não permitida.', 404)

    try {
      const upstream = await fetch(`${endpoint}${path}`, {
        method: request.method,
        headers: {
          'X-Appwrite-Project': project,
          'Content-Type': 'application/json',
          ...(request.headers.get('cookie') ? { Cookie: request.headers.get('cookie')! } : {})
        },
        ...(request.method === 'GET' || request.method === 'DELETE' ? {} : { body: await request.text() })
      })
      const headers = new Headers({ 'Content-Type': upstream.headers.get('content-type') || 'application/json', 'Cache-Control': 'no-store' })
      for (const cookie of upstream.headers.getSetCookie()) {
        headers.append('Set-Cookie', cookie.replace(/;\s*Domain=[^;]*/ig, '').replace(/;\s*Path=[^;]*/ig, '') + '; Path=/; Secure')
      }
      return new Response(upstream.status === 204 ? null : await upstream.text(), { status: upstream.status, headers })
    } catch {
      return response('Não foi possível conectar ao Appwrite. Tente novamente.', 502)
    }
  }
}
