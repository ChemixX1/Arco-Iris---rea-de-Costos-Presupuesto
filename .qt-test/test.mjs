import {createServer, build} from 'vite';
import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const config={plugins:[{name:'test-qt',enforce:'pre',transform(code,id){if(id.endsWith('/src/main.tsx'))return "import {StrictMode} from 'react';import {createRoot} from 'react-dom/client'; import './index.css';import {QuotesView} from './components/quotes/QuotesView';createRoot(document.getElementById('root')).render(<StrictMode><div style={{height:'100vh',overflow:'auto'}}><QuotesView active/></div></StrictMode>);"}}]};
let server, url;
if(process.argv[2]==='build'){
await build({...config,build:{outDir:'.qt-test/dist',reportCompressedSize:false},logLevel:'warn'});
url=pathToFileURL(resolve('.qt-test/dist/index.html')).href;
}else{
server=await createServer(config);
await server.listen();
url=server.resolvedUrls.local[0]
}
const child=spawn('node_modules/electron/dist/electron.exe',['.qt-test/test.cjs',url],{stdio:'inherit',windowsHide:true});
child.on('exit',async(code)=>{await server?.close();process.exit(code)});
