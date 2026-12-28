/* Đăng nhập bằng Supabase, lưu dữ liệu vào Google Sheet qua Apps Script.
   Tệp này đóng vai "kho dữ liệu" cho các trang công cụ. */
(()=>{
const H=window.CAU_HINH||{},TRANG=document.documentElement.dataset.trang,PK='ccweb_phien';
const GOC=(String(H.SUPABASE_URL||'').trim().match(/^https?:\/\/[^\/\s]+/)||[''])[0],KHOA=String(H.SUPABASE_KEY||'').trim(),SHEET=String(H.SHEET_URL||'').trim();
if(!GOC||!KHOA||/^DAN_/.test(KHOA)||!/^https?:\/\//.test(SHEET))return; /* chưa điền cau-hinh.js: trang chạy ở chế độ xem thử */
const nghi=ms=>new Promise(r=>setTimeout(r,ms)),E=(code,m)=>Object.assign(new Error(m||code),{code});
const doc=k=>{try{return JSON.parse(localStorage[k]||'null')}catch{return null}},cat=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage[k]=JSON.stringify(v)}catch{}};
const phien=()=>doc(PK);
const h=(t,a,...c)=>{const e=document.createElement(t);for(const[k,v]of Object.entries(a||{}))k in e&&k!=='list'?e[k]=v:e.setAttribute(k,v);e.append(...c.filter(x=>x!=null));return e};

/* ---------- Supabase ---------- */
async function sb(duong,{method='POST',body,token}={}){let r;
 try{r=await fetch(GOC+'/auth/v1/'+duong,{method,headers:{apikey:KHOA,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(30000)})}catch{throw E('mang')}
 const j=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(E(j.error_code||j.code||j.error||'http',j.msg||j.error_description||j.message),{http:r.status});return j}
const nhan=(j,email)=>{const p={access:j.access_token,refresh:j.refresh_token,exp:Date.now()+(+j.expires_in||3600)*1000,email:String(j.user?.email||email||'').toLowerCase()};cat(PK,p);return p};
const LOI={invalid_credentials:'Email hoặc mật khẩu chưa đúng.',invalid_grant:'Email hoặc mật khẩu chưa đúng.',email_not_confirmed:'Tài khoản này chưa được xác nhận. Vào Supabase, mục Authentication > Users để xác nhận.',over_request_rate_limit:'Thử quá nhiều lần. Đợi vài phút rồi thử lại.',over_email_send_rate_limit:'Vừa gửi nhiều thư quá. Đợi khoảng một giờ rồi thử lại.',weak_password:'Mật khẩu quá ngắn hoặc quá dễ đoán.',same_password:'Mật khẩu mới phải khác mật khẩu cũ.',mang:'Không gọi được Supabase. Kiểm tra mạng; nếu lâu ngày không dùng, project Supabase có thể đang tạm nghỉ, vào Supabase bấm Resume project.'};
const noi=e=>LOI[e.code]||(e.http===429?LOI.over_request_rate_limit:e.http===401?'Khóa Supabase trong cau-hinh.js chưa đúng.':e.http>=500?LOI.mang:'Chưa làm được: '+e.message);

/* lấy mã đăng nhập còn hạn; mỗi lúc chỉ một thẻ trình duyệt được gia hạn */
const rieng=f=>navigator.locks?navigator.locks.request(PK,f):f();
const layMa=hong=>rieng(async()=>{const p=phien();if(!p)throw E('phien');if(p.access!==hong&&p.exp>Date.now()+60000)return p.access;
 try{return nhan(await sb('token?grant_type=refresh_token',{body:{refresh_token:p.refresh}}),p.email).access}catch(e){if(e.http>=400&&e.http<500&&e.http!==429){cat(PK,null);throw E('phien')}throw E('mang')}});

/* ---------- Google Sheet ---------- */
async function goi(o){for(let hong=null,lan=0;;){let ma;
  try{ma=await layMa(hong)}catch(e){if(e.code!=='phien')throw e;await moCua('Phiên đăng nhập đã hết hạn, mời bạn đăng nhập lại.');continue}
  let j;try{const r=await fetch(SHEET,{method:'POST',credentials:'omit',body:JSON.stringify({token:ma,trang:TRANG,...o}),signal:AbortSignal.timeout(60000)});j=await r.json()}catch{throw E('mang')}
  if(j.ok)return j;
  if(j.loi==='phien'){if(lan++){cat(PK,null);lan=0;hong=null}else hong=ma;continue}
  if(j.loi==='khong_duoc_phep'){cat(PK,null);await moCua('Email này chưa có trong danh sách được dùng. Thêm email vào dòng EMAIL_DUOC_DUNG của Apps Script, triển khai phiên bản mới, rồi đăng nhập lại.');continue}
  throw E(j.loi==='ban'?'mang':j.loi||'khac',j.tin)}}

/* Hàng đợi: đọc và ghi lần lượt, ghi gom thành từng đợt. Thay đổi chưa gửi được cất trong máy, lần mở sau gửi tiếp. */
const nghe=[],hang=[];let chay=false,canDoc=false,docLuc=0,dem=null;
const CK=()=>'ccweb_cho_'+TRANG+'_'+(phien()?.email||NGUOI||'');let NGUOI='';
const cho=f=>{const k=CK(),o=doc(k)||{};f(o);cat(k,Object.keys(o).length?o:null)};
const tt=m=>{const e=document.getElementById('tktt');if(e&&e.textContent!==m)e.textContent=m};
async function chayHang(){if(chay)return;chay=true;let hong=0,hu=0;
 while(hang.length||canDoc){const lo=hang.slice(0,200),d=!lo.length;tt(d?docLuc?'Đang cập nhật…':'Đang đọc dữ liệu…':'Đang lưu…');
  try{if(d){canDoc=false;const j=await goi({viec:'doc'});docLuc=Date.now();if(!hang.length)phat(j.du_lieu);else canDoc=true}
   else{await goi({viec:'ghi',dong:lo.map(({c,id,d})=>({c,id,d}))});hang.splice(0,lo.length);cho(o=>lo.forEach(x=>{if(o[x.k]?.n===x.n)delete o[x.k]}));lo.forEach(x=>{giu(x);x.ok()})}hong=0}
  catch(e){if(e.code!=='mang'&&(e.code!=='khac'||hong>=4)){ /* kho từ chối: tách từng dòng để dòng hỏng không kéo theo dòng khác */
     if(d){hu=1;tt(/Không có công cụ này/.test(e.message)?'Mã Apps Script là bản cũ, chưa có công cụ này. Hãy cập nhật mã theo hướng dẫn.':'Kho báo lỗi: '+e.message);break}
     if(lo.length>1){for(const x of lo){try{await goi({viec:'ghi',dong:[{c:x.c,id:x.id,d:x.d}]});giu(x);x.ok()}catch(y){if(y.code==='mang'){x.giu=1;continue}x.hu(y)}}const g=lo.filter(x=>x.giu);g.forEach(x=>delete x.giu);hang.splice(0,lo.length,...g);cho(o=>lo.forEach(x=>{if(!g.includes(x)&&o[x.k]?.n===x.n)delete o[x.k]}));continue}
     hang.splice(0,1);cho(o=>{if(o[lo[0].k]?.n===lo[0].n)delete o[lo[0].k]});lo[0].hu(e);continue}
   if(d)canDoc=true;tt(d?'Chưa nối được kho, đang thử lại…':'Chưa gửi được, sẽ tự gửi lại. Thay đổi vẫn được giữ trong máy.');
   await Promise.race([nghi(Math.min(30000,1500*2**hong++)),new Promise(r=>addEventListener('online',r,{once:true}))])}}
 chay=false;if(docLuc&&!hu)tt('Đã khớp với Google Sheet')}
/* bản đọc gần nhất, cập nhật theo từng lần ghi, để phần nào đăng ký nghe muộn vẫn nhận đúng */
const giu=x=>{if(!phat.du)return;const o=phat.du[x.c]??={};x.d===null?delete o[x.id]:o[x.id]=x.d};
const phat=du=>{phat.du=du;nghe.forEach(l=>l())};
let so=Date.now();
const ghi=(p,d)=>new Promise((ok,hu)=>{const i=p.indexOf('/'),x={k:p,c:p.slice(0,i),id:p.slice(i+1),d,n:++so,ok,hu};cho(o=>o[p]={d,n:x.n});hang.push(x);clearTimeout(dem);dem=setTimeout(chayHang,40)});
const db={doc:p=>({set:d=>ghi(p,d),delete:()=>ghi(p,null)}),collection:c=>tap(c,[])};
const SO={'>=':(a,b)=>a>=b,'>':(a,b)=>a>b,'<=':(a,b)=>a<=b,'<':(a,b)=>a<b,'==':(a,b)=>a===b};
function tap(c,loc){return{where:(f,o,v)=>{if(!SO[o])throw E('sai','where '+o);return tap(c,[...loc,[f,o,v]])},onSnapshot(f){const l=()=>phat.du&&f({docs:Object.entries(phat.du[c]||{}).filter(([,d])=>loc.every(([k,o,v])=>d[k]!=null&&SO[o](d[k],v))).map(([id,d])=>({id,data:()=>d})),metadata:{fromCache:false}});nghe.push(l);l();return()=>{const i=nghe.indexOf(l);if(i>=0)nghe.splice(i,1)}}}}
window.claude={use:async n=>{if(n!=='db')return null;await san;if(!phien())await moCua();NGUOI=phien().email;thanh();
 const cu=doc(CK())||{};for(const[k,o]of Object.entries(cu)){const i=k.indexOf('/');hang.push({k,c:k.slice(0,i),id:k.slice(i+1),d:o.d,n:o.n,ok(){},hu(){}})}
 canDoc=true;chayHang();return db}};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&docLuc&&Date.now()-docLuc>20000&&phien()){canDoc=true;chayHang()}});
addEventListener('storage',e=>{if(e.key===PK&&NGUOI&&(e.newValue?phien()?.email!==NGUOI:!document.getElementById('cua')?.open&&docLuc))location.reload()});

/* ---------- Hộp đăng nhập ---------- */
const o=(nhan,a)=>h('label',{},nhan,h('input',{required:true,...a}));
let doiCua=null;
function moCua(tin,kieu){return doiCua??=new Promise(xong=>{
 const f=h('form',{method:'post',noValidate:true}),d=h('dialog',{id:'cua'},f),dong=()=>{doiCua=null;d.onclose=null;d.close();d.remove();if(NGUOI&&phien()?.email!==NGUOI)return location.reload();xong()};
 d.setAttribute('aria-label','Đăng nhập');d.addEventListener('cancel',e=>e.preventDefault());d.onclose=()=>d.showModal();
 const ve=(k,m,loi)=>{const nut=h('button',{type:'submit',className:'p'}),L=h('p',{className:loi?'loi':'tin'},m||'');L.setAttribute('role','alert');L.hidden=!m;let em=f.querySelector('[name=email]')?.value||NGUOI||'';const lam=(ten,ban,viec)=>{nut.textContent=ten;f.onsubmit=async e=>{e.preventDefault();L.hidden=true;const v=Object.fromEntries(new FormData(f));nut.disabled=true;nut.textContent=ban;try{await viec(v)}catch(x){L.className='loi';L.textContent=x.noi||noi(x);L.hidden=false}nut.disabled=false;nut.textContent=ten}};
  const can=(v,t)=>{if(!v)throw{noi:t}};
  if(k==='vao'){lam('Đăng nhập','Đang đăng nhập…',async v=>{can(v.email.trim(),'Hãy ghi email.');can(v.password,'Hãy ghi mật khẩu.');nhan(await sb('token?grant_type=password',{body:{email:v.email.trim(),password:v.password}}),v.email.trim());dong()});
   f.replaceChildren(h('h2',{},'Đăng nhập'),h('p',{className:'tin'},'Dùng email và mật khẩu bạn đã tạo trong Supabase.'),o('Email',{name:'email',type:'email',autocomplete:'username',value:em}),o('Mật khẩu',{name:'password',type:'password',autocomplete:'current-password'}),L,nut,h('button',{type:'button',className:'l',onclick:()=>ve('quen')},'Quên mật khẩu'))}
  else if(k==='quen'){lam('Gửi thư đặt lại','Đang gửi…',async v=>{can(v.email.trim(),'Hãy ghi email.');await sb('recover?redirect_to='+encodeURIComponent(location.origin+location.pathname),{body:{email:v.email.trim()}});ve('vao','Nếu email này có tài khoản, thư đặt lại mật khẩu đang được gửi tới. Mở thư và bấm liên kết trong đó.')});
   f.replaceChildren(h('h2',{},'Quên mật khẩu'),h('p',{className:'tin'},'Supabase sẽ gửi một liên kết để bạn đặt mật khẩu mới.'),o('Email',{name:'email',type:'email',autocomplete:'username',value:em}),L,nut,h('button',{type:'button',className:'l',onclick:()=>ve('vao')},'Quay lại đăng nhập'))}
  else{lam('Lưu mật khẩu','Đang lưu…',async v=>{if(v.password.length<8)throw{noi:'Mật khẩu cần ít nhất 8 ký tự.'};if(v.password!==v.lai)throw{noi:'Hai lần ghi chưa giống nhau.'};await sb('user',{method:'PUT',token:await layMa(),body:{password:v.password}});dong()});
   f.replaceChildren(h('h2',{},'Đặt mật khẩu mới'),o('Mật khẩu mới',{name:'password',type:'password',autocomplete:'new-password'}),o('Ghi lại lần nữa',{name:'lai',type:'password',autocomplete:'new-password'}),L,nut,h('button',{type:'button',className:'l',onclick:dong},'Để sau'))}
  setTimeout(()=>[...f.querySelectorAll('input')].find(i=>!i.value)?.focus())};
 document.body.append(d);d.showModal();ve(kieu||'vao',tin)})}

/* ---------- Thanh tài khoản ---------- */
function thanh(){if(document.getElementById('tkb'))return;document.body.prepend(h('div',{id:'tkb'},h('div',{className:'in'},h('span',{id:'tktt',role:'status'},''),h('button',{type:'button',onclick:moTk},'Tài khoản'))))}
function moTk(){const L=h('p',{className:'tin'},''),d=h('dialog',{id:'tk'},h('div',{className:'than'},h('h2',{},'Tài khoản'),h('p',{},NGUOI),L,
  h('button',{type:'button',onclick(){d.close();canDoc=true;chayHang()}},'Đọc lại dữ liệu từ Sheet'),
  h('button',{type:'button',onclick(){d.close();moCua('', 'moi')}},'Đổi mật khẩu'),
  h('button',{type:'button',className:'d',async onclick(){const n=hang.length;if(n&&!moTk.chac){moTk.chac=1;L.className='loi';L.textContent=`Còn ${n} thay đổi chưa gửi lên Sheet. Đợi mạng ổn rồi đăng xuất, hoặc bấm Đăng xuất lần nữa để bỏ qua (thay đổi vẫn giữ trong máy này, lần đăng nhập sau sẽ gửi).`;return}
   const p=phien();this.disabled=true;if(p)await sb('logout?scope=local',{token:p.access}).catch(()=>{});docLuc=0;cat(PK,null);location.reload()}},'Đăng xuất'),
  h('button',{type:'button',className:'p',onclick:()=>d.close()},'Đóng')));moTk.chac=0;d.setAttribute('aria-label','Tài khoản');d.addEventListener('close',()=>d.remove());document.body.append(d);d.showModal()}

/* ---------- Quay về từ thư đặt lại mật khẩu ---------- */
const san=(async()=>{if(document.readyState==='loading')await new Promise(r=>document.addEventListener('DOMContentLoaded',r,{once:true}));const q=new URLSearchParams(location.hash.slice(1)),ty=q.get('type');
 if(q.get('access_token')&&/^(recovery|invite)$/.test(ty)){history.replaceState(null,'',location.pathname);
  try{const u=await sb('user',{method:'GET',token:q.get('access_token')});nhan({access_token:q.get('access_token'),refresh_token:q.get('refresh_token'),expires_in:q.get('expires_in')},u.email);await moCua('', 'moi')}catch(e){await moCua(noi(e))}}
 else if(q.get('error_code')||q.get('error_description')){history.replaceState(null,'',location.pathname);await moCua(q.get('error_code')==='otp_expired'?'Liên kết trong thư đã hết hạn hoặc đã dùng rồi. Bấm Quên mật khẩu để nhận thư mới.':'Liên kết trong thư không dùng được. Bấm Quên mật khẩu để nhận thư mới.')}})();
window.__kho={hang,phien};
})();
