<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Skybound</title>
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 64 64%22%3E%3Crect width=%2264%22 height=%2264%22 rx=%2214%22 fill=%22%2314343c%22/%3E%3Cpath d=%22M0 46Q32 34 64 46V50a14 14 0 0 1-14 14H14A14 14 0 0 1 0 50z%22 fill=%22%23e39a35%22/%3E%3Cpath d=%22M32 5c2.6 3 4 8 4 14v6l21 15v6l-21-6v9l7 6v4l-11-3-11 3v-4l7-6v-9L7 46v-6l21-15v-6c0-6 1.4-11 4-14z%22 fill=%22%23f2efe6%22 stroke=%22%2314343c%22 stroke-width=%222%22 stroke-linejoin=%22round%22/%3E%3C/svg%3E">
<style>
/*__FONTS__*/
:root{--ink:#14201f;--paper:#f2efe6;--teal:#1f5560;--amber:#e39a35;--red:#e5533d;--line:rgba(242,239,230,.22)}
*{box-sizing:border-box;margin:0}
html,body{height:100%;overflow:hidden;background:var(--ink);color:var(--paper);
 font:16px/1.4 "Source Serif 4",Georgia,serif;font-variant-numeric:tabular-nums lining-nums}
body.pixel{font-family:"JetBrains Mono",Consolas,monospace;font-size:15px}
body.pixel canvas#view,body.pixel #mini,body.pixel #atlas canvas{image-rendering:pixelated}
body.pixel h1{letter-spacing:-.05em}
canvas#ov{position:fixed;inset:0;width:100%;height:100%;pointer-events:none}
canvas#view{position:fixed;inset:0;width:100%;height:100%;display:block;outline:0}
button,input,select{font:inherit;color:inherit}
:focus-visible{outline:2px solid var(--amber);outline-offset:2px}
[hidden]{display:none!important}

#hud{position:fixed;inset:0;pointer-events:none;text-shadow:0 1px 3px rgba(0,0,0,.75);user-select:none}
.read{position:absolute;bottom:28px}
.read b{display:block;font-size:46px;line-height:1;font-weight:600}
.read span{font-size:14px;opacity:.85}
.read i{display:block;font-style:normal;font-size:16px;margin-top:8px}
#spd{left:32px}#alt{right:32px;text-align:right}
#eng{position:absolute;left:50%;bottom:28px;transform:translateX(-50%);display:flex;gap:26px;align-items:flex-end;font-size:14px;text-align:center}
#eng b{display:block;font-size:20px;font-weight:600}
#thr.rev div{background:#F7C92B}#thrGo{position:absolute;top:-4px;height:14px;width:3px;margin-left:-3px;background:#FF3B2F}#thr{position:relative;width:120px;height:6px;background:rgba(0,0,0,.35);margin-bottom:8px}
#thr div{height:100%;width:100%;background:var(--paper);transform-origin:left;transform:scaleX(0)}
#view.film{filter:grayscale(1) contrast(1.25) brightness(1.05)}.shots{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px}.shots figure{margin:0;font-size:14px}.shots canvas{width:100%;border:1px solid var(--line)}
#inv{position:absolute;left:50%;bottom:106px;transform:translateX(-50%);display:flex;gap:6px}#inv div{position:relative;width:118px;padding:0 0 4px;border:1.5px solid rgba(242,239,230,.28);font-size:12px;line-height:1.25;text-align:center;white-space:nowrap}#inv i{display:block;width:100%;height:50px;margin:0 0 3px}#inv span{display:flex;align-items:center;justify-content:center;white-space:normal;min-height:2.5em;padding:0 4px;overflow-wrap:anywhere}#p-home{align-content:center}.big{font-size:clamp(38px,5vw,68px);line-height:1.05;margin:0 0 8px}#homeT{font-size:19px;color:var(--amber);font-weight:600;margin:0 0 6px}#homeP{max-width:52ch}#inv u{position:absolute;left:6px;top:3px;font-size:13px;text-decoration:none;opacity:.8}#inv .key{border:1px solid rgba(242,239,230,.7);padding:0 6px;opacity:1}#inv b{position:absolute;right:7px;top:3px;font-size:16px;font-weight:600}#inv .sel{border-color:var(--amber);color:var(--amber);box-shadow:0 0 0 1px var(--amber)}#inv .none{opacity:.5}
@media (max-width:900px){#inv div{width:80px}#inv i{height:36px}#inv span{font-size:11px}}
#side{position:absolute;left:32px;bottom:322px;display:grid;gap:6px}#tally{white-space:pre;font-size:15px;font-weight:600;line-height:1.5}#tally.leak{color:#FF9A85}
#arms{position:absolute;left:50%;bottom:204px;transform:translateX(-50%);white-space:pre;font-size:16px}
#gee{position:absolute;left:32px;bottom:126px;font-size:16px}
#hud.out>*:not(#note){visibility:hidden}
#ills{font-size:15px;white-space:pre-line;color:var(--amber);font-weight:600}
#flash{position:fixed;inset:0;pointer-events:none;background:#fffdf4}
#lids{position:fixed;inset:0;pointer-events:none;background:#000}
#dim{position:fixed;inset:0;pointer-events:none;background:radial-gradient(ellipse at center,transparent var(--hole,60%),rgba(0,0,0,.99) calc(var(--hole,60%) + 28%))}
#nav{position:absolute;top:22px;left:50%;transform:translateX(-50%);text-align:center}
#nav b{display:block;font-size:30px;line-height:1.1;font-weight:600}
#nav span{font-size:16px}
#heat{position:absolute;left:50%;bottom:86px;transform:translateX(-50%);width:150px;height:6px;background:rgba(242,239,230,.2);font-size:0}#heat i{display:block;height:100%;background:rgba(242,239,230,.75)}#heat.warm i{background:var(--amber)}#heat.hot i{background:var(--red)}
#warn{position:absolute;top:32%;left:50%;transform:translateX(-50%);white-space:nowrap;font-size:min(26px,2.1vw);font-weight:600;color:var(--red)}
#mark{position:absolute;left:0;top:0;font-size:14px;white-space:nowrap;padding-left:10px;border-left:2px solid var(--amber)}
#note{position:absolute;top:110px;left:50%;transform:translateX(-50%);text-align:center;font-size:18px;background:rgba(20,32,31,.78);padding:12px 20px;text-shadow:none}
#note b{display:block;font-size:26px;font-weight:600}
#stats{position:absolute;left:32px;top:22px;font-size:14px;white-space:pre}
#help{position:absolute;right:32px;top:24px;bottom:136px;margin:0;overflow:hidden;font-size:13px;line-height:1.45;display:grid;grid-template-columns:auto auto;gap:0 12px;align-content:start}
#help.low{top:calc(min(220px,30vw) + 34px)}
@media (max-height:790px){#help.low{top:24px;right:calc(min(220px,30vw) + 44px)}}
#help dt{font-weight:600}#help dd{margin:0;opacity:.9}
#mini{position:fixed;right:24px;top:20px;width:min(220px,30vw);height:min(220px,30vw);pointer-events:none}
#again{position:fixed;left:50%;bottom:32px;transform:translateX(-50%);z-index:3;width:min(520px,92vw);max-height:52vh;overflow:auto;padding:16px 20px;background:rgba(12,17,19,.9);border:1px solid var(--line);color:var(--paper)}#again h2{margin:0 0 10px;font-size:18px}#againL{display:grid;gap:6px}#againL button{display:flex;justify-content:space-between;gap:16px;width:100%;height:auto;padding:10px 14px;text-align:left;font:inherit;color:inherit;background:rgba(242,239,230,.08);border:1px solid var(--line);cursor:pointer}#againL button:hover,#againL button:focus-visible{background:rgba(227,154,53,.25)}
#atlas{position:fixed;inset:0;background:#131c1b;user-select:none}
#atlas canvas{position:absolute;inset:0;width:100%;height:100%;cursor:grab;touch-action:none}
#atlas canvas:active{cursor:grabbing}
#atlas header{position:absolute;left:0;top:0;padding:22px 32px;pointer-events:none;text-shadow:0 1px 4px #131c1b,0 0 14px #131c1b}
#atlas h2{font-size:34px;line-height:1.1;font-weight:600}
#atlas footer{position:absolute;left:32px;bottom:26px;display:flex;flex-wrap:wrap;gap:10px;align-items:center}
#atlas button{height:42px;padding:0 16px;background:rgba(19,28,27,.85);border:1px solid var(--line);cursor:pointer}
#atlas button:hover{background:#2a3836}

.shell{position:fixed;inset:0;display:grid;grid-template:auto 1fr auto / 236px minmax(0,1fr);background:linear-gradient(90deg,rgba(12,17,19,.97) 0,rgba(12,17,19,.9) 46%,rgba(12,17,19,.25) 74%,rgba(12,17,19,0) 100%);transition:opacity .25s}
.shell button,.shell select,.shell input{color:inherit}
.shell .bar{grid-column:1/-1;display:flex;align-items:center;gap:28px;padding:14px 28px;background:rgba(8,12,13,.92);border-bottom:1px solid var(--line)}
.brand{font-size:22px;font-weight:600}
.bar span{font-size:14px;opacity:.75}
.bar .push{margin-left:auto}
.nav{display:flex;flex-direction:column;padding:22px 0;gap:2px;border-right:1px solid var(--line);overflow:auto}
.nav button{all:unset;box-sizing:border-box;cursor:pointer;padding:11px 28px;font-size:19px;border-left:3px solid transparent}
.nav button:hover{background:rgba(242,239,230,.07)}
.nav button[aria-current=page]{border-color:var(--amber);background:rgba(227,154,53,.13)}
.nav button:focus-visible{outline:2px solid var(--amber);outline-offset:-3px}
.nav button.main{background:var(--amber);color:var(--ink);font-weight:600;margin:0 20px 12px;padding:12px 18px;border:0}
.nav button.main:hover{background:#f0ad4e}
.nav button:disabled{opacity:.55;cursor:default}
.nav hr{border:0;border-top:1px solid var(--line);margin:12px 20px}
.page{min-width:0;overflow:auto;padding:26px 34px 34px;max-width:900px}
.page[hidden]{display:none}
.page h1{font-size:34px;line-height:1.1;font-weight:600;margin-bottom:6px;text-wrap:balance}
.page>p{max-width:62ch;opacity:.85;margin-bottom:18px}
.page h2{font-size:18px;font-weight:600;margin:24px 0 10px}
#p-build{max-width:720px;background:rgba(12,17,19,.8);color-scheme:dark;accent-color:var(--amber)}@media (min-width:861px) and (min-height:700px){.sum{position:sticky;top:-26px;z-index:1;background:#0d1315;padding:8px 0;border-bottom:1px solid var(--line)}}#p-build .stats{grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px 16px;margin:6px 0 12px}#p-build .stats b{font-size:21px}
.tell p{font-size:15px;margin:3px 0;max-width:62ch}.tell .bad{color:var(--amber);font-weight:600}
.build{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,230px),1fr));gap:12px 24px;align-items:end}.build .top{display:flex;justify-content:space-between;gap:10px}.build b{font-weight:600}
.build select{width:100%}.build input[type=range]{width:100%;min-width:0}.build input[type=color]{width:100%;height:42px;padding:4px;background:#1b2426;border:1px solid var(--line);cursor:pointer}
.page .alt{background:rgba(12,17,19,.85);color:var(--paper)}.page .alt:hover{background:#2a3836}
.foot{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px 30px;padding:12px 28px;background:rgba(8,12,13,.92);border-top:1px solid var(--line);font-size:14px}
.foot b{font-size:17px;font-weight:600}
.tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px}
.tile{all:unset;box-sizing:border-box;cursor:pointer;padding:16px 18px;min-height:112px;display:grid;align-content:space-between;gap:10px;background:rgba(242,239,230,.06);border:1px solid var(--line)}
.tile:hover,.tile[aria-pressed=true]{background:rgba(227,154,53,.16);border-color:var(--amber)}
.tile:focus-visible{outline:2px solid var(--amber);outline-offset:2px}
.tile:disabled{opacity:.55;cursor:default}
.tile b{font-size:20px;font-weight:600}
.tile span{font-size:14px;line-height:1.35;opacity:.85}
.tabs{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px}
.tabs button{all:unset;cursor:pointer;padding:7px 14px;border:1px solid var(--line)}
.tabs button:hover{background:rgba(242,239,230,.08)}
.tabs button[aria-selected=true]{border-color:var(--amber);background:rgba(227,154,53,.16)}
.tabs button:focus-visible{outline:2px solid var(--amber);outline-offset:2px}
.split{display:grid;grid-template-columns:minmax(230px,330px) minmax(0,1fr);gap:26px;align-items:start}
.list{display:grid;border-top:1px solid var(--line)}
.list button{all:unset;box-sizing:border-box;cursor:pointer;display:flex;justify-content:space-between;gap:12px;padding:10px 12px;border-bottom:1px solid var(--line)}
.list button:hover{background:rgba(242,239,230,.07)}
.list button[aria-current=true]{background:rgba(227,154,53,.18)}
.list button:focus-visible{outline:2px solid var(--amber);outline-offset:-2px}
.list i{font-style:normal;font-size:14px;opacity:.8}
.brief h2{margin-top:0;font-size:26px}
.brief p{margin:8px 0 14px;max-width:52ch}
.brief ol{padding-left:20px;margin-bottom:16px;display:grid;gap:3px}
.go{height:46px;padding:0 24px;background:var(--amber)!important;border:0;color:var(--ink)!important;font-weight:600;cursor:pointer}
.go:hover{background:#f0ad4e!important}.go:disabled{opacity:.5;cursor:default}
.alt{height:42px;padding:0 16px;background:transparent;border:1px solid var(--line);cursor:pointer}
.alt:hover{background:rgba(242,239,230,.1)}
.row{display:flex;flex-wrap:wrap;gap:14px;margin:14px 0;align-items:end}
.page label{display:grid;gap:4px;font-size:14px}
.page input[type=text],.page input[type=search],.page select{height:42px;padding:0 12px;background:rgba(0,0,0,.35);border:1px solid var(--line);min-width:160px;font:inherit}
.page option,.page optgroup{background:#0c1113}
.check{display:flex!important;align-items:center;gap:8px!important;min-height:42px;font-size:16px!important}
.spec{display:grid;grid-template-columns:auto 1fr auto;gap:7px 14px;align-items:center;margin:16px 0;max-width:560px;font-size:15px}
.spec div{height:6px;background:rgba(242,239,230,.14)}.spec div i{display:block;height:100%;background:var(--amber)}
.stats{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:18px;margin-bottom:8px}
.stats b{display:block;font-size:30px;font-weight:600;line-height:1.1}
.stats span{font-size:14px;opacity:.8}
.find{display:block;max-width:420px;margin:0 0 6px}.find input{width:100%}.keys [hidden]{display:none}
#songList{list-style:none;margin:0 0 18px;padding:0;max-width:680px}#songList li{display:flex;gap:10px;align-items:center;padding:6px 0;border-bottom:1px solid var(--line)}#songList span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#songList .now span{color:var(--amber);font-weight:600}#songList .bad span{opacity:.6}#songList button{background:rgba(242,239,230,.1);color:var(--paper);border:1px solid rgba(242,239,230,.45);cursor:pointer;padding:4px 10px}#songList button:hover{background:rgba(227,154,53,.22)}
.keys{display:grid;grid-template-columns:auto 1fr auto 1fr;gap:6px 18px;max-width:680px}
.keys dt{font-weight:600}.keys dt button,#keysBack{background:rgba(242,239,230,.1);color:var(--paper);border:1px solid rgba(242,239,230,.45);cursor:pointer;padding:4px 10px}.keys dt button:hover,#keysBack:hover{background:rgba(227,154,53,.22);border-color:var(--amber)}.keys dt button{min-width:92px;text-align:center}.keys dt button.ask{color:var(--amber);border-color:var(--amber)}.keys{align-items:center}.keys dd{margin:0;opacity:.88}
#credit{font-size:13px;opacity:.75;margin-top:18px}
#goals{position:absolute;left:32px;top:22px;font-size:16px;display:grid;gap:3px;max-width:340px}
#goals b{font-size:18px;font-weight:600}
#goals .done{opacity:.6;text-decoration:line-through}#goals .later{opacity:.6}#goals .now{color:var(--amber)}
#stats{top:auto!important;bottom:190px}
@media (max-width:860px){.shell{grid-template:auto auto 1fr auto / minmax(0,1fr)}.nav{flex-direction:row;padding:0;border-right:0;border-bottom:1px solid var(--line);overflow-x:auto}.nav button{white-space:nowrap;padding:12px 16px;border-left:0}.nav button.main{margin:6px}.nav hr{display:none}.page{padding:18px}.split{grid-template-columns:minmax(0,1fr)}.keys{grid-template-columns:auto 1fr}.read b{font-size:32px}#eng{gap:14px}.bar{flex-wrap:wrap;gap:8px 18px;padding:10px 16px}}
#inv em{display:block;font-style:normal;font-size:11px;opacity:.8}#inv em.best{color:var(--amber);opacity:1;font-weight:600}.swap{position:sticky;top:0;z-index:2;background:#3b2c10;border-left:4px solid var(--amber);padding:10px 14px;margin:0 0 14px}.keys .moved{border-color:var(--amber);color:var(--amber)}
#load{position:fixed;inset:0;z-index:50;overflow:hidden;background:linear-gradient(180deg,#0d1c26 0,#1d4652 38%,#5d8580 58%,#e0a765 74%,#f0c78c 79%);transition:opacity .7s;color:var(--paper)}
body.pixel #load,body.pixel #load *{font-family:"JetBrains Mono",Consolas,monospace!important}
#load.gone{opacity:0;pointer-events:none}
#load .sun{position:absolute;left:68%;top:66%;width:15vmin;height:15vmin;border-radius:50%;background:#ffe6b8;box-shadow:0 0 9vmin 5vmin rgba(255,214,150,.5)}
#load .cl{position:absolute;height:3.2vmin;border-radius:9vmin;background:rgba(255,238,214,.28);animation:drift 38s linear infinite}
#load .land{position:absolute;left:0;bottom:0;width:100%;height:36%}
#load .fly{position:absolute;left:0;top:39%;width:100%;transition:transform .9s cubic-bezier(.3,.7,.3,1)}
#load .fly svg{display:block;width:21vmin;margin-left:4%;animation:bob 4.5s ease-in-out infinite;overflow:visible}
#load .say{position:absolute;left:7%;right:7%;bottom:7%}
#load h1{position:absolute;left:7%;top:9%;font-size:clamp(46px,9vw,118px);line-height:1;font-weight:600;letter-spacing:-.02em}
#load .sub{position:absolute;left:7.3%;top:calc(9% + clamp(54px,10vw,132px));font-size:19px;opacity:.85}
#load .row2{display:flex;justify-content:space-between;align-items:baseline;gap:24px;font-size:20px;font-weight:600}
#load .tip{margin-top:12px;font-size:16px;opacity:.8;min-height:1.4em}
#load .bar2{margin-top:12px;height:4px;background:rgba(242,239,230,.22);overflow:hidden}
#load .bar2 i{display:block;height:100%;background:var(--amber);transform-origin:left;transform:scaleX(0);transition:transform .6s ease-out}
@keyframes drift{from{transform:translateX(110vw)}to{transform:translateX(-60vw)}}
@keyframes bob{0%,100%{transform:translateY(0) rotate(-3deg)}50%{transform:translateY(-2.2vmin) rotate(-5deg)}}
#fail{z-index:60}
#load.px{background:#0d1c26}#load.px canvas{display:block;image-rendering:pixelated}#load.px>canvas{position:absolute;left:0;top:0;width:100%!important;height:100%!important}
#load.px .sun,#load.px .land{display:none}#load.px .cl{background:none;border-radius:0;opacity:.3}
#load.px .fly{transition-timing-function:steps(14)}#load.px .fly canvas{margin-left:4%;animation:bobpx 4.5s steps(6) infinite alternate}
#load.px .bar2{height:var(--u2)}#load.px .bar2 i{transition-timing-function:steps(8)}
@keyframes bobpx{from{transform:translateY(0)}to{transform:translateY(calc(var(--u) * -6))}}
@media (prefers-reduced-motion:reduce){#load *{animation:none!important}.shell{transition:none}}
#fail{position:fixed;inset:auto 0 0 0;max-height:60%;overflow:auto;background:#3a1410;padding:18px 24px;font-size:14px;z-index:9}
#fail pre{white-space:pre-wrap;margin-top:8px;font:12px/1.4 Consolas,monospace;user-select:text}
@media (max-width:760px){#help{display:none}.keys{grid-template-columns:auto 1fr}.read b{font-size:32px}#eng{gap:14px}}
</style>
</head>
<body>
<script>/* pixel mode: mono font before the first word is drawn */try{if(+JSON.parse(localStorage.getItem('flight-sim')||'{}').pixel>0)document.body.classList.add('pixel')}catch(e){}</script>
<div id="load" role="status" aria-label="Loading">
  <div class="sun"></div>
  <div class="cl" style="top:24%;width:34vmin;animation-duration:52s;animation-delay:-12s"></div><div class="cl" style="top:33%;width:52vmin;animation-delay:-27s"></div><div class="cl" style="top:51%;width:44vmin;animation-duration:29s;animation-delay:-6s"></div><div class="cl" style="top:46%;width:22vmin;animation-duration:33s;animation-delay:-21s"></div>
  <svg class="land" viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true"><path fill="#6f8478" d="M0 78 70 44 130 70 210 20 290 72 350 50 430 84 520 34 600 76 690 48 770 82 860 40 940 74 1000 52V200H0Z"/><path fill="#33565a" d="M0 112Q120 70 240 104T480 98T720 106T1000 88V200H0Z"/><path fill="#14282c" d="M0 142Q180 108 380 138T760 132T1000 126V200H0Z"/></svg>
  <h1>Skybound</h1><p class="sub">Every flight, a new world</p>
  <div class="fly" id="loadF"><svg viewBox="0 0 200 70" aria-hidden="true"><path fill="#f2efe6" d="M4 12 22 10 44 32 150 30Q184 31 197 40 186 48 150 49L52 49Q24 46 14 38Z"/><path fill="#c9d0cc" d="M78 42 132 42 74 66 58 66Z"/><path fill="#e39a35" d="M4 12 22 10 34 22 12 24Z"/><path fill="#1f5560" d="M150 33Q168 33 178 38L152 39Z"/></svg></div>
  <div class="say"><div class="row2"><span id="loadT">Loading</span><span id="loadP">0%</span></div><div class="bar2"><i id="loadB"></i></div><p class="tip" id="loadH"></p></div>
</div>
<script>
// Loading screen. LOAD(share 0..1, what happens now) never goes back; at 1 it fades away
(function () {
  var el = function (i) { return document.getElementById(i); }, top = 0, tips = ['Fire a missile without a lock and you steer it yourself, with the mouse or {KeyW} {KeyA} {KeyS} {KeyD}.', 'Press {BracketLeft} to jump between all your missiles and bombs in the air.', '{Boom} blows up the missile you are watching.', 'Set a route on the map and the autopilot flies it.', 'Drop a nuclear bomb from above 3,000 metres, then turn away at once.', 'Hold the right mouse button to look all the way round.', 'Every fighter jet can fly the cobra: hold {KeyU}.', 'Flares only help while a missile is still on its way.', 'You can build your own plane in the menu.'], n = Math.floor(Math.random() * tips.length);
  var own = {}, big = 0; try { var o = JSON.parse(localStorage.getItem('flight-sim') || '{}'); own = o.binds || {}; big = [2, 3, 4, 5, 6, 8].indexOf(o.pixel) < 0 ? 0 : o.pixel; } catch (e) { /* no storage */ }
  // Pixel mode: the same picture painted small and enlarged without smoothing. u = one big pixel in page pixels, as large as in the game but at least 3
  function pixels(u) {
    var L = el('load'), W = Math.ceil(innerWidth / u), H = Math.ceil(innerHeight / u), vm = Math.min(innerWidth, innerHeight) / 100 / u, all = function (q) { return [].slice.call(L.querySelectorAll(q)); };
    document.body.classList.add('pixel'); L.classList.add('px'); L.style.setProperty('--u', u + 'px'); L.style.setProperty('--u2', 2 * u + 'px');
    function pic(w, h, draw) {
      var c = document.createElement('canvas'), g, d, i; c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); c.style.width = c.width * u + 'px'; c.style.height = c.height * u + 'px'; g = c.getContext('2d'); draw(g, c.width, c.height);
      d = g.getImageData(0, 0, c.width, c.height); for (i = 3; i < d.data.length; i += 4) d.data[i] = d.data[i] > 127 ? 255 : 0; g.putImageData(d, 0, 0); return c;          // hard edges
    }
    var stops = [[0, 13, 28, 38], [0.38, 29, 70, 82], [0.58, 93, 133, 128], [0.74, 224, 167, 101], [0.79, 240, 199, 140], [1.01, 240, 199, 140]], grid = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    L.insertBefore(pic(W, H, function (g) {
      var d = g.createImageData(W, H), sx = W * 0.68 + 7.5 * vm, sy = H * 0.66 + 7.5 * vm;
      for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
        var n = (grid[(y & 3) * 4 + (x & 3)] + 0.5) / 16, t = Math.min(1, Math.floor(y / H * 26 + n) / 26), k = 1, i = (y * W + x) * 4, r = Math.sqrt((x - sx) * (x - sx) + (y - sy) * (y - sy)) / vm, sun = r < 7.5;
        while (t > stops[k][0]) k++; var a = stops[k - 1], b = stops[k], m = (t - a[0]) / (b[0] - a[0]), glow = 0.6 * Math.floor(Math.max(0, 1 - (r - 7.5) / 15) * 5 + n) / 5, to = [255, 214, 150], sc = [255, 230, 184];
        for (var j = 0; j < 3; j++) { var v = a[j + 1] + (b[j + 1] - a[j + 1]) * m; d.data[i + j] = sun ? sc[j] : v + (to[j] - v) * glow; } d.data[i + 3] = 255;
      }
      g.putImageData(d, 0, 0);
      all('.land path').forEach(function (p) { g.drawImage(pic(W, H, function (q) { q.translate(0, H * 0.64); q.scale(W / 1000, H * 0.36 / 200); q.fillStyle = p.getAttribute('fill'); q.fill(new Path2D(p.getAttribute('d'))); }), 0, 0); });
    }), L.firstChild);
    all('.cl').forEach(function (c) {
      c.style.animationTimingFunction = 'steps(' + Math.round(1.7 * W) + ')';
      c.appendChild(pic(c.offsetWidth / u, 3.6 * vm, function (g, w, h) { g.fillStyle = '#ffeed6'; g.fillRect(w * 0.08, h * 0.5, w * 0.84, h); g.fillRect(0, h * 0.75, w, h); g.fillRect(w * 0.25, 0, w * 0.4, h); }));
    });
    var fly = el('loadF'), svg = fly.firstElementChild; svg.style.display = 'none';
    fly.appendChild(pic(23 * vm, 10 * vm, function (g) { var k = 21 * vm / 200; g.translate(vm, 2 * vm); g.rotate(-0.06); g.scale(k, k); all('#loadF path').forEach(function (p) { g.fillStyle = p.getAttribute('fill'); g.fill(new Path2D(p.getAttribute('d'))); }); }));
    // All words stay real text in JetBrains Mono, never big pixels (user's wish)
    L.style.fontFamily = '"JetBrains Mono",Consolas,monospace';
  }
  if (big) try { pixels(Math.max(3, big) / (window.devicePixelRatio || 1)); } catch (e) { el('load').classList.remove('px'); }
  function key(m, a) { var used = false; for (var q in own) if (own[q] === 'Space') used = true; var c = String(own[a] || (a === 'Boom' ? used ? 'Delete' : 'Space' : a)); return { BracketLeft: '[', BracketRight: ']', Comma: ',', Period: '.', Slash: '/', Semicolon: ';' }[c] || c.replace(/^Key|^Digit|^Arrow/, '').replace(/([a-z])([A-Z])/g, '$1 $2'); }       // the player's own keys
  function tip() { var h = el('loadH'); if (h) h.textContent = tips[n++ % tips.length].replace(/\{(\w+)\}/g, key); else clearInterval(clock); } var clock = setInterval(tip, 5000); tip();
  window.LOAD = function (p, text) {
    var box = el('load'); if (!box) return; if (text && el('loadT').textContent !== text) el('loadT').textContent = text; if (p <= top) return; top = p;
    el('loadP').textContent = Math.round(p * 100) + '%'; el('loadB').style.transform = 'scaleX(' + p + ')'; el('loadF').style.transform = 'translateX(' + (p * 72).toFixed(1) + '%)';
    if (p >= 1) { box.classList.add('gone'); clearInterval(clock); setTimeout(function () { box.remove(); }, 800); }
  };
})();
</script>
<canvas id="view" tabindex="-1"></canvas>
<div id="flash" hidden></div>
<canvas id="ov" hidden></canvas>

<div id="dim" hidden></div>
<div id="lids" hidden></div>
<div id="hud" hidden>
  <div id="stats" hidden></div>
  <div id="goals" hidden></div>
  <div id="nav"><b id="hdg">000°</b><span id="target"></span></div>
  <div id="warn" hidden></div>
  <div id="note" role="status" hidden></div>
  <div id="mark" hidden></div>
  <div id="spd" class="read"><b>0</b><span>knots</span><i></i></div>
  <div id="gee"></div>
  <div id="side"><div id="ills" hidden></div><div id="tally"></div></div>
  <div id="arms" hidden></div>
  <div id="inv" hidden></div>
  <div id="heat" hidden><i></i>gun heat</div>
  <div id="eng">
    <div><div id="thr"><div></div><i id="thrGo" hidden></i></div><span id="thrN">throttle</span> <span id="thrT">0%</span></div>
    <div><b id="flap">0</b>flaps</div>
    <div><b id="trim">0</b>trim</div>
    <div id="gearBox" hidden><b id="gear">down</b>gear (G)</div>
    <div id="vt" hidden><b id="vtT">0%</b>hover</div>
    <div id="rev" hidden><b id="revT">0%</b>reverse</div>
    <div id="brk" hidden><b id="brkT">on</b>brakes</div>
  </div>
  <dl id="help" hidden></dl>
  <div id="alt" class="read"><b>0</b><span>metres</span><i></i></div>
</div>
<canvas id="mini" width="330" height="330" hidden></canvas>
<section id="again" aria-label="Start again" hidden><h2>Start again at</h2><div id="againL"></div></section>
<section id="atlas" aria-label="Map" hidden>
  <canvas id="atlasC"></canvas>
  <header><h2 id="atlasT">Map</h2><p id="atlasI"></p><p>Drag to move, wheel to zoom, click an airport to fly there.</p><p>Route: click anywhere to add a point, drag a point to move it, right click to delete it.</p><p>Marker: right click any other place. You see it from everywhere, through hills too. Right click it again to remove it.</p><p id="atlasR"></p></header>
  <footer><button id="atlasX">Back to the flight (M)</button><button id="atlasMe">Find my plane</button><button id="atlasP" aria-label="Zoom in">+</button><button id="atlasN" aria-label="Zoom out">&minus;</button><button id="atlasLo">Point lower</button><button id="atlasHi">Point higher</button><button id="atlasDel">Clear route</button><button id="atlasGo">Fly the route</button></footer>
</section>

<section class="shell" id="menu" aria-label="Main menu">
  <header class="bar"><div class="brand">Skybound</div><span id="where"></span><span id="state" class="push" role="status">Loading</span></header>
  <nav class="nav" aria-label="Menu">
    <button class="main" id="bGo" disabled>Loading</button>
    <button id="bAgain" hidden>Restart flight</button>
    <button data-page="home">Home</button>
    <button data-page="free">Free flight</button>
    <button data-page="quick">Quick start</button>
    <button data-page="missions">Missions</button>
    <button data-page="hangar">Hangar</button>
    <button data-page="build">Plane builder</button>
    <hr>
    <button data-page="log">Logbook</button>
    <button data-page="options">Options</button>
    <button data-page="keys">Controls</button>
    <button id="bQuit" hidden>Main menu</button>
  </nav>
  <div class="page" id="p-home"><p id="homeT">Your plane</p><h1 class="big" id="homeN"></h1><p id="homeP"></p><div class="row" id="homeB"></div></div>
  <div class="page" id="p-quick" hidden><h1>Quick start</h1><p>Pick one and you are flying a moment later.</p><div class="tiles" id="quick"></div></div>
  <div class="page" id="p-missions" hidden><h1>Missions</h1><div class="tabs" id="cats" role="tablist"></div><div class="split"><div class="list" id="mList"></div><div class="brief" id="mBrief"></div></div></div>
  <div class="page" id="p-free" hidden><h1>Free flight</h1><p id="freeP"></p>
    <div class="row">
      <label>Start <select id="from"><option value="runway">On the runway</option><option value="final">On approach</option><option value="air">In the air</option></select></label>
      <label>Region <select id="region"><option value="">Home, green land</option><option value="desert">Desert</option><option value="snow">Snow land</option><option value="ocean">Ocean and islands</option></select></label>
      <label>Airport <select id="port"></select></label>
      <label>Time of day <select id="hour"><option value="8.5">Morning</option><option value="12">Midday</option><option value="16.5">Afternoon</option><option value="18.2">Sunset</option><option value="22">Night</option></select></label><label class="check"><input type="checkbox" id="flow"> Time passes while you fly (an hour a minute; in missions four times slower)</label>
      <label>Flight model <select id="fmode"><option value="normal">Normal</option><option value="arcade">Arcade</option></select></label>
    </div>
    <div class="row"><label class="check"><input type="checkbox" id="roam"> Enemy fighters take off from their bases</label><label class="check"><input type="checkbox" id="aa"> Anti-air sites shoot at armed planes</label><label class="check"><input type="checkbox" id="ease"> Landing help: soft touch, flaps, speed and brakes by themselves, frames show the way</label><label class="check"><input type="checkbox" id="fight"> Fighting (also a key while you fly)</label></div>
    <div class="row"><button class="go" id="bFree" disabled>Fly</button></div>
    <h2>World</h2><p>Every seed is its own world, with its own airports and its own map.</p>
    <div class="row"><label>World seed <input type="text" id="seed" maxlength="40" autocomplete="off" spellcheck="false"></label><button class="alt" id="bSeed">Load this world</button><button class="alt" id="bRand">Random world</button><button class="alt" id="bWar">Rebuild all enemy bases</button></div>
  </div>
  <div class="page" id="p-hangar" hidden><h1>Hangar</h1><div class="tabs" id="hTabs" role="tablist"></div><div class="split"><div class="list" id="hList"></div><div class="brief" id="hSpec"></div></div></div>
  <div class="page" id="p-build" hidden></div>
  <div class="page" id="p-log" hidden><h1>Logbook</h1><div class="stats" id="logS"></div><div id="photos" hidden></div><h2>Medals</h2><div class="list" id="logM"></div><div class="row"><button class="alt" id="bClear">Clear the logbook</button></div></div>
  <div class="page" id="p-options" hidden><h1>Options</h1>
    <h2>Graphics</h2><div class="row">
      <label>Quality <select id="quality"><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option><option value="potato">Potato</option></select></label>
      <label class="check"><input type="checkbox" id="block"> Block mode: the whole world in simple blocks, much faster</label>
      <label>Render distance <input type="range" id="sight" min="0.5" max="4" step="0.1"> <span id="sightKm"></span></label>
      <label>Pixel mode <select id="pixel"><option value="0">Off</option><option value="2">2x</option><option value="3">3x</option><option value="4">4x</option><option value="5">5x</option><option value="6">6x</option><option value="8">8x</option></select></label>
      <label class="check"><input type="checkbox" id="miniOn"> Minimap</label>
      <label class="check"><input type="checkbox" id="fx"> Shaders</label>
      <label class="check"><input type="checkbox" id="mirror"> Reflections in water (High and Medium)</label>
      <label>Sun rays <select id="rays"><option value="2">Everywhere</option><option value="1">Less: only toward the sun</option><option value="0">Off</option></select></label></div>
    <p id="reloadNote" hidden>Quality, Render distance and Shaders reload the world and end this flight.</p>
    <h2>Steering</h2><div class="row">
      <label>Steer with <select id="control"><option value="mouse">Mouse: fly to the point</option><option value="stick">Mouse: control stick</option><option value="keys">Keyboard</option></select></label>
      <label>Mouse speed <input type="range" id="sens" min="0.3" max="3" step="0.1"></label>
      <label class="check"><input type="checkbox" id="invert"> Reverse up and down</label></div>
    <h2>Sound</h2><div class="row"><label>Effects <input type="range" id="vol" min="0" max="1" step="0.05"></label><label id="musicBox">Music <input type="range" id="music" min="0" max="1" step="0.05"></label>
      <label>Play <select id="songs"><option value="game">The game's songs</option><option value="mine">My playlist</option><option value="both">Both</option></select></label></div>
    <h2>My playlist</h2><p id="songNote" role="status">Add .mp3, .m4a or .mp4 files. They stay on this computer.</p>
    <div class="row"><button class="alt" id="songAdd">Add songs</button><label class="check"><input type="checkbox" id="songLoop"> Repeat song</label><input type="file" id="songFile" accept=".mp3,.m4a,.mp4" multiple hidden></div>
    <ol id="songList"></ol>
    <p id="credit" hidden></p>
  </div>
  <div class="page" id="p-keys" hidden><h1>Controls</h1><p>Click a key to change it, then press the new one or turn the mouse wheel. <button id="keysBack">Back to the standard keys</button></p>
    <label class="find">Search <input type="search" id="keyFind" placeholder="flaps, missile, G" autocomplete="off" spellcheck="false"></label><p id="keyNone" role="status" hidden>No control found.</p>
    <h2 id="kMouseH">Mouse</h2><dl class="keys" id="kMouse"><dt>Move</dt><dd id="kPitch">steer</dd><dt>Left click</dt><dd>fire the weapon you have chosen</dd><dt>Right click</dt><dd>look around (hold)</dd></dl>
    <div id="binds"></div>
    <h2 id="kPadH">Gamepad</h2><dl class="keys" id="kPad"><dt>Left stick</dt><dd>fly</dd><dt>Right stick</dt><dd>look around</dd><dt>RT / LT</dt><dd>throttle up / down</dd><dt>RB / LB</dt><dd>rudder, steer on the ground</dd><dt>A / B / X</dt><dd>gun / missile / flares</dd><dt>Y</dt><dd>change view</dd><dt>D-pad</dt><dd>up flaps, down brakes, left next airport, right gear</dd><dt>Left stick press</dt><dd>cobra</dd><dt>Start / Back</dt><dd>pause / map</dd></dl></div>
  <footer class="foot" id="foot"></footer>
</section>

<div id="fail" role="alert" hidden>Something broke. Copy this text to report it:<pre></pre></div>
<!--__SONGS__-->
<script>
// Runs before the game, so an error while it loads shows too.
addEventListener('error', function (e) {
  var f = document.getElementById('fail');
  if (!f.hidden) return;
  f.hidden = false; f.querySelector('pre').textContent = (e.error && e.error.stack) || e.message;
});
</script>
<!--AUDIO-->
<script>
/*__SCRIPT__*/
</script>
<!--SONGS-->
</body>
</html>
