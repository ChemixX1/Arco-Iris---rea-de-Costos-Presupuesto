const {app,BrowserWindow}=require('electron'),fs=require('fs'),assert=require('node:assert')
process.env.VITE_QUOTE_DEMO='true'
app.whenReady().then(async()=>{
 app.commandLine.appendSwitch('force-device-scale-factor','1');const server=await (await import('vite')).createServer({server:{port:5493},logLevel:'error'})
 await server.listen()
 const w=new BrowserWindow({show:false,width:1080,height:900,webPreferences:{backgroundThrottling:false}})
 const ticker=setInterval(()=>w.webContents.capturePage().catch(()=>{}),45); const js=code=>w.webContents.executeJavaScript(code)
 const wait=ms=>new Promise(r=>setTimeout(r,ms))
 w.webContents.on('console-message',(e,d)=>{if(e.level==="error"||d.level==='error'||d.level==='warning') console.log((e.message||d.message).slice(0,200))})
 await w.loadURL(server.resolvedUrls.local[0]+'tmp/qt-step-check/index.html')
 await wait(850)
 await js("(()=>{const el=document.querySelector('.qt-header input'),dt=new DataTransfer();dt.items.add(new File(['test'],'Ejemplo.xlsx'));el.files=dt.files;el.dispatchEvent(new Event('change',{bubbles:true}))})()")
 const state=()=>js("document.querySelector('dialog.qt-confirm')?.innerText")
 const click=async selector=>{await js("document.querySelector('"+selector+"').click()");await wait(140)}
 await wait(200)
 const steps=()=>js("Array.from(document.querySelectorAll('.qt-log li')).slice(4).map(el=>el.dataset.state||null)")
 const prepare=async()=>{
 await click('.qt-state-actions button')
 await wait(340)
 await click('dialog.qt-confirm label:last-child input')
 }
 await prepare()
 console.log('modal',await steps())
 await click('dialog.qt-confirm .qt-icon')
 console.log('dismissed',await steps())
 assert.deepEqual(await steps(),['paused',null])
 assert.equal(await js('window.calls'),0)
 await js("document.querySelector('.qt-state').scrollIntoView({block:'center'})")
 await wait(800)
 const status=()=>js("document.querySelector('.qt-upload')?.innerText")
 await prepare()
 assert.deepEqual(await steps(),['paused',null])
 const rect={x:0,y:0,width:1080,height:900}
 clearInterval(ticker);let frames=[],start=Date.now(),clicked=false
 const metrics=()=>js("(()=>{const h=document.querySelector('.qt-history'), b=document.querySelector('.qt-state-actions');return [h.offsetTop,b.offsetTop, getComputedStyle(b).opacity,document.querySelector('.qt-upload')?.dataset.success,...Array.from(document.querySelectorAll('.qt-log li')).slice(4).map(e=>e.dataset.state)]})()")
 console.log('start',await metrics())
 while(Date.now()-start<7350){
 let t=Date.now()-start
 if(t>740&&!clicked){await js("document.querySelector('dialog.qt-confirm .qt-primary').click()");clicked=true}
 let im=await w.webContents.capturePage(rect)
 let n='demo'+t+'.png'
 fs.writeFileSync(__dirname+'/'+n,im.toPNG())
 frames.push({t,n,metrics:await metrics()})
 }
 fs.writeFileSync(__dirname+'/frames.txt',frames.map(({t,n},i)=>"file '"+n+"'\nduration "+((frames[i+1]?.t??7350)-t)/1000).join('\n'))
 console.log('frames',frames.length,'final',await metrics())
 console.log('history', [...new Set(frames.map(f=>f.metrics[0]))], 'opacity',frames.filter(f=>f.t>5900).map(f=>f.metrics[2]))
 assert.equal(await js('window.calls'),0)
 console.log('steps',Array.from(new Set(frames.map(f=>f.metrics.slice(4).join(',')))))
 assert(frames.some(f=>f.metrics[5]==='active'))
 assert.deepEqual(await steps(),['done','done'])
 assert(!await status())
 assert(frames.some(f=>f.metrics[3]==='true'))
 assert.equal(new Set(frames.map(f=>f.metrics[0])).size,1)
 await server.close()
}).catch(e=>{console.error(e);process.exitCode=1}).finally(()=>app.quit())
