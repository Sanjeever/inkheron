export async function deriveReaderKey(password: string, salt: string) {
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  )
  const result = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: encoder.encode('inkheron:article:' + salt),
      iterations: 600000,
    },
    key,
    256
  )
  return {
    salt,
    proof: Array.from(new Uint8Array(result), byte =>
      byte.toString(16).padStart(2, '0')
    ).join(''),
  }
}
