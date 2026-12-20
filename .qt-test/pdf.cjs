const {app,BrowserWindow}=require("electron");
const fs=require("fs");
app.whenReady().then(async()=>{
 const w=new BrowserWindow({show:false,width:900,height:680});
 w.webContents.on('console-message',(e)=>console.log(e.message.slice(0,256)));
 const b64=fs.readFileSync('.qt-test/ejemplo.pdf').toString('base64');
 const tag=process.argv[2]||'embed';
 const html='<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; object-src blob:; frame-src \'self\';"><dialog style="width:88vw;height:82vh"><'+tag+' width="100%" height="100%" type="application/pdf"></iframe></dialog><script>document.querySelector("dialog").showModal();document.querySelector("'+tag+'").src=URL.createObjectURL(new Blob([Uint8Array.fromBase64("'+b64+'")],{type:"application/pdf"}))+"#toolbar=0&navpanes=0&view=FitH"</script>';
 fs.writeFileSync('.qt-test/preview.html',html);
 await w.loadFile('preview.html');
 await new Promise(r=>setTimeout(r,1300));
 console.log(w.webContents.mainFrame.framesInSubtree.map(f=>f.url.slice(0,80)));
 fs.writeFileSync('.qt-test/preview.png',(await w.webContents.capturePage()).resize({width:480}).toPNG());
}).catch(console.error).finally(()=>app.quit());



