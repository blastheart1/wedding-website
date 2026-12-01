// Admin sign-in: the session lengths, the safe "where to go next" rule, and the shape of the login route and page.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')

const root = path.join(__dirname, '..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')
function load(relative) {
  const output = ts.transpileModule(read(relative), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText
  const module = { exports: {} }
  vm.runInNewContext(output, { module, exports: module.exports, require, Math, Number, JSON, URL }, { filename: relative })
  return module.exports
}

const session = load('src/lib/auth-session.ts')

test('session: ticked keeps the guest in for 30 days, cookie and token alike', () => {
  const kept = session.sessionLength(true)
  assert.equal(kept.cookieMaxAge, 30 * 24 * 60 * 60)
  assert.equal(kept.tokenSeconds, 30 * 24 * 60 * 60)
  assert.equal(kept.cookieMaxAge, kept.tokenSeconds, 'cookie and token never disagree')
})

test('session: unticked is a browser-session cookie and a 12-hour token', () => {
  const short = session.sessionLength(false)
  assert.equal(short.cookieMaxAge, undefined, 'no Max-Age: gone when the browser closes')
  assert.equal(short.tokenSeconds, 12 * 60 * 60)
})

test('session: anything that is not exactly true is treated as unticked, and nothing exceeds 30 days', () => {
  for (const odd of [undefined, null, 'true', 1, 'yes', {}, [], 0, NaN, 'on']) {
    const length = session.sessionLength(odd)
    assert.equal(length.cookieMaxAge, undefined, String(odd))
    assert.equal(length.tokenSeconds, 12 * 60 * 60, String(odd))
  }
  assert.ok(session.REMEMBER_SECONDS <= 30 * 24 * 60 * 60)
})

test('next: only plain admin paths are accepted, so it can never become an open redirect', () => {
  const ok = ['/admin', '/admin/invitations', '/admin/seating', '/admin/story/edit-1']
  for (const value of ok) assert.equal(session.safeAdminPath(value), value, value)
  const bad = [
    'https://evil.example', '//evil.example', '/\\evil.example', '/admin//evil.example', '/admin/../x', '/admin/%2e%2e/x', '/admin/..%2fx',
    '/other', '/', '', 'admin/invitations', 'javascript:alert(1)', '/admin?x=1', '/admin#frag', '/admin/inv itations', '/admin/\u0000',
    '/admin/login', '/admin/login/', '/adminx', '/ADMIN/x', `/admin/${'a'.repeat(300)}`, 42, null, undefined, {}, ['/admin'],
  ]
  for (const value of bad) assert.equal(session.safeAdminPath(value), '/admin', String(value))
})

test('next: the login address for a page keeps only a safe path', () => {
  assert.equal(session.loginUrlFor('/admin/seating'), '/admin/login?next=%2Fadmin%2Fseating')
  assert.equal(session.loginUrlFor('/admin/login'), '/admin/login')
  assert.equal(session.loginUrlFor('https://evil.example'), '/admin/login')
  assert.equal(session.loginUrlFor('/admin'), '/admin/login')
  assert.equal(session.loginUrlFor(undefined), '/admin/login')
})

test('route: the server decides the lifetime, validates the body, and keeps the cookie flags', () => {
  const route = read('src/app/api/admin/login/route.ts')
  assert.match(route, /sessionLength\(/)
  assert.match(route, /signAdminToken\(length\.tokenSeconds\)/)
  assert.match(route, /httpOnly: true/)
  assert.match(route, /sameSite: 'lax'/)
  assert.match(route, /secure: process\.env\.NODE_ENV === 'production'/)
  assert.match(route, /maxAge: length\.cookieMaxAge/)
  assert.match(route, /status: 401/)
  assert.ok(!/console\.log/.test(route))
  const auth = read('src/lib/auth.ts')
  assert.match(auth, /signAdminToken\(seconds/)
  assert.match(auth, /await jwtVerify\(token, getSecret\(\)\)/, 'verification is unchanged')
  assert.match(auth, /bcrypt\.compare\(plain, hash\)/, 'password check is unchanged')
})

test('page: autofill counts, a full page load follows sign-in, remember me is offered, password managers get a username', () => {
  const page = read('src/app/admin/login/page.tsx')
  assert.ok(!/disabled=\{checking \|\| !password\}/.test(page), 'the button is not tied to typed state')
  assert.ok(!/useState\(''\)[\s\S]{0,40}setPassword/.test(page), 'the password is read from the form, not React state')
  assert.match(page, /new FormData\(event\.currentTarget\)/)
  assert.match(page, /window\.location\.assign\(safeAdminPath\(/)
  assert.ok(!/router\.push\('\/admin'\)/.test(page), 'no soft navigation after sign-in')
  assert.match(page, /name="remember"[\s\S]{0,80}defaultChecked/)
  assert.match(page, /autoComplete="username"/)
  assert.match(page, /autoComplete="current-password"/)
  assert.match(page, /Keep me signed in/)
  assert.match(page, /min-h-\[44px\]/, 'tap target')
  const shell = read('src/app/admin/_ui/AdminShell.tsx')
  assert.match(shell, /window\.location\.assign\('\/admin\/login'\)/, 'sign-out is a full page load too')
  for (const file of ['src/app/admin/_lib/api.ts', 'src/app/admin/(panel)/seating/_components/api.ts', 'src/app/admin/(panel)/invitations/_components/api.ts']) {
    assert.match(read(file), /window\.location\.assign\(loginUrlFor\(window\.location\.pathname\)\)/, file)
  }
})
