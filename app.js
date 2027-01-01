const $=id=>document.getElementById(id);
const KEY='ulisanszz.conversations.v1';
let chats=[];try{chats=JSON.parse(localStorage.getItem(KEY)||'[]');if(!Array.isArray(chats))chats=[];chats=chats.filter(c=>c&&typeof c.id==='string'&&Array.isArray(c.messages));}catch{}
let activeId=null, engine=null, cpuWorker=null, loading=false, generating=false, status='idle', stopping=false;
const promptText='Eres Ulisanszz, asistente general de IA en español. Responde con claridad, de forma amigable y útil. Sé conciso, reconoce cuando no sabes algo y no inventes datos. No tienes acceso a internet ni acciones externas. Si hay peligro, recomienda ayuda profesional o de un adulto según proceda. No afirmes que has hecho cosas fuera del chat. No reveles datos personales.';
const model16='Qwen2.5-0.5B-Instruct-q4f16_1-MLC',model32='Qwen2.5-0.5B-Instruct-q4f32_1-MLC';
function save(){try{localStorage.setItem(KEY,JSON.stringify(chats.slice(0,30)));}catch{}}
function active(){return chats.find(c=>c.id===activeId)}
function newChat(){if(generating)return;error('');activeId=null;$('input').value='';resize();render();closeSide();$('input').focus()}
function ensureChat(question){let c=active();if(!c){c={id:crypto.randomUUID?.()||String(Date.now()),title:question.trim().slice(0,46),messages:[]};chats.unshift(c);activeId=c.id;}return c}
function renderHistory(){const el=$('history');el.replaceChildren();if(!chats.length){const p=document.createElement('p');p.className='empty';p.textContent='Tus conversaciones aparecerán aquí.';el.append(p);return;}for(const c of chats){const b=document.createElement('button');b.className='history-item'+(c.id===activeId?' active':'');b.textContent=c.title||'Conversación';b.title=c.title;b.disabled=generating;b.onclick=()=>{activeId=c.id;render();closeSide()};el.append(b)}}
function messageEl(m){const el=document.createElement('article');el.className='message '+(m.role==='user'?'user':'ai');if(m.role!=='user'){const a=document.createElement('div');a.className='avatar';a.textContent='u.';el.append(a)}const b=document.createElement('div');b.className='bubble';if(m.role!=='user'){const l=document.createElement('span');l.className='message-label';l.textContent='Ulisanszz';b.append(l)}const body=document.createElement('span');body.className='body';body.textContent=m.content||'Generando…';b.append(body);el.append(b);return el}
function scrollBottom(){$('viewport').scrollTop=$('viewport').scrollHeight}
function render(){renderHistory();const c=active(), has=!!c?.messages.length;$('welcome').hidden=has;$('messages').hidden=!has;$('messages').replaceChildren();if(has){for(const m of c.messages)$('messages').append(messageEl(m));requestAnimationFrame(scrollBottom)}}
function setStatus(s){status=s;const ready=s==='ready',busy=s==='loading';$('topDot').className='live-dot'+(ready?' ready':busy?' loading':'');$('sideDot').className=$('topDot').className;$('topStatus').textContent=ready?'IA lista':busy?'Cargando…':'Activar IA';$('sideStatus').textContent=ready?'IA lista':busy?'Descargando modelo':'IA sin activar';$('activate').disabled=busy;$('activate').textContent=ready?'IA activada':busy?'Cargando…':'Activar IA ＋';$('launch').hidden=ready;$('progressSection').hidden=!busy;$('statusButton').disabled=busy||ready}
function error(msg){$('chatError').hidden=!msg;$('chatError').textContent=msg||'';if(msg)requestAnimationFrame(scrollBottom)}
function progress(p){const v=Number(p.progress);$('progressBar').style.width=Math.max(0,Math.min(100,(Number.isFinite(v)?v*100:0)))+'%';$('progressText').textContent=(p.text||'Descargando modelo…')+(Number.isFinite(v)?' · '+Math.round(v*100)+'%':'');}
function loadCPU(){
 progress({progress:.01,text:'Modo CPU: descargando el motor alternativo (puede tardar varios minutos)…'});
 return new Promise((resolve,reject)=>{
  const w=new Worker('./cpu-worker.js',{type:'module'});cpuWorker=w;
  w.onerror=()=>{w.terminate();cpuWorker=null;reject(new Error('No se pudo iniciar el motor alternativo. Comprueba tu conexión.'))};
  w.onmessage=({data})=>{if(data.type==='progress')progress(data);if(data.type==='ready'){engine={kind:'cpu'};resolve();}if(data.type==='error'){w.terminate();cpuWorker=null;reject(new Error(data.message));}};
  w.postMessage({type:'load'});
 });
}
async function activate(){if(engine)return true;if(loading)return false;loading=true;error('');setStatus('loading');progress({progress:0,text:'Comprobando compatibilidad…'});try{
 let adapter=null;try{adapter=await navigator.gpu?.requestAdapter()}catch{}
 if(adapter){
  try{progress({progress:.01,text:'Preparando el motor de IA acelerado…'});const mlc=await import('https://esm.run/@mlc-ai/web-llm@0.2.89');const model=adapter.features.has('shader-f16')?model16:model32;engine=await mlc.CreateMLCEngine(model,{initProgressCallback:progress,logLevel:'WARN'},{context_window_size:2048});}
  catch(e){await loadCPU();}
 }else{await loadCPU();}
 setStatus('ready');toast('Ulisanszz está lista');return true;
 }catch(e){engine=null;setStatus('idle');error('No se pudo activar la IA. '+(e?.message||'Prueba de nuevo con wifi y cierra otras pestañas.'));return false}finally{loading=false}}
function calculate(q){const m=q.match(/^(?:¿?cu[aá]nto\s+(?:es|da)\s+|calcula\s+)?(-?\d+(?:[.,]\d+)?)\s*([+\-×x*÷/])\s*(-?\d+(?:[.,]\d+)?)(?:\s*\?)?[.!]?(?:\s*(?:responde brevemente\.?|responde solo el resultado\.?))?$/i);if(!m)return null;const a=Number(m[1].replace(',','.')),b=Number(m[3].replace(',','.'));let v;switch(m[2]){case '+':v=a+b;break;case '-':v=a-b;break;case '*':case 'x':case '×':v=a*b;break;default:if(b===0)return 'No se puede dividir entre cero.';v=a/b}if(!Number.isFinite(v))return null;return 'Resultado: '+Number(v.toPrecision(14)).toLocaleString('es-ES')+' (cálculo local).';}
function updateText(target,delta){target.content+=delta;const body=$('messages').lastElementChild?.querySelector('.body');if(body)body.textContent=target.content||'Generando…';scrollBottom()}
function cpuGenerate(messages,target){return new Promise((resolve,reject)=>{if(!cpuWorker)return reject(new Error('Motor sin activar'));cpuWorker.onmessage=({data})=>{if(data.type==='token')updateText(target,data.text);if(data.type==='done')resolve();if(data.type==='error')reject(new Error(data.message));};cpuWorker.onerror=()=>reject(new Error('Motor interrumpido'));cpuWorker.postMessage({type:'generate',messages});})}
function setGenerating(v){generating=v;$('send').hidden=v;$('stop').hidden=!v;$('input').disabled=v;$('newChat').disabled=v;renderHistory()}
async function send(){if(generating||loading)return;let q=$('input').value.trim();if(!q)return;error('');if(!engine){const done=await activate();if(!done)return;}
 $('input').value='';resize();const c=ensureChat(q);c.messages.push({role:'user',content:q});c.messages.push({role:'assistant',content:''});const target=c.messages[c.messages.length-1];stopping=false;setGenerating(true);render();save();
 try{const context=c.messages.slice(0,-1).slice(-8).map(m=>({role:m.role,content:m.content}));while(context.length>1&&context[0].role!=='user')context.shift();const messages=[{role:'system',content:promptText},...context];
 const result=calculate(q);if(result!==null){updateText(target,result)}else if(engine.kind==='cpu'){await cpuGenerate(messages,target)}else{const chunks=await engine.chat.completions.create({messages,stream:true,temperature:.2,max_tokens:350});
 for await(const chunk of chunks){const delta=chunk.choices?.[0]?.delta?.content||'';updateText(target,delta);if(stopping)break;}}
 if(!target.content)target.content=stopping?'Respuesta detenida.':'No se ha podido generar una respuesta.';
 }catch(e){if(!target.content)target.content=stopping?'Respuesta detenida.':'No he podido completar la respuesta.';if(!stopping)error('El modelo no pudo responder. Prueba con una pregunta más corta o vuelve a cargar la página.');}finally{save();setGenerating(false);render();$('input').focus()}}
function resize(){const i=$('input');i.style.height='auto';i.style.height=Math.min(i.scrollHeight,160)+'px'}
function closeSide(){$('sidebar').classList.remove('open');$('shade').classList.remove('open')}
function toast(msg){$('toast').hidden=false;$('toast').textContent=msg;clearTimeout(window.toastTimer);window.toastTimer=setTimeout(()=>$('toast').hidden=true,2800)}
$('openSide').onclick=()=>{$('sidebar').classList.add('open');$('shade').classList.add('open')};$('closeSide').onclick=closeSide;$('shade').onclick=closeSide;$('newChat').onclick=newChat;
$('activate').onclick=activate;$('statusButton').onclick=activate;
$('composer').onsubmit=e=>{e.preventDefault();send()};$('input').addEventListener('input',resize);$('input').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&!('ontouchstart'in window)){e.preventDefault();send()}});
$('stop').onclick=()=>{stopping=true;try{if(engine?.kind==='cpu')cpuWorker?.postMessage({type:'stop'});else engine?.interruptGenerate()}catch{}};
for(const b of document.querySelectorAll('.prompt'))b.onclick=()=>{$('input').value=b.dataset.prompt;resize();$('input').focus()};
$('aboutButton').onclick=()=>{$('about').showModal();closeSide()};$('doneAbout').onclick=$('closeAbout').onclick=()=>$('about').close();
$('clearHistory').onclick=()=>{if(generating){toast('Espera a que termine la respuesta.');return}if(confirm('¿Borrar todas las conversaciones guardadas en este navegador?')){chats=[];activeId=null;save();render();$('about').close();toast('Historial borrado')}};
$('shareButton').onclick=async()=>{try{if(navigator.share){await navigator.share({title:'Ulisanszz',text:'Prueba Ulisanszz',url:location.href})}else{await navigator.clipboard.writeText(location.href);toast('Enlace copiado')}}catch(e){if(e.name!=='AbortError')toast('Copia la dirección desde tu navegador')}};
setStatus('idle');render();resize();
