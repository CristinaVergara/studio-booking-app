"""Pruebas de la API contra wrangler dev (localhost:8787)."""
import requests, sys, io
B = 'http://localhost:8787'
H = {'x-ck': '1'}
ADMIN = 'owner@example.com'
fails = []
def check(cond, msg):
    print(('OK   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

def login(email, name=''):
    s = requests.Session()
    r = s.post(B + '/api/auth/start', json={'email': email}, headers=H).json()
    if r.get('needName'):
        r = s.post(B + '/api/auth/start', json={'email': email, 'name': name}, headers=H).json()
    code = r['devCode']
    r = s.post(B + '/api/auth/verify', json={'email': email, 'code': code}, headers=H)
    assert r.ok, r.text
    return s

def state(s): return s.get(B + '/api/state').json()
def cmd(s, t, **a): return s.post(B + '/api/cmd', json={'type': t, 'args': a}, headers=H)

run = sys.argv[1] if len(sys.argv) > 1 else 'x'
# seguridad básica
check(requests.get(B + '/api/state').status_code == 401, 'sin sesión no hay datos')
check(requests.post(B + '/api/auth/start', json={'email': 'a@b.cl'}).status_code == 403, 'POST sin cabecera x-ck se rechaza')
s0 = requests.Session(); s0.post(B + '/api/auth/start', json={'email': f'bad{run}@t.cl', 'name': 'X'}, headers=H)
bad = [s0.post(B + '/api/auth/verify', json={'email': f'bad{run}@t.cl', 'code': '000000'}, headers=H).status_code for _ in range(6)]
check(bad[-1] == 429, f'código incorrecto se bloquea tras 5 intentos ({bad})')

A = login(f'ana{run}@test.cl', 'Ana Prueba')
Bs = login(f'bea{run}@test.cl', 'Bea Prueba')
adm = login(ADMIN)
sa = state(A); check(sa['role'] == 'student' and sa['D']['me'], 'alumna entra como alumna')
check(state(adm)['role'] == 'admin', 'Catherine entra como administradora')
D = sa['D']
check([p['days'] for p in D['plans']] == [45, 90, 180] and D['settings']['cancelHours'] == 24, 'planes 45/90/180 días y cancelación 24 h')
check(all(s['cap'] == 12 for s in D['sessions']), '12 cupos por clase')
names = sorted({(s['date'], s['start']) for s in D['sessions']})
check(len(D['sessions']) > 10, f'clases generadas: {len(D["sessions"])}')

# reservar sin plan
fut = [s for s in D['sessions'] if s['status'] == 'scheduled' and s['date'] > D['sessions'][0]['date']]
s_far = sorted([s for s in D['sessions'] if s['discId'] == 2], key=lambda s: s['date'] + s['start'])[-1]
check(cmd(A, 'book', sid=s_far['id']).json()['out']['r'] == 'noplan', 'sin plan no puede reservar')
# alumna no puede usar comandos del panel
check(cmd(A, 'approve', pid=1).status_code == 409, 'alumna no puede aprobar pagos')
check(cmd(A, 'gift', mid=1).status_code == 409, 'alumna no puede regalar clases')

# transferencia con comprobante
png = b'\x89PNG\r\n\x1a\n' + b'0' * 200
r = A.post(B + '/api/transfer', headers=H, data={'planId': 1, 'discId': 2}, files={'file': ('comprobante.png', io.BytesIO(png), 'image/png')})
check(r.ok, 'alumna sube comprobante')
pid = r.json()['out']['paymentId']
r = A.post(B + '/api/transfer', headers=H, data={'planId': 1, 'discId': 2}, files={'file': ('x.exe', io.BytesIO(b'MZ'), 'application/x-msdownload')})
check(r.status_code == 400, 'rechaza archivos que no son foto o PDF')
check(A.get(B + f'/api/receipt/{pid}').status_code == 200, 'la alumna ve su propio comprobante')
check(Bs.get(B + f'/api/receipt/{pid}').status_code == 404, 'otra alumna NO ve el comprobante')
check(adm.get(B + f'/api/receipt/{pid}').status_code == 200, 'Catherine ve el comprobante')
check(cmd(adm, 'approve', pid=pid).ok, 'Catherine aprueba')
check(cmd(adm, 'approve', pid=pid).status_code == 409, 'no se puede aprobar dos veces')
mems = state(A)['D']['memberships']
check(len(mems) == 1 and mems[0]['total'] == 4, 'plan mensual activo con 4 clases')
from datetime import date, timedelta
check(mems[0]['exp'] == (date.fromisoformat(mems[0]['start']) + timedelta(days=45)).isoformat(), 'vence a los 45 días')

# reservar y cancelar (clase lejana: > 24 h)
r = cmd(A, 'book', sid=s_far['id']).json(); check(r['out']['r'] == 'ok', 'reserva confirmada')
check(cmd(A, 'book', sid=s_far['id']).json()['out']['r'] == 'ya', 'no reserva dos veces la misma clase')
bid = [b for b in r['D']['bookings'] if b['studentId'] == r['D']['me'] and b['sessionId'] == s_far['id']][0]['id']
# privacidad: B no ve datos de A
sb = state(Bs)['D']
check(len(sb['students']) == 1 and all(b['studentId'] in (0, sb['me']) for b in sb['bookings']), 'otra alumna no ve nombres ni reservas ajenas')
check(not sb['payments'] and all(n['studentId']==sb['me'] for n in sb['notices']), 'otra alumna no ve pagos ni avisos ajenos')
check(cmd(Bs, 'cancelbook', bid=bid).status_code == 409, 'otra alumna no puede cancelar la reserva de Ana')
r = cmd(A, 'cancelbook', bid=bid).json(); check(r['out']['r'] is True, 'cancelación con más de 24 h devuelve la clase')
check(state(A)['D']['memberships'][0]['used'] == 0, 'clase devuelta al plan')

# cupos: 12 + lista de espera
sess_id = s_far['id']
others = [login(f'c{i}{run}@test.cl', f'Alumna {i}') for i in range(13)]
for i, s in enumerate(others):
    st = state(s)['D']['me']; cmd(adm, 'manual', st=st, plan=1, disc=2)
res = [cmd(s, 'book', sid=sess_id).json()['out']['r'] for s in others]
check(res.count('ok') == 12 and res[-1] == 'wait', f'12 cupos y la 13.ª queda en espera ({res.count("ok")} ok, última {res[-1]})')
# se libera un cupo -> pasa la de la espera
b0 = [b for b in state(others[0])['D']['bookings'] if b['studentId'] == state(others[0])['D']['me'] and b['sessionId'] == sess_id][0]
cmd(others[0], 'cancelbook', bid=b0['id'])
d13 = state(others[12])['D']
check(any(b['sessionId'] == sess_id and b['status'] == 'booked' and b['studentId'] == d13['me'] for b in d13['bookings']), 'al cancelar una, entra la de la lista de espera')
check(any('Se liberó un cupo' in n['text'] for n in d13['notices']), 'la alumna recibe el aviso del cupo')

# logout
A.post(B + '/api/auth/logout', headers=H); check(A.get(B + '/api/state').status_code == 401, 'cerrar sesión funciona')
print('\nFALLAS:', len(fails)); sys.exit(1 if fails else 0)
