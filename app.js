const $=id=>document.getElementById(id)
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
function valid(u){
 return u.protocol==='https:' && !u.port && !u.username && !u.password &&
 /(^|\.)fuckingfast\.co$/i.test(u.hostname)
}
function archiveHost(u){
 return valid(u)&&u.hostname==='dl.fuckingfast.co'
}
function parse(text){
 const items=new Map()
 const normalized=text.replace(/\\([:_/-])/g,'$1').replace(/\\(?=\s|$)/g,'')
 for(const s of normalized.match(/https?:\/\/[^\s<>"'\[\]()]+/gi)||[]){
  try{
   const u=new URL(s.replace(/[),;]+$/,''))
   u.protocol='https:'
   if(!valid(u)||(!archiveHost(u)&&!/^\/(?:f\/|dl\/)?[\w-]+\/?$/.test(u.pathname)))continue
   let name=u.hash.slice(1)
   try{name=decodeURIComponent(name)}catch{}
   u.hash=''
   if(!items.has(u.href))items.set(u.href,{url:u.href,name})
  }catch{}
 }
 return [...items.values()]
}
function clean(s){
 return s.replace(/[<>:"/\\|?*\x00-\x1f\u202a-\u202e]/g,'_').trim().replace(/[. ]+$/,'')
 .replace(/^(con|prn|aux|nul|com\d|lpt\d)(?=\.|$)/i,'_$1')
}
// Runs in the browser's isolated extension world on the file page.
async function resolvePage(id){
 if(![id,'f/'+id].includes(location.pathname.replace(/^\/|\/$/g,'')))return {}
 if(document.querySelector('#challenge-running, #challenge-stage')||/Just a moment/i.test(document.title))return {}
 const html=document.documentElement.outerHTML.replace(/\\\//g,'/')
 const old=html.match(/(?:https:\/\/(?:[\w.-]+\.)?fuckingfast\.co)?\/dl\/[\w-]+(?:\?[^"'\s<>]*)?/i)
 const name=document.querySelector('[download]')?.download || document.title.split(' - ')[0].trim()
 const direct=html.match(/https:\/\/dl\.fuckingfast\.co\/[^\s"'<>\x60\\]+/i)
 if(direct)return {url:direct[0].replace(/&amp;/g,'&'),name}
 if(old)return {url:new URL(old[0],location.href).href,name}
 const form=document.querySelector('[hx-post*="/go"]')
 const resp=await fetch('/f/'+id+'/go',{method:'POST',headers:{'HX-Request':'true','HX-Current-URL':location.href},
 body:new URLSearchParams(form?.closest('form')?new FormData(form.closest('form')):[]),redirect:'manual',signal:AbortSignal.timeout(15000)})
 const target=resp.headers.get('HX-Redirect')
 if(target)return {url:new URL(target,location.href).href,name}
 if(resp.status===403)return {}
 return {error:'No file link returned (HTTP '+resp.status+'). Check the file page.'}
}
let stopped=false,worker=null,active=null,jobs=[]
function check(){if(stopped)throw Error('Stopped')}
async function resolve(job){
 const u=new URL(job.url)
 if(archiveHost(u)||u.pathname.startsWith('/dl/'))return {url:u.href}
 if(worker===null)worker=(await chrome.tabs.create({url:u.href,active:false})).id
 else await chrome.tabs.update(worker,{url:u.href})
 const id=u.pathname.split('/').filter(Boolean).pop()
 for(let i=0;i<60;i++){
  await sleep(1500)
  check()
  const tab=await chrome.tabs.get(worker)
  if(tab.status!=='complete'||!tab.url||!valid(new URL(tab.url)))continue
  const [r]=await chrome.scripting.executeScript({target:{tabId:worker},func:resolvePage,args:[id]})
  const result=r?.result
  if(result?.error)throw Error(result.error)
  if(result?.url){
   if(!valid(new URL(result.url)))throw Error('Unexpected download host')
   return result
  }
  job.status.textContent='Waiting for verification in the file tab'
 }
 throw Error('File page timed out')
}
const size=n=>(n/1048576).toFixed(1)+' MB'
async function inspectFile(result,job){
 const controller=new AbortController()
 const timer=setTimeout(()=>controller.abort(),20000)
 try{
  const response=await fetch(result.url,{headers:{Range:'bytes=0-7'},cache:'no-store',credentials:'include',signal:controller.signal})
  const target=new URL(response.url)
  if(!archiveHost(target))throw Error('Skipped unexpected host: '+target.hostname)
  if(!response.ok||!response.body)throw Error('File unavailable (HTTP '+response.status+')')
  const reader=response.body.getReader()
  const bytes=[]
  while(bytes.length<8){
   const {done,value}=await reader.read()
   if(done)break
   bytes.push(...value.slice(0,8-bytes.length))
  }
  if(bytes.slice(0,6).join()!=='82,97,114,33,26,7'||!(bytes[6]===0||(bytes[6]===1&&bytes[7]===0)))
   throw Error('Skipped file without a RAR signature')
  const header=response.headers.get('content-disposition')||''
  const match=header.match(/filename\*\s*=\s*UTF-8''([^;]+)/i)||header.match(/filename\s*=\s*"?([^";]+)/i)
  for(let name of [job.name,match?.[1],target.pathname.split('/').pop(),result.name]){
   if(!name)continue
   try{name=decodeURIComponent(name)}catch{}
   name=clean(name)
   if(/\.rar$/i.test(name))return {name,url:target.href}
  }
  throw Error('Missing .rar filename. Include #filename.rar in the link.')
 }finally{clearTimeout(timer);controller.abort()}
}
async function download(job,dir){
 job.status.textContent='Finding file...'
 job.bar.removeAttribute('value')
 const result=await resolve(job)
 check()
 job.status.textContent='Checking host and RAR signature...'
 const {name,url}=await inspectFile(result,job)
 check()
 job.title.textContent=name
 active=await chrome.downloads.download({url,filename:dir+'/'+name,saveAs:false,conflictAction:'uniquify'})
 try{
  for(;;){
   if(stopped)await chrome.downloads.cancel(active)
   const [d]=await chrome.downloads.search({id:active})
   if(!d)throw Error('Download missing')
   if(d.finalUrl&&!archiveHost(new URL(d.finalUrl))){
    if(d.state==='in_progress')await chrome.downloads.cancel(active)
    throw Error('Unexpected redirect. Check browser downloads.')
   }
   if(d.filename)job.title.textContent=d.filename.split(/[\\/]/).pop()
   if(d.state==='complete'){
    if(/text\/html/i.test(d.mime))throw Error('Received HTML. Check the saved file.')
    job.bar.value=1
    job.status.textContent='Saved   '+size(d.bytesReceived)
    job.done=true
    return
   }
   check()
   if(d.state==='interrupted')throw Error(d.error||'Interrupted')
   if(d.totalBytes>0)job.bar.value=d.bytesReceived/d.totalBytes
   job.status.textContent=size(d.bytesReceived)+(d.totalBytes>0?' / '+size(d.totalBytes):'')+(d.paused?'   Paused':'')
   await sleep(600)
  }
 }finally{active=null}
}
function summary(){
 $('summary').textContent=jobs.filter(j=>j.done).length+' of '+jobs.length+' saved'
}
async function run(retry){
 const dir=clean($('folder').value)
 if(!dir||dir!==$('folder').value)return alert('Enter a valid single folder name.')
 if(!retry){
  const list=parse($('links').value)
  if(!list.length)return alert('No supported FuckingFast file links found.')
  jobs=list
  $('queue').replaceChildren()
  for(const j of jobs){
   const row=document.createElement('article')
   row.innerHTML='<div></div><progress value="0"></progress><small>Queued</small>'
   ;[j.title,j.bar,j.status]=row.children
   j.title.textContent=j.name||j.url
   $('queue').append(row)
  }
 }
 chrome.storage.local.set({folder:dir})
 stopped=false
 $('retry').hidden=true
 $('files').disabled=true
 $('start').disabled=$('folder').disabled=$('links').disabled=true
 $('stop').disabled=false
 summary()
 for(const j of jobs){
  if(j.done)continue
  j.status.className=''
  try{check();await download(j,dir)}
  catch(e){
   j.bar.value=0
   j.status.className='error'
   j.status.textContent=stopped?'Stopped':e.message
   if(worker!==null)await closeWorker()
  }
  summary()
 }
 await closeWorker()
 $('retry').hidden=jobs.every(j=>j.done)
 $('start').disabled=$('folder').disabled=$('links').disabled=false
 $('stop').disabled=true
 $('files').disabled=false
}
async function closeWorker(){
 if(worker!==null){
  const tab=await chrome.tabs.get(worker).catch(()=>null)
  if(tab?.url && valid(new URL(tab.url)))await chrome.tabs.remove(worker).catch(()=>{})
  worker=null
 }
}
chrome.storage.local.get('folder').then(x=>{if(x.folder)$('folder').value=x.folder})
$('open').onclick=()=>chrome.downloads.showDefaultFolder()
$('start').onclick=()=>run(false)
$('retry').onclick=()=>run(true)
$('stop').onclick=()=>{stopped=true}
$('files').onchange=async e=>{
 const input=e.target
 try{
  const texts=await Promise.all(Array.from(input.files,f=>f.text()))
  $('links').value=[$('links').value,...texts].join('\n').trim()
  $('summary').textContent=parse($('links').value).length+' unique links found'
 }catch(err){alert(err.message)}
 finally{input.value=''}
}
