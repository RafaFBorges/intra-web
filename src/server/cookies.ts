// Nomes dos cookies da sessão. Ficam num arquivo sem dependências para o middleware poder importar sem puxar o resto do servidor.
// Os nomes são diferentes dos do Minhas Contas Web: cookies não separam portas, e os dois apps rodam em localhost no desenvolvimento
export const ACCESS_COOKIE = 'iw_at'
export const REFRESH_COOKIE = 'iw_rt'
export const USER_COOKIE = 'iw_user'
