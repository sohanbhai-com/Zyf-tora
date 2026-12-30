<?php
require __DIR__ . '/db.php';
$data = [
  'categories' => run('SELECT CAST(id AS TEXT) AS id, name FROM categories ORDER BY id')->fetchAll(),
  'games' => run('SELECT CAST(id AS TEXT) AS id, name, CAST(cat AS TEXT) AS cat, img, link FROM games ORDER BY id')->fetchAll(),
];
?>
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>SOHAN GAME</title>
<link rel="icon" href="favicon.ico" sizes="48x48">
<link rel="icon" type="image/png" sizes="32x32" href="favicon-32.png">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<link rel="manifest" href="manifest.json">
<meta name="application-name" content="SOHAN GAME">
<meta name="apple-mobile-web-app-title" content="SOHAN GAME">
<meta name="theme-color" content="#1f2430">
<link href="https://fonts.googleapis.com/css2?family=Baloo+Da+2:wght@500;700;800&display=swap" rel="stylesheet">
<style>
:root{--ink:#1f2430;--red:#e8432e}
*{box-sizing:border-box;margin:0}
[hidden]{display:none!important}
html{color-scheme:light;scroll-behavior:smooth}
body{background:#fff;color:var(--ink);font-family:"Baloo Da 2",system-ui,sans-serif;font-weight:500}
body::before{content:"";display:block;height:9px;background:linear-gradient(90deg,#e8432e 25%,#f5b301 0 50%,#1fa971 0 75%,#2f6fed 0)}
button:focus-visible,input:focus-visible{outline:3px solid #f5b301;outline-offset:2px}
header,nav,main,footer{max-width:1080px;margin:0 auto;padding-inline:20px}
header{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;padding-block:16px}
h1{display:flex;flex-direction:column;font-size:2.1rem;font-weight:800;line-height:1}
h1 svg{width:100%;height:12px;fill:none;stroke:var(--red);stroke-width:4;stroke-linecap:round}
#q{flex:1;min-width:210px;max-width:400px;font:inherit;color:var(--ink);background:#fff;padding:8px 20px;border:2px solid var(--ink);border-radius:30px;box-shadow:0 4px 0 var(--ink)}
nav{position:sticky;top:0;z-index:20;background:#fff;display:flex;gap:12px;overflow-x:auto;padding-block:10px 14px}
nav:empty{display:none}
nav button{flex:none;display:flex;align-items:center;gap:8px;font:inherit;font-weight:700;color:var(--ink);background:#fff;border:2px solid var(--ink);border-radius:30px;padding:3px 18px;box-shadow:0 4px 0 var(--ink);cursor:pointer}
nav button::before{content:"";width:10px;height:10px;border-radius:50%;background:var(--c,var(--red))}
nav button:active{translate:0 4px;box-shadow:none}
nav button:nth-child(4n+2),section:nth-of-type(4n+2){--c:#2f6fed}
nav button:nth-child(4n+3),section:nth-of-type(4n+3){--c:#1fa971}
nav button:nth-child(4n),section:nth-of-type(4n){--c:#e59f00}
.hero,#stage{max-width:1040px;width:calc(100% - 40px);margin:14px auto}
.hero{display:flex;flex-wrap:wrap;gap:20px;align-items:center;justify-content:space-around;padding:26px 30px;border:2px solid var(--ink);border-radius:28px;background:radial-gradient(#d5d9e2 1.3px,transparent 1.6px) 0 0/18px 18px;box-shadow:8px 8px 0 #f5b301}
.hero h3{font-size:clamp(1.8rem,6vw,2.8rem);line-height:1.15;max-width:11em}
.hero p{margin:8px 0 14px;color:#565c6b}
#go{font:inherit;font-weight:700;color:#fff;background:var(--red);border:2px solid var(--ink);border-radius:30px;padding:5px 24px;box-shadow:0 5px 0 var(--ink);cursor:pointer}
#go:active{translate:0 5px;box-shadow:none}
.joy{position:relative;width:190px;height:170px}
.joy i{position:absolute}
.base{left:10px;right:10px;bottom:12px;height:56px;background:var(--ink);border-radius:18px;box-shadow:0 10px 0 #0b0d12,inset 0 6px 0 #ffffff26}
.stick{left:52px;bottom:62px;width:18px;height:68px;background:#c9ced8;border:3px solid var(--ink);border-radius:9px;transform-origin:bottom;transform:rotate(-12deg);transition:transform .25s}
.stick::after{content:"";position:absolute;left:50%;top:-34px;translate:-50% 0;width:52px;height:52px;border-radius:50%;background:var(--red);border:3px solid var(--ink);box-shadow:inset -8px -8px 0 #0002,inset 8px 8px 0 #fff4}
.hero:hover .stick{transform:rotate(12deg)}
.b1,.b2{bottom:58px;width:32px;height:18px;border:3px solid var(--ink);border-radius:50%}
.b1{right:62px;background:#f5b301}.b2{right:22px;background:#2f6fed}
h2{display:flex;align-items:center;gap:10px;font-size:1.45rem;font-weight:800;margin:32px 0 16px;scroll-margin-top:80px}
h2::before{content:"";width:12px;height:28px;border-radius:6px;background:var(--c,var(--red))}
h2 small{margin-left:auto;font-size:.8rem;border:2px solid var(--c,var(--red));border-radius:20px;padding:0 12px}
#ring{display:flex;justify-content:center;align-items:center;padding:4px 0 20px}
#ring button{position:relative;z-index:calc(9 - var(--a)*2);width:clamp(76px,22vw,160px);aspect-ratio:1;margin:0 -8px;padding:5px;background:#fff;border:2px solid var(--ink);border-radius:20px;box-shadow:0 16px 20px -8px #1f243066;cursor:pointer;transform:perspective(700px) rotateY(calc(var(--d)*-18deg)) scale(calc(1 - var(--a)*.08));transition:translate .2s}
#ring button:hover{translate:0 -8px}
#ring img{width:100%;height:100%;object-fit:cover;border-radius:13px}
main{min-height:30vh;scroll-margin-top:60px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:24px 18px;padding-bottom:32px;border-bottom:3px dashed #d8dbe2}
.game{position:relative;font:inherit;font-weight:700;color:var(--ink);background:#fff;border:2px solid var(--ink);border-radius:18px;padding:6px 6px 5px;cursor:pointer;box-shadow:0 6px 0 var(--c,var(--red));transition:translate .15s,box-shadow .15s}
.game:hover{translate:0 -4px;box-shadow:0 10px 0 var(--c,var(--red))}
.game img{display:block;width:100%;aspect-ratio:1;object-fit:cover;border-radius:11px}
.game span{display:block;margin-top:5px;line-height:1.3}
.game::after{content:"Play";position:absolute;right:12px;top:12px;font-size:.75rem;background:#fff;border:2px solid var(--ink);border-radius:20px;padding:0 9px}
.empty{grid-column:1/-1;text-align:center;color:#6b7080;border:2px dashed #cfd3dc;border-radius:16px;padding:20px;margin-top:10px}
footer{margin-top:40px;padding-block:22px;text-align:center;font-weight:700;border-top:3px solid var(--ink)}
#pop{position:fixed;inset:0;z-index:30;display:none;flex-direction:column;background:#fff}
#pop.open{display:flex;animation:fade .2s}
@keyframes fade{from{opacity:0}}
.bar{display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:3px solid var(--ink)}
.bar b{flex:1;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.bar a{color:var(--ink);font-size:.85rem}
.bar button{font:inherit;font-size:.9rem;color:var(--ink);background:#fff;border:2px solid var(--ink);border-radius:20px;padding:2px 12px;cursor:pointer}
.bar #close{background:var(--red);color:#fff}
#frame{flex:1;position:relative;min-height:0;background:#fff}
#frame::before{content:"";position:absolute;inset:0;margin:auto;width:48px;height:48px;border-radius:50%;border:5px solid #eee;border-top-color:var(--red);animation:turn .8s linear infinite}
@keyframes turn{to{rotate:360deg}}
iframe{position:relative;width:100%;height:100%;border:0;opacity:0}
iframe.on{opacity:1;background:#fff}
@media(prefers-reduced-motion:reduce){*,*::before{animation:none!important;transition:none!important}}
.chip{display:inline-block;background:#fff;border:2px solid var(--ink);border-radius:20px;padding:0 12px;font-size:.85rem}
.brand{flex-direction:row;align-items:center;gap:10px;font-size:1.7rem}
.brand img{border-radius:14px}
.brand span{display:flex;flex-direction:column}
footer img{width:40px;height:40px;border-radius:9px;vertical-align:middle;margin-right:8px}
</style>
</head>
<body>
<header><h1 class="brand"><img src="logo.png" alt="" width="64" height="64"><span>SOHAN GAME<svg viewBox="0 0 150 12" aria-hidden="true"><path d="M3 8C35 3 70 4 98 6s35 1 49-3"/></svg></span></h1>
<input id="q" type="search" placeholder="Search games" aria-label="Search games"></header>
<nav id="nav"></nav>
<div class="hero" id="hero"><div><h3>Play something fun today</h3><p>Pick a game and start playing right here.</p><p><span class="chip"><?= count($data["games"]) ?> games</span> <span class="chip"><?= count($data["categories"]) ?> categories</span></p><button id="go">Browse games</button></div>
<div class="joy" aria-hidden="true"><i class="stick"></i><i class="base"></i><i class="b1"></i><i class="b2"></i></div></div>
<div id="stage" hidden><h2>Just added</h2><div id="ring"></div></div>
<main id="list"></main>
<footer><img src="logo.png" alt="">&copy; SOHAN GAME</footer>
<div id="pop" role="dialog" aria-modal="true">
<div class="bar"><b id="title"></b><a id="ext" target="_blank" rel="noopener">New tab</a><button id="full">Full screen</button><button id="close">Close</button></div>
<div id="frame"></div></div>
<script>
let data=<?= json_encode($data, JSON_HEX_TAG|JSON_HEX_AMP|JSON_HEX_APOS|JSON_HEX_QUOT|JSON_INVALID_UTF8_SUBSTITUTE) ?>;
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');

function load(){render();}
function render(){
  const q=$('q').value.trim().toLowerCase();
  let html='',nav='';
  data.categories.forEach((c,i)=>{
    const games=data.games.filter(g=>g.cat===c.id&&g.name.toLowerCase().includes(q));
    if(q&&!games.length)return;
    nav+=`<button data-go="c${i}">${esc(c.name)}</button>`;
    html+=`<section><h2 id="c${i}">${esc(c.name)}<small>${games.length} game${games.length===1?'':'s'}</small></h2><div class="grid">`+
      (games.map(g=>`<button class="game" data-id="${esc(g.id)}"><img src="${esc(g.img)}" alt="" loading="lazy"><span>${esc(g.name)}</span></button>`).join('')||'<p class="empty">No games here yet</p>')+
      '</div></section>';
  });
  $('nav').innerHTML=nav;
  $('list').innerHTML=html||`<p class="empty">${q?'No game found with that name':'No games yet. Check back soon.'}</p>`;
}
function openGame(g){
  if(!/^https?:\/\//i.test(g.link))return;
  const f=document.createElement('iframe');
  f.allow='fullscreen; autoplay; gamepad';
  f.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-popups allow-pointer-lock allow-orientation-lock');
  f.onload=()=>f.className='on'; setTimeout(()=>f.className='on',4000);
  f.src=g.link;              // DOM-ready: set src before attaching, so no extra history entry is made
  $('frame').replaceChildren(f);
  $('title').textContent=g.name; $('ext').href=g.link;
  $('pop').classList.add('open'); document.body.style.overflow='hidden';
  history.pushState({popup:true},'');
}
function hide(){
  if(document.fullscreenElement)document.exitFullscreen();
  $('pop').classList.remove('open'); $('frame').replaceChildren(); document.body.style.overflow='';
}
function closeBtn(){hide(); if(history.state&&history.state.popup)history.back();}

addEventListener('popstate',hide);          // mobile Back button
addEventListener('keydown',e=>{if(e.key==='Escape'&&$('pop').classList.contains('open'))closeBtn();});
$('close').onclick=closeBtn;
$('q').oninput=render;
$('nav').onclick=e=>{const id=e.target.dataset.go; if(id)$(id).scrollIntoView({behavior:'smooth'});};
$('list').onclick=e=>{const b=e.target.closest('.game'); if(b)openGame(data.games.find(g=>g.id===b.dataset.id));};
if(history.state&&history.state.popup)history.replaceState(null,'');

// newest games in a still 3D display
function stage(){
  const g=data.games.slice(-5).reverse(), searching=!!$('q').value.trim();
  $('hero').hidden=searching; $('stage').hidden=searching||g.length<3;
  $('ring').innerHTML=g.map((x,i)=>{const d=i-(g.length-1)/2;
    return `<button data-id="${esc(x.id)}" style="--d:${d};--a:${Math.abs(d)}" aria-label="${esc(x.name)}"><img src="${esc(x.img)}" alt=""></button>`;}).join('');
}
const draw=render;
render=()=>{draw(); stage();};
$('q').oninput=render;
$('ring').onclick=e=>{const b=e.target.closest('button'); if(b)openGame(data.games.find(g=>g.id===b.dataset.id));};
$('full').onclick=()=>$('frame').requestFullscreen?.();
$('go').onclick=()=>$('list').scrollIntoView();
load();
</script>
</body>
</html>
