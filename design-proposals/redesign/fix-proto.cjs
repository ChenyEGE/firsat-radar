const fs=require('fs')
let s=fs.readFileSync('index.html','utf8')
const rep=(a,b)=>{ if(!s.includes(a)){console.log('MISS',a.slice(0,40)); return} s=s.replace(a,b) }
// home band taller and hero text colors light
rep('<div class="band" style="height:290px"></div>\n        <div class="hero" style="padding-top:46px">', '<div class="band" style="height:335px"></div>\n        <div class="hero" style="padding-top:46px;color:#fff">')
rep('.band{position:absolute;top:0;left:0;right:0;background:linear-gradient(180deg,var(--teal),var(--teal-2));border-radius:0 0 28px 28px;color:#fff;z-index:1}', '.band{position:absolute;top:0;left:0;right:0;background:linear-gradient(180deg,var(--teal),var(--teal-2));border-radius:0 0 28px 28px;color:#fff;z-index:1}\n  .hero .hello,.hero .date,.hero .sub{color:#fff}\n  .hero .date,.hero .sub{opacity:.8}')
// mascot tip: place in body after filters normally; keep absolute, lower to 600? Simplest: change top to 560px, and grid margin-top back to 11
rep('.mascot-tip{position:absolute;right:12px;top:282px;', '.mascot-tip{position:absolute;right:10px;top:596px;')
rep('<div class="grid" style="margin-top:116px">', '<div class="grid" style="margin-top:11px">')
// sheet band taller
rep('<div class="band" style="height:290px"></div>\n        <div class="hero" style="padding-top:46px;opacity:.4">', '<div class="band" style="height:335px"></div>\n        <div class="hero" style="padding-top:46px;opacity:.4;color:#fff">')
fs.writeFileSync('index.html', s)
console.log('fixed')
