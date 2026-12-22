import React from "react"
import {createRoot} from "react-dom/client"
import "/src/index.css"
import "/src/components/quotes/quotes.css"
import {QuoteSend} from "/src/components/quotes/QuoteSend"
import {QuoteReviewDialog} from "/src/components/quotes/QuoteReviewDialog"
import {getCompanyLogo} from "/src/components/formats/companyLogos"
import {findFormatPartner} from "/src/data/formatPartners"
import d from "./excel.json"
const root=createRoot(document.querySelector("#root"))
const close=()=>root.render(null)
const code='CS-001-005948', client=d.client
const source={descripcion:d.description,agrupador:'TRABAJOS PRELIMINARES',um:'GBL',cantidad:'1',precio:'1,000.00'}
const data={code,client,subject:d.subject,count:28,previous:0,updated:1,kept:0,erpRates:[10,5,0],fileRates:[10,10,0],erpTotal:'60691.25',fileTotal:d.total}
const summary=()=>root.render(<QuoteSend inDollars={false} data={data} busy={false} close={close} send={close}/>)
window.showLogo=()=>{const logo=document.querySelector('.qt-client-logo');const img=new Image();img.src=getCompanyLogo(findFormatPartner(client).slug);logo.replaceChildren(img);return img.decode()}
window.createQuote=()=>root.render(<QuoteSend key="new" inDollars={false} data={{...data,code:'',updated:0,erpRates:data.fileRates,erpTotal:d.total}} busy={false} close={close} send={close}/>)
root.render(<QuoteReviewDialog review={{code,client,matched:0,newCount:27,extraCount:0,conflicts:[{sourceIndex:0,targetIndex:0,source,target:{...source,precio:'950.00'},item:'1.01'}]}} fileName={d.name} close={close} confirm={summary}/>)
