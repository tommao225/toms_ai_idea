import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true,args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage(); await p.setViewport({width:1440,height:1000});
const errors=[]; p.on('pageerror',e=>errors.push(String(e))); p.on('console',m=>{if(m.type()==='error') errors.push(m.text())});
async function go(route){await p.goto('http://127.0.0.1:4173/#'+route,{waitUntil:'networkidle0'}); await p.evaluate(()=>document.fonts.ready);}
await go('/books');
const books=await p.evaluate(()=>{
 const nav=[...document.querySelectorAll('.nav-link')].map(a=>a.textContent.trim());
 const cards=[...document.querySelectorAll('.book-card')];
 const rows={}; for(const c of cards){const y=Math.round(c.getBoundingClientRect().top); (rows[y]??=[]).push(c.getAttribute('href'));}
 const rowSizes=Object.values(rows).map(r=>r.length);
 return {nav,count:cards.length,rowSizes,hasChips:!!document.querySelector('#category-filter'),hasSearch:!!document.querySelector('#book-search'),firstArt:cards[0]?.querySelector('img')?.getAttribute('src'),thirdArt:cards[2]?.querySelector('img')?.getAttribute('src')};
});
console.log('BOOKS',JSON.stringify(books));
await p.type('#book-search','阿花'); await new Promise(r=>setTimeout(r,300));
console.log('SEARCH', await p.evaluate(()=>[...document.querySelectorAll('.book-card')].filter(c=>!c.hidden).length));
await go('/titles');
const titles=await p.evaluate(()=>({calligraphy:document.querySelectorAll('.calligraphy-card').length, visibleNotes:[...document.querySelectorAll('.calligraphy-card figcaption span')].filter(e=>getComputedStyle(e).display!=='none').length, endings:[...document.querySelectorAll('.ending-card img')].map(i=>i.getAttribute('src')), endingText:[...document.querySelectorAll('.ending-card')].map(e=>e.textContent.trim()).filter(Boolean)}));
console.log('TITLES',JSON.stringify(titles));
await go('/books/the-order');
console.log('ORDER', await p.evaluate(()=>document.querySelector('.book-hero-page')?.getAttribute('src')));
await go('/books/hua-the-bride');
await p.click('.page-row'); await new Promise(r=>setTimeout(r,300));
console.log('READER', await p.evaluate(()=>({cols:document.querySelectorAll('.v-col').length,hidden:document.querySelector('#reader').hidden})));
await p.click('#reader-layout'); await new Promise(r=>setTimeout(r,200));
console.log('LAYOUT', await p.evaluate(()=>({cols:document.querySelectorAll('.v-col').length,ps:document.querySelectorAll('#reader-text p').length})));
console.log('ERRORS', errors);
await b.close();
