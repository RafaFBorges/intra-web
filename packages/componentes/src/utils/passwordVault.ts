// Cofre de senhas do navegador.
//
// A senha digitada nunca fica em texto no campo nem no estado do formulário: ela vira um token
// cifrado com uma chave gerada ao carregar a página. A chave não é exportável, nunca vai para o
// bundle nem para o storage e some ao recarregar, então o token só tem sentido dentro daquela sessão.
//
// Limites: protege contra exposição acidental (estado do formulário, dumps, logs). Não protege contra
// código malicioso rodando na própria página, porque a página precisa recuperar a senha para enviá-la
// (sobre HTTPS). A senha em texto existe apenas dentro das funções abaixo, de passagem.

const PREFIX = 'pw1.'
const ALGORITHM = 'AES-CBC'

interface Session {
  key: CryptoKey
  iv: Uint8Array
}

let sessionPromise: Promise<Session> | null = null

// Mesmo IV durante toda a sessão: o mesmo texto gera o mesmo token, então "senha" e "confirmar senha"
// podem ser comparadas pelo token sem abrir nenhuma das duas.
// ATENÇÃO: quem compara tokens (ex.: a página de cadastro) depende disto. Se um dia o IV passar a ser
// aleatório por token, essa comparação falha sem erro visível e precisa passar a abrir os dois valores
function getSession(): Promise<Session> {
  if (!sessionPromise)
    sessionPromise = crypto.subtle
      .generateKey({ name: ALGORITHM, length: 256 }, false, ['encrypt', 'decrypt'])
      .then((key) => ({ key, iv: crypto.getRandomValues(new Uint8Array(16)) }))

  return sessionPromise
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++)
    binary += String.fromCharCode(bytes[i])

  return btoa(binary)
}

function fromBase64(text: string): Uint8Array {
  const binary = atob(text)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++)
    bytes[i] = binary.charCodeAt(i)

  return bytes
}

export function isSealedPassword(value: string): boolean {
  return value.startsWith(PREFIX)
}

// Texto vazio continua vazio: assim "campo sem senha" segue sendo ''
export async function sealPassword(plain: string): Promise<string> {
  if (plain === '')
    return ''

  const { key, iv } = await getSession()
  const encrypted = await crypto.subtle.encrypt(
    { name: ALGORITHM, iv: iv.buffer as ArrayBuffer },
    key,
    new TextEncoder().encode(plain).buffer as ArrayBuffer
  )

  return PREFIX + toBase64(new Uint8Array(encrypted))
}

// Só deve ser chamada no momento de enviar a senha ao servidor
export async function openPassword(token: string): Promise<string> {
  if (token === '')
    return ''

  if (!isSealedPassword(token))
    throw new Error('Value is not a sealed password')

  const { key, iv } = await getSession()
  const decrypted = await crypto.subtle.decrypt(
    { name: ALGORITHM, iv: iv.buffer as ArrayBuffer },
    key,
    fromBase64(token.slice(PREFIX.length)).buffer as ArrayBuffer
  )

  return new TextDecoder().decode(decrypted)
}

// Decifra só de passagem: a senha em texto vive dentro desta função e só o resultado volta
export async function validatePassword(token: string, validate: (plain: string) => boolean): Promise<boolean> {
  try {
    return validate(await openPassword(token))
  } catch {
    return false
  }
}
