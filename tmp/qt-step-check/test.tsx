import React from 'react'
import {createRoot} from 'react-dom/client'
import '/src/index.css'
import '/src/components/sectionsDark.css'
import {QuotesView} from '/src/components/quotes/QuotesView'
import {QuoteSimulation} from '/src/components/quotes/QuoteSimulation'
const root=createRoot(document.querySelector('#root'))
window.calls=0
window.electronAPI={quotes:{onStage:()=>()=>{},history:async()=>[],prepare:async()=>({
 token:'t', code:'005948',client:'AJINOMOTO DEL PERU S.A.',subject:'CIVIL MECÁNICO AJM BOLSA',count:28,previous:0,updated:0,kept:0,erpRates:[10,5,0],fileRates:[10,10,0],erpTotal:'60691.25',fileTotal:'63330'
}),send:()=>{window.calls++;return new Promise(r=>window.receipt=verified=>r({verified,code:'CS-001-005948'}))}}}
window.demo=()=>root.render(<div className="qt"><QuoteSimulation code="005948" company="Ajinomoto" rate="" close={()=>root.render(null)} /></div>)
root.render(<QuotesView active/>)
