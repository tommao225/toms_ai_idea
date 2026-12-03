import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true,args:['--no-sandbox','--disable-gpu','--hide-scrollbars']});
for (const route of ['#/places','#/places/beiqixigu','#/places/meiguhu','#/places/pangzhen']){
  const p=await b.newPage(); const bad=[];
  p.on('response',r=>{if(r.status()>=400) bad.push(r.status()+' '+r.url())});
  await p.goto('http://127.0.0.1:4173/'+route,{waitUntil:'networkidle0'});
  console.log(route,JSON.stringify({title:await p.title(),cards:await p.evaluate(()=>document.querySelectorAll('.place-card,.work-card').length),bad:bad.slice(0,2)}));
  await p.close();
}
await b.close();
