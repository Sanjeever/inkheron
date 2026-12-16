import { api } from './api'

export async function enroll(
  username: string,
  password: string,
  options: { setup_key?: FormDataEntryValue; code?: string }
) {
  const { client, ready } = await import('@serenity-kit/opaque')
  await ready
  const start = client.startRegistration({ password })
  const { response } = await api<{ response: string }>(
    options.setup_key ? 'auth/register' : 'auth/enroll',
    'POST',
    {
      username,
      ...options,
      message: start.registrationRequest,
    }
  )
  const { registrationRecord } = client.finishRegistration({
    clientRegistrationState: start.clientRegistrationState,
    registrationResponse: response,
    password,
  })
  return registrationRecord
}
export async function prove(username: string, password: string) {
  const { client, ready } = await import('@serenity-kit/opaque')
  await ready
  const start = client.startLogin({ password })
  const { id, response } = await api<{ id: string; response: string }>(
    'auth/login',
    'POST',
    { username, message: start.startLoginRequest }
  )
  const result = client.finishLogin({
    password,
    clientLoginState: start.clientLoginState,
    loginResponse: response,
  })
  if (!result) throw new Error('credentials')
  return { id, message: result.finishLoginRequest }
}
