/**
 * Instagram publishing and reading run on the Instagram Graph API and expect
 * an Instagram scoped token. The stored credential is the Page token, so the
 * scoped token is requested first and the stored one is used as a fallback.
 *
 * The helper lives on its own so the publisher and the engagement reader ask
 * for the token in the same way.
 */
export async function resolveInstagramToken(account: {
  accessToken: string
}): Promise<string> {
  try {
    const { getOAuthClientConfig } = await import('../oauth/client')
    const config = getOAuthClientConfig('instagram')
    const url = new URL('https://graph.instagram.com/access_token')
    url.searchParams.set('grant_type', 'ig_exchange_token')
    url.searchParams.set('client_secret', config.clientSecret)
    url.searchParams.set('access_token', account.accessToken)
    const response = await fetch(url.toString(), {
      signal: AbortSignal.timeout(20_000),
      cache: 'no-store',
    })
    const payload = (await response.json()) as { access_token?: string }
    if (payload?.access_token) return payload.access_token
  } catch {
    // The stored Page token still works for the Instagram Graph endpoints.
  }
  return account.accessToken
}
