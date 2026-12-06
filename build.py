#!/usr/bin/env python3
"""Arma public/index.html: toma la interfaz del demo, le incrusta src/core.js y la conecta a la API."""
import re, pathlib
ROOT = pathlib.Path(__file__).parent
src = (ROOT / 'ui' / 'base.html').read_text()
core = (ROOT / 'src' / 'core.js').read_text()
core = re.sub(r'^export ', '', core, flags=re.M)

def rep(old, new, count=1):
    global src
    n = src.count(old)
    assert n == count, f'esperaba {count} y hay {n}: {old[:80]!r}'
    src = src.replace(old, new)

def cut(start, end, new):
    """reemplaza desde start (incluido) hasta end (excluido)"""
    global src
    i = src.index(start); j = src.index(end, i)
    src = src[:i] + new + src[j:]

# --- título y notas de diseño
rep('<title>STUDIO · App de reservas</title>', '<title>STUDIO · Reservas · Catherine Kinast</title>\n<meta name="theme-color" content="#4f4740">')
rep('LAYOUT: barra de demo arriba; teléfono + panel lado a lado en escritorio, uno a la vez en móvil */',
    'LAYOUT: alumna = columna tipo app; Catherine = panel de escritorio */')

# --- CSS de la app real (sin marco de teléfono)
rep('</style>', '''.stage{min-height:100dvh;display:flex;justify-content:center;align-items:flex-start;gap:24px;padding:20px}
.phone{width:min(440px,100%);height:calc(100dvh - 40px);min-height:560px;border-radius:24px;box-shadow:0 30px 60px -30px rgba(40,30,20,.45)}
.panel{height:calc(100dvh - 40px)}
.login{width:min(420px,100%);margin:8vh auto 0;background:var(--card);border-radius:22px;padding:32px 26px;display:flex;flex-direction:column;gap:14px;box-shadow:0 30px 60px -30px rgba(40,30,20,.45)}
.login h1{font-size:26px;margin:0;font-weight:500;letter-spacing:.02em}
.login p{margin:0;color:var(--muted);font-size:14px}
.login .err{color:var(--err);font-size:14px;min-height:1em}
.login .brand{font-size:11px;letter-spacing:.24em;color:var(--muted)}
.linkbtn{background:none;border:0;padding:0;color:var(--topo);text-decoration:underline;font-size:14px;align-self:flex-start}
.out{margin-top:auto;opacity:.85}
@media(max-width:600px){.stage{padding:0}.phone{height:100dvh;border-radius:0;box-shadow:none;min-height:0}.panel{height:auto}.login{margin:0;min-height:100dvh;border-radius:0;justify-content:center}}
</style>''')

# --- utilidades: las de fecha/formato vienen de core.js
cut("const KEY='ck-studio-demo-v3';", "const esc=", '')
cut("/* ---------- datos ---------- */", "/* ---------- estado de interfaz ---------- */",
    "/* ---------- lógica compartida (src/core.js) ---------- */\n" + core + r"""
/* ---------- conexión con el servidor ---------- */
let ROLE=null,BUSY=false;
async function api(path,opt={}){
 const h={'x-ck':'1'};if(opt.body&&!(opt.body instanceof FormData))h['content-type']='application/json';
 let r;try{r=await fetch(path,{credentials:'same-origin',...opt,headers:h});}catch(_){throw new Error('Sin conexión. Revisa tu internet e intenta de nuevo.');}
 let j={};try{j=await r.json();}catch(_){}
 if(r.status===401){ROLE=null;D=null;render(false);throw new Error('auth');}
 if(!r.ok)throw new Error(j.error||'Algo falló. Intenta de nuevo.');
 return j;
}
function adopt(j){tick();D=j.D;}
async function refresh(){const j=await api('/api/state');ROLE=j.role;adopt(j);}
async function cmd(type,args){
 BUSY=true;
 try{const j=await api('/api/cmd',{method:'POST',body:JSON.stringify({type,args})});adopt(j);return j.out||{};}
 catch(e){if(e.message!=='auth'){toast(e.message);try{await refresh();}catch(_){}render();}throw e;}
 finally{BUSY=false;}
}
/* achica las fotos del comprobante antes de subirlas (legible y liviano) */
function shrink(file){return new Promise(res=>{if(!file.type.startsWith('image/')||file.type==='image/gif'){res(file);return;}
 const url=URL.createObjectURL(file),img=new Image();
 img.onload=()=>{const k=Math.min(1,1800/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);
  c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(url);
  c.toBlob(b=>res(b?new File([b],(file.name||'comprobante').replace(/\.[^.]+$/,'')+'.jpg',{type:'image/jpeg'}):file),'image/jpeg',.82);};
 img.onerror=()=>{URL.revokeObjectURL(url);res(file);};img.src=url;});}
const run=(p,after)=>p.then(o=>{if(after)after(o);render();}).catch(()=>{});
""")

# --- estado de interfaz inicial
rep("U={mode:innerWidth>=1180?'both':'alumna',", "U={mode:ROLE==='admin'?'panel':'alumna',")
rep("payMethod:'flow'", "payMethod:'transfer'")

# --- planes: solo transferencia por ahora (Flow llega en la fase 2)
rep("""<div class="chips"><button data-a="pmeth" data-v="flow" class="${U.payMethod==='flow'?'on':''}">Flow · Webpay o tarjeta</button><button data-a="pmeth" data-v="transfer" class="${U.payMethod==='transfer'?'on':''}">Transferencia</button></div>""",
    """<div class="chips"><button class="on" disabled>Transferencia</button></div>""")

# --- transferencia: el comprobante es obligatorio
rep('<label class="field">Sube tu comprobante (foto o PDF)<input type="file" id="receipt" accept="image/*,.pdf"></label>',
    '<label class="field">Sube tu comprobante (foto, captura o PDF)<input type="file" id="receipt" accept="image/*,.pdf" required></label>')

# --- perfil: el correo es la cuenta (no se edita) + cerrar sesión
rep('<label class="field">Correo<input name="email" type="email" value="${esc(me.email)}" required></label>',
    '<label class="field">Correo<input type="email" value="${esc(me.email)}" readonly style="background:var(--soft)"></label>')
rep('Escribir por WhatsApp · +56 9 8189 0223</a></div>`;',
    'Escribir por WhatsApp · +56 9 8189 0223</a></div>\n <button class="btn line" data-a="logout">Cerrar sesión</button>`;')

# --- panel: cerrar sesión
rep("""${PT.map(t=>`<button data-a="ptab" data-v="${t[0]}" class="${U.ptab===t[0]?'on':''}">${t[1]}${(t[0]==='pagos'||t[0]==='hoy')&&pend?`<i>${pend}</i>`:''}</button>`).join('')}</aside>""",
    """${PT.map(t=>`<button data-a="ptab" data-v="${t[0]}" class="${U.ptab===t[0]?'on':''}">${t[1]}${(t[0]==='pagos'||t[0]==='hoy')&&pend?`<i>${pend}</i>`:''}</button>`).join('')}<button class="out" data-a="logout">Cerrar sesión</button></aside>""")

# --- comprobante desde el servidor
rep("""const isImg=p.receiptData&&p.receiptData.startsWith('data:image');""", """const src=p.receiptKey?'/api/receipt/'+p.id:'';""")
rep("""${isImg?`<img src="${p.receiptData}" alt="Comprobante de transferencia de ${esc(u.name)}" style="width:100%;max-height:60vh;object-fit:contain;background:#fff;border:1px solid var(--line);border-radius:12px">`:`<div class="empty">${p.receiptData?'Es un PDF: en la app real se abre en una pestaña nueva.':'No se adjuntó una imagen.'}</div>`}""",
    """${src?(/\\.pdf$/i.test(p.receipt||'')?`<div class="empty">El comprobante es un PDF.</div>`:`<img src="${src}" alt="Comprobante de transferencia de ${esc(u.name)}" style="width:100%;max-height:60vh;object-fit:contain;background:#fff;border:1px solid var(--line);border-radius:12px">`)+`<a href="${src}" target="_blank" rel="noopener" style="font-size:14px">Abrir el comprobante en una pestaña nueva</a>`:`<div class="empty">Este pago no tiene comprobante adjunto.</div>`}""")

# --- saludo con hora de Chile
rep("function hello(){const h=new Date().getHours();", "function hello(){const h=NOW().getHours();")
rep("${MON[new Date().getMonth()]}", "${MON[NOW().getMonth()]}")

# --- render: sin barra de demo; pantalla de acceso cuando no hay sesión
cut("function render(keep=true){", "const go=(fn,keep=true)=>{fn();save();render(keep);};", r"""function render(keep=true){
 if(!ROLE){app.innerHTML=vLogin();const f=app.querySelector('input');if(f&&!keep)f.focus();return;}
 const sc=document.getElementById('scr'),pm=document.getElementById('pmain');
 const a=keep&&sc?sc.scrollTop:0,b=keep&&pm?pm.scrollTop:0;
 U.mode=ROLE==='admin'?'panel':'alumna';
 app.innerHTML=`<main class="stage">${U.mode==='alumna'?vPhone():vPanel()}</main>`;
 const sc2=document.getElementById('scr'),pm2=document.getElementById('pmain');
 if(sc2)sc2.scrollTop=a;if(pm2)pm2.scrollTop=b;
}
let L={step:'email',email:'',name:'',err:'',dev:''};
function vLogin(){
 const head=`<span class="brand">CATHERINE KINAST · STUDIO</span>`;
 if(L.step==='code')return `<form class="login" data-f="code">${head}<h1>Revisa tu correo</h1><p>Te enviamos un código de 6 dígitos a <b>${esc(L.email)}</b>. Si no lo ves, revisa la carpeta de spam.</p>
  <label class="field">Código<input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required placeholder="000000"></label>
  ${L.dev?`<p style="font-size:12px">Modo de prueba: tu código es <b>${esc(L.dev)}</b></p>`:''}
  <p class="err" role="alert">${esc(L.err)}</p><button class="btn">Entrar</button><button type="button" class="linkbtn" data-a="lback">Usar otro correo</button></form>`;
 return `<form class="login" data-f="email">${head}<h1>${L.step==='name'?'Crea tu cuenta':'Reserva tus clases'}</h1>
  <p>${L.step==='name'?'Es tu primera vez: cuéntanos tu nombre para crear tu cuenta.':'Entra con tu correo. Te enviaremos un código, sin contraseñas.'}</p>
  <label class="field">Correo<input name="email" type="email" autocomplete="email" required value="${esc(L.email)}"></label>
  ${L.step==='name'?`<label class="field">Nombre y apellido<input name="name" autocomplete="name" required value="${esc(L.name)}"></label>`:''}
  <p class="err" role="alert">${esc(L.err)}</p><button class="btn">${L.step==='name'?'Crear cuenta y recibir código':'Recibir código'}</button></form>`;
}
""")
src = src.replace("const go=(fn,keep=true)=>{fn();save();render(keep);};\n", "")

# --- eventos que cambian datos -> servidor
def case(name, new):
    global src
    m = re.search(r"\n  case '" + re.escape(name) + r"':.*?(?=\n  case '|\n  // panel|\n \}\n\}\);)", src, flags=re.S)
    assert m, name
    src = src[:m.start()] + "\n  case '" + name + "':" + new + src[m.end():]

case('mode', "break;")
case('reset', "break;")
case('tab', "U.tab=v;U.pay=null;U.sheet=null;render(false);if(v==='perfil'&&D.notices.some(x=>!x.read))run(cmd('readnotices',{}));break;")
case('trybook', "{const s=sess(n),me=D.me;if(!validMem(me,s.discId,s.date)){U.sheet={t:'noplan',id:n};}else if(left(s)<=0){U.sheet={t:'wait',id:n};}else U.sheet={t:'book',id:n};render();break;}")
case('confirmbook', """{if(BUSY)break;el.disabled=true;run(cmd('book',{sid:n}),o=>{const s=sess(n),r=o.r;
   if(r==='ok')U.sheet={t:'msg',title:'¡Reserva confirmada!',text:`${disc(s.discId).name} · ${fLong(s.date)} a las ${s.start}. Te esperamos.`,sid:s.id};
   else if(r==='wait')U.sheet={t:'msg',title:'Estás en la lista de espera',text:`Si se libera un cupo en ${disc(s.discId).name} (${fShort(s.date)} ${s.start}) quedas inscrita automáticamente.`};
   else if(r==='noplan')U.sheet={t:'noplan',id:n};else U.sheet=null;});break;}""")
case('cancelbook', """{if(BUSY)break;el.disabled=true;run(cmd('cancelbook',{bid:n}),o=>{
   U.sheet={t:'msg',title:o.was==='waitlist'?'Saliste de la lista de espera':'Reserva cancelada',text:o.was==='waitlist'?'Ya no estás en la lista de espera.':(o.r?'La clase volvió a tu plan.':'Cancelaste con menos de '+D.settings.cancelHours+' horas: la clase no se devuelve.')};});break;}""")
case('flowpay', "break;")
case('sendtransfer', """{const f=document.getElementById('receipt');const file=f&&f.files[0];const P=U.pay;
   if(!file){toast('Adjunta la foto o el PDF de tu comprobante.');break;}
   el.disabled=true;el.textContent='Enviando…';
   shrink(file).then(up=>{if(up.size>1.8*1024*1024)throw new Error('El archivo es muy grande (máximo 1,8 MB). Prueba con una foto o captura de pantalla.');
    const fd=new FormData();fd.append('planId',P.planId);fd.append('discId',P.discId);fd.append('file',up,up.name||file.name);
    return api('/api/transfer',{method:'POST',body:fd});}).then(j=>{adopt(j);U.pay={...P,step:'pending'};render(false);toast('Comprobante enviado. Catherine lo revisará pronto.');})
    .catch(e=>{if(e.message!=='auth'){toast(e.message);el.disabled=false;el.textContent='Enviar comprobante';}});break;}""")
case('approve', """{if(BUSY)break;const nm=student(D.payments.find(x=>x.id===n).studentId).name;run(cmd('approve',{pid:n}),()=>{U.modal=null;toast(`Transferencia aprobada: se cargaron las clases a ${nm}.`);});break;}""")
case('reject', """{if(BUSY)break;run(cmd('reject',{pid:n}),()=>{U.modal=null;toast('Transferencia rechazada; la alumna recibió un aviso.');});break;}""")
case('delslot', """run(cmd('delslot',{id:n}),o=>{U.modal=null;toast(o.k?`Clase quitada del horario. Se avisó a ${o.k} alumnas y se les devolvieron sus clases.`:'Clase quitada del horario.');});break;""")
case('gift', """run(cmd('gift',{mid:n}),()=>toast('Se agregó 1 clase al plan.'));break;""")
case('addplan', """run(cmd('addplan',{}),()=>toast('Plan agregado (inactivo). Edítalo y actívalo.'));break;""")
case('adddisc', """run(cmd('adddisc',{}));break;""")

rep("""  case 'copybank':""", """  case 'logout':api('/api/auth/logout',{method:'POST'}).catch(()=>{}).then(()=>{ROLE=null;D=null;L={step:'email',email:'',name:'',err:'',dev:''};render(false);});break;
  case 'lback':L={step:'email',email:L.email,name:'',err:'',dev:''};render(false);break;
  case 'copybank':""")

# change: asistencia / selector de alumna
rep("""if(el.dataset.a==='attend'){go(()=>{const b=D.bookings.find(x=>x.id===+el.dataset.v);b.status=el.checked?'attended':'booked';});return;}""",
    """if(el.dataset.a==='attend'){run(cmd('attend',{bid:+el.dataset.v,on:el.checked}));return;}""")
rep("""if(el.dataset.a==='who'){D.me=+el.value;U.sheet=null;U.pay=null;save();render(false);return;}\n""", "")

# submit: formularios -> servidor
cut("app.addEventListener('submit',e=>{", "document.addEventListener('keydown'", r"""app.addEventListener('submit',e=>{
 const f=e.target;e.preventDefault();const F=Object.fromEntries(new FormData(f));const t=f.dataset.f;
 const btn=f.querySelector('button:not([type=button])');
 if(t==='email'||t==='code'){
  if(btn)btn.disabled=true;
  const p=t==='email'
   ?api('/api/auth/start',{method:'POST',body:JSON.stringify({email:F.email,name:F.name||''})}).then(j=>{L.email=F.email.trim();L.name=F.name||'';L.err='';if(j.needName){L.step='name';}else{L.step='code';L.dev=j.devCode||'';}render(false);})
   :api('/api/auth/verify',{method:'POST',body:JSON.stringify({email:L.email,code:F.code})}).then(()=>refresh()).then(()=>{resetUI();render(false);});
  p.catch(e2=>{L.err=e2.message;render(false);});
  return;
 }
 if(BUSY)return;if(btn)btn.disabled=true;
 const M=U.modal,map={profile:['profile',{name:F.name,phone:F.phone}],slot:['slot',{id:M&&M.id,F}],move:['move',{id:M&&M.id,F}],cancel:['cancelsession',{id:M&&M.id,reason:F.reason}],
  cap:['cap',{id:M&&M.id,cap:F.cap}],extra:['extra',{F}],manual:['manual',{st:M&&M.id,plan:F.plan,disc:F.disc}],plans:['plans',{F}],discs:['discs',{F}],teacher:['teacher',{name:F.tname}],settings:['settings',{F}]}[t];
 if(!map)return;
 run(cmd(map[0],map[1]),o=>{if(t!=='profile'&&t!=='plans'&&t!=='discs'&&t!=='teacher'&&t!=='settings')U.modal=null;if(o.msg)toast(o.msg);});
});
""")

# arranque: pedir el estado al servidor; refrescar cada minuto si no hay nada abierto
rep("load();resetUI();save();render(false);", r"""refresh().then(()=>{resetUI();render(false);}).catch(e=>{if(e.message!=='auth'){app.innerHTML=`<div class="login"><h1>No pudimos cargar la app</h1><p>${esc(e.message)}</p><button class="btn" onclick="location.reload()">Reintentar</button></div>`;}});
setInterval(()=>{if(!ROLE||BUSY||U.sheet||U.modal||U.pay||document.hidden)return;const a=document.activeElement;if(a&&/INPUT|SELECT|TEXTAREA/.test(a.tagName))return;refresh().then(()=>render()).catch(()=>{});},60000);""")

# restos del demo que no deben quedar
for bad in ['sampleReceipt', 'localStorage', 'readReceipt', 'save()', 'seed()', 'go(()', 'D.me=+']:
    assert bad not in src, f'quedó {bad}'

out = ROOT / 'public' / 'index.html'
out.parent.mkdir(exist_ok=True)
out.write_text(src)
print('ok', out, len(src))
