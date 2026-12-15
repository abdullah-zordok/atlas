type CloudOptions = {
 capture:()=>unknown|Promise<unknown>
 restore:(state:any)=>void|Promise<void>
 reset:()=>void|Promise<void>
 summary?:(state:any)=>string
}
export function mountCloud(options:CloudOptions){
 if(document.getElementById('labs-cloud'))return
 const host=document.createElement('div')
 host.id='labs-cloud'
 const shadow=host.attachShadow({mode:'open'})
 const tr=(ar:string,en:string)=>document.documentElement.lang.startsWith('ar')||document.documentElement.dir==='rtl'?ar:en
 const button=(ar:string,en:string,run:()=>void)=>{
  const el=document.createElement('button')
  el.type='button';el.textContent=tr(ar,en)
  el.onclick=run
  return el
 }
 const style=document.createElement('style')
 style.textContent=`
 :host{position:fixed;z-index:998;inset:auto auto max(80px,12vh) 0;display:block;font:14px/1.6 system-ui,sans-serif}
 button{font:inherit;color:#172736;display:block;background:white;border:1px solid #becbd5;border-radius:10px;padding:10px 13px;cursor:pointer;text-align:start}
 button:hover{background:#e9f4ff}button:disabled{opacity:.55;cursor:wait}
 button:focus-visible{outline:3px solid #2581c9}
 #launch{border-radius:0 14px 14px 0;box-shadow:0 2px 10px #00203d1f;padding:9px 6px;opacity:.8}
 #launch:hover,#launch:focus{opacity:1}
 svg{display:block}
 dialog{color:#152738;background:white;border:1px solid #ccd7dd;max-width:min(340px,80vw);width:100%;border-radius:20px;padding:20px;box-shadow:0 14px 60px #0018303d;font:14px/1.65 system-ui,sans-serif}
 dialog::backdrop{background:#07162175} h2{font-size:19px;margin:0}
 section{display:grid;gap:8px}section button:first-child{background:#145994;color:white}
 p{margin:10px 0;overflow-wrap:anywhere}
 [role=status]{color:#125383;white-space:pre-wrap}
 footer{margin-top:12px;display:flex;justify-content:end}
 `
 const dialog=document.createElement('dialog')
 const launch=button('الحفظ السحابي','Cloud save',open)
 launch.id='launch';launch.setAttribute('aria-label',launch.textContent!);launch.title=launch.textContent!
 launch.innerHTML='<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M7 18a5 5 0 1 1-.5-10A6 6 0 0 1 18 9a4.5 4.5 0 1 1 0 9M12 21V11m-4 4 4-4 4 4"/></svg>'
 const title=document.createElement('h2'),note=document.createElement('p'),status=document.createElement('p'),actions=document.createElement('section'),footer=document.createElement('footer')
 status.setAttribute('role','status')
 dialog.append(title,note,status,actions,footer)
 shadow.append(style,launch,dialog)
 document.body.append(host)
 const key='labs:cloud:rev'
 let version:string|null=null,busy=false
 try{version=sessionStorage.getItem(key)}catch{}
 function remember(next:string|null){
  version=next
  try{if(next)sessionStorage.setItem(key,next);else sessionStorage.removeItem(key)}catch{}
 }
 async function request(method:string,state?:unknown,metadata=false){
  const r=await fetch('/api/workspace',{method,credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(16000),
   headers:{'Content-Type':'application/json','X-Workspace':'1',...(metadata?{'X-Metadata':'1'}:{})},body:method==='GET'?undefined:JSON.stringify({version:method==='DELETE'?deleteVersion:version,state})})
  if(!r.ok||!r.headers.get('content-type')?.includes('application/json'))throw new Error(String(r.status))
  return r.json()
 }
 function setBusy(on:boolean){
  busy=on;dialog.querySelectorAll('button').forEach(el=>el.disabled=on)
 }
 dialog.oncancel=e=>{if(busy)e.preventDefault()}
 async function run(action:'save'|'restore'|'clear'|'reset'){
  if(busy)return
  const ask={
   save:tr('حفظ بيانات التجربة الحالية على الخادم؟ لا تدخل بيانات شخصية.','Save this demo to the server? Avoid personal information.'),
   restore:tr('استبدال الحالة الحالية بالنسخة المحفوظة؟','Replace current demo state with your saved copy?'),
   clear:tr('حذف النسخة السحابية فقط؟','Delete only your cloud copy?'),
   reset:tr('مسح التجربة الحالية ونسختها السحابية والبدء مجددًا؟','Erase this demo and its cloud copy and start again?')
  }
  if(!window.confirm(ask[action]))return
  setBusy(true);status.textContent=tr('جارٍ التنفيذ…','Working…')
  try{
   if(action==='save'){
    const state=await options.capture()
    const save=()=>request('PUT',state)
    const data=navigator.locks?await navigator.locks.request('labs-save',save):await save()
    deleteVersion=data.version;remember(data.version);status.textContent=tr('تم الحفظ','Saved')+'\n'+(options.summary?.(data.state)??'')
   }else if(action==='restore'){
    const data=await request('GET')
    if(!data.version){remember(null);status.textContent=tr('لا توجد نسخة محفوظة','No saved copy');return}
    await options.restore(data.state);remember(data.version);location.reload()
   }else{
    await request('DELETE');deleteVersion=null;remember(null)
    if(action==='reset'){await options.reset();location.reload()}
    status.textContent=tr('تم حذف النسخة السحابية','Cloud copy deleted')
   }
  }catch(e){
   const msg=e instanceof Error?e.message:''
   const errors:Record<string,string>={
    '409':tr('النسخة تغيرت. استعد أحدث نسخة قبل الحفظ، أو افتح اللوحة مجددًا لمراجعة حذفها.','Copy changed. Restore the latest before saving, or reopen to review deletion.'),
    '422':tr('تعذّر حفظ البيانات. راجع الاختيارات أو حجم التجربة.','Check the selected data or reduce its size.'),
    '413':tr('الحجم يتجاوز حد الحفظ','Save exceeds the size limit'),
    '429':tr('انتظر قليلًا ثم حاول مجددًا','Wait a moment and retry')
   }
   status.textContent=errors[msg]??tr('لم تكتمل العملية. تقدر تستخدم الموقع محليًا وتعيد المحاولة.','Operation incomplete. Continue locally and retry.')
  }finally{setBusy(false)}
 }
 async function open(){
  dialog.dir=tr('rtl','ltr')
  title.textContent=tr('نسختك السحابية','Your cloud copy')
  note.textContent=tr('الحفظ باختيارك. النسخة تخص هذا المتصفح وتُحذف بعد 30 يومًا من عدم الاستخدام. مسح الكوكيز يفقدك الوصول.','Save on demand, tied to this browser. Expires after 30 inactive days. Clearing cookies loses access.')
  actions.replaceChildren(button('حفظ الآن','Save now',()=>run('save')),button('استعادة','Restore',()=>run('restore')),button('حذف النسخة السحابية','Delete cloud copy',()=>run('clear')),button('إعادة ضبط التجربة','Reset demo',()=>run('reset')))
  footer.replaceChildren(button('إغلاق','Close',()=>dialog.close()))
  dialog.showModal()
  setBusy(true);status.textContent=tr('جارٍ التحقق…','Checking…')
  try{
   const data=await request('GET',undefined,true)
   if(!data.version)remember(null)
   status.textContent=data.version?tr('آخر حفظ ','Last saved ')+new Date(data.savedAt).toLocaleString():tr('لا توجد نسخة محفوظة','No saved copy')
   if(data.version&&data.version!==version){
    status.textContent+=' · '+tr('استعد النسخة قبل تعديلها أو احذفها للبدء من جديد.','Restore before updating, or delete to start again.')
   }
   deleteVersion=data.version
  }catch{status.textContent=tr('غير متصل بالسحابة، العمل المحلي متاح.','Cloud offline. Local demo available.')}
  finally{setBusy(false)}
 }
 let deleteVersion:string|null=null
 if(location.protocol==='https:'){
  fetch('/api/workspace',{method:'GET',headers:{'X-Workspace':'1','X-Metadata':'1'},cache:'no-store',signal:AbortSignal.timeout(6000)}).catch(()=>{})
 }
}

