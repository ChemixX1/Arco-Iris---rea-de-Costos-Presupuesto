const {app,BrowserWindow}=require("electron");
const fs=require("fs");
const sleep=n=>new Promise(r=>setTimeout(r,n));
app.whenReady().then(async()=>{
 const w=new BrowserWindow({show:false,width:1170,height:820,webPreferences:{backgroundThrottling:false}});
 w.webContents.on('console-message',e=>{if(e.level==='error'||e.level==='warning')console.log(e.message.slice(0,220))});
 const run=fn=>w.webContents.executeJavaScript(fn);
 const snap=async name=>{await w.webContents.capturePage();await sleep(180);await w.webContents.capturePage();await sleep(220);fs.writeFileSync('.qt-test/'+name+'.png',(await w.webContents.capturePage()).resize({width:750}).toPNG())};
 await w.loadURL(process.argv[2]);
 await sleep(850);
 await run("window.q=s=>document.querySelector(s);window.qa=s=>Array.from(document.querySelectorAll(s));window.wait=n=>new Promise(r=>setTimeout(r,n));void 0;");
 for(const [type,ext] of [['excel','xlsx'],['pdf','pdf']]){
 const b64=fs.readFileSync('.qt-test/ejemplo.'+ext).toString('base64');
 await run(`(()=>{const d=new DataTransfer(),i=q('.qt-${type} input');d.items.add(new File([Uint8Array.fromBase64('${b64}')],'Cotización.${ext}'));i.files=d.files;i.dispatchEvent(new Event('change',{bubbles:true}))})()`);
 await sleep(50);
 }
 await sleep(450);
 console.log(await run(`[getComputedStyle(q('#qt-files-title')).fontFamily,qa('.qt-preview-trigger').map(v=>v.innerText)]`));
 await snap('list');
 await run("q('.qt-preview-trigger img').click()");
 await sleep(950);
 console.log('Excel',await run(`[q('dialog')?.open, q('dialog td')?.innerText,qa('dialog tr').length,qa('.qt-sheet-tabs button').map(b=>b.innerText),q('dialog [role="alert"]')?.innerText]`));
 await snap('excel');
 await run("qa('.qt-sheet-tabs button')[1]?.click()");
 await sleep(180);
 console.log('sheet2',await run("q('dialog table')?.innerText"));
 await run("q('.qt-preview-close').click()");
 await sleep(80);
 await run("qa('.qt-preview-trigger [title]')[1].click()");
 await sleep(1800);
 console.log('PDF',w.webContents.mainFrame.framesInSubtree.map(f=>f.url.slice(0,90)));
 await snap('pdf');
 await run("q('.qt-preview-close').click()");
 await sleep(120);
 await run("q('.qt-remove').click()");
 await sleep(150);
 console.log('after remove',await run("[q('dialog')?.open,qa('.qt-queue li').length]"));
}).catch(e=>{console.error(e);process.exitCode=1}).finally(()=>app.quit());


