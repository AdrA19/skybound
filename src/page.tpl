<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="version" content="__VERSION_AND_SIZE____">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Skybound</title>
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 64 64%22%3E%3Crect width=%2264%22 height=%2264%22 rx=%2214%22 fill=%22%2314343c%22/%3E%3Cpath d=%22M0 46Q32 34 64 46V50a14 14 0 0 1-14 14H14A14 14 0 0 1 0 50z%22 fill=%22%23e39a35%22/%3E%3Cg transform=%22translate(1.5 0) rotate(38 32 32) translate(32 29.5) scale(.92) translate(-32 -32)%22%3E%3Cpath d=%22M28 60h8l-1.2 7L32 74l-2.8-7z%22 fill=%22%23fff3cf%22 stroke=%22%23e5533d%22 stroke-width=%222%22 stroke-linejoin=%22round%22/%3E%3Cpath d=%22M32 2C33.8 5.5 35.2 11 35.6 17L36.6 23.5 40 28 58 43.5V48.5L41.5 46 41 49.5 49 55.5V59.5L38.5 57.8 37 60.5H27L25.5 57.8 15 59.5V55.5L23 49.5 22.5 46 6 48.5V43.5L24 28 27.4 23.5 28.4 17C28.8 11 30.2 5.5 32 2z%22 fill=%22%23f2efe6%22 stroke=%22%2314343c%22 stroke-width=%223%22 stroke-linejoin=%22round%22/%3E%3Cpath d=%22M32 2C33.8 5.5 35.2 11 35.6 17L36.6 23.5 40 28 58 43.5V48.5L41.5 46 41 49.5 49 55.5V59.5L38.5 57.8 37 60.5H27L25.5 57.8 15 59.5V55.5L23 49.5 22.5 46 6 48.5V43.5L24 28 27.4 23.5 28.4 17C28.8 11 30.2 5.5 32 2z%22 fill=%22%23f2efe6%22/%3E%3Cpath d=%22M32 2C33.8 5.5 35.2 11 35.6 17L36.6 23.5 40 28 58 43.5V48.5L41.5 46 41 49.5 49 55.5V59.5L38.5 57.8 37 60.5H32z%22 fill=%22%23c9d0ca%22/%3E%3Cpath d=%22M32 11.5c1.9 2.6 2.4 6.3 1.9 10.5h-3.8c-.5-4.2 0-7.9 1.9-10.5z%22 fill=%22%231f5560%22/%3E%3C/g%3E%3C/svg%3E">
<style>
/*__FONTS__*/
:root{--u:1;--ink:#14201f;--paper:#f2efe6;--teal:#1f5560;--amber:#e39a35;--red:#e5533d;--line:rgba(242,239,230,.22)}
*{box-sizing:border-box;margin:0}
html,body{height:100%;overflow:hidden;background:var(--ink);color:var(--paper);
 font:16px/1.4 "Source Serif 4",Georgia,serif;font-variant-numeric:tabular-nums lining-nums}
body.pixel,body.ascii{font-family:"JetBrains Mono",Consolas,monospace;font-size:15px}
body.ascii #hud{text-shadow:0 0 3px #000,0 0 6px #000,0 0 10px #000,0 0 14px #000}
body.pixel canvas#view,body.pixel #mini,body.pixel #atlas canvas{image-rendering:pixelated}
body.pixel h1{letter-spacing:-.05em}
/* ASCII mode: pictures become letters (ascii.js), frames dashes, bars rows of blocks, buttons [ words ] */
.asc{position:absolute;pointer-events:none;margin:0!important;border:0!important;max-width:none!important}
body.ascii .shell svg,body.ascii .shell img,body.ascii .shell canvas:not(.asc):not([data-asc]){opacity:0!important}
body.ascii .shell *{border-radius:0!important}
body.ascii .shell .card,body.ascii .shell .panel,body.ascii .shell .tile,body.ascii .shell .alt,body.ascii .shell .seg,body.ascii .shell .parts,body.ascii .shell select,body.ascii .shell input[type=text],body.ascii .shell textarea,body.ascii #note,body.ascii #inv div,body.ascii #atlas button{border:1px dashed #7d8583}
body.ascii #inv .sel{border-color:var(--amber)}
body.ascii .shell[data-mode=paused] #head{border:1px dashed #7d8583;border-bottom:0}body.ascii .shell[data-mode=paused] .panel{border-top:0}
body.ascii .shell h1:not(:empty)::before,body.ascii .shell h2:not(:empty)::before,body.ascii #atlas h2:not(:empty)::before{content:"# ";color:var(--amber)}
body.ascii .shell .go::before,body.ascii .shell .alt::before,body.ascii #atlas button::before{content:"[\00a0"}body.ascii .shell .go::after,body.ascii .shell .alt::after,body.ascii #atlas button::after{content:"\00a0]"}#applyGo{flex:none;white-space:nowrap}
body.ascii .shell h2{border-bottom-style:dashed}
body.ascii .tile{grid-template-columns:38px minmax(0,1fr)}body.ascii .tile svg{width:38px;height:38px}
body.ascii #land::after,body.ascii #thr::after,body.ascii .xp::after,body.ascii .bar2::after,body.ascii .spec div::after,body.ascii #heat::after,body.ascii .lockbar::after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 5px,#11181a 5px 7px)}body.ascii #land,body.ascii #thr{height:9px}body.ascii .xp,body.ascii .bar2,body.ascii .spec div,body.ascii .lockbar{position:relative}body.ascii .spec div{height:9px}#land u,#thrGo{z-index:1}
body.ascii .shell input[type=range]{appearance:none;-webkit-appearance:none;height:16px;background:repeating-linear-gradient(90deg,#8d9391 0 5px,transparent 5px 8px) center/100% 5px no-repeat}
body.ascii .shell input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:11px;height:18px;background:var(--amber);border:0}body.ascii .shell input[type=range]::-moz-range-thumb{width:11px;height:18px;background:var(--amber);border:0}
canvas#ov{position:fixed;inset:0;width:100%;height:100%;pointer-events:none}
canvas#view{position:fixed;inset:0;width:100%;height:100%;display:block;outline:0}
button,input,select{font:inherit;color:inherit}
:focus-visible{outline:2px solid var(--amber);outline-offset:2px}
[hidden]{display:none!important}

#hud{position:fixed;left:0;top:0;width:calc(100vw/var(--u));height:calc(100vh/var(--u));transform:scale(var(--u));transform-origin:0 0;pointer-events:none;text-shadow:0 1px 3px rgba(0,0,0,.75);user-select:none}
.read{position:absolute;bottom:28px}
.read b{display:block;font-size:46px;line-height:1;font-weight:600}
.read span{font-size:14px;opacity:.85}
.read i{display:block;font-style:normal;font-size:16px;margin-top:8px}
#spd{left:32px}#land{position:relative;width:120px;height:6px;background:rgba(0,0,0,.35);margin-top:9px}#land div{height:100%;width:100%;background:var(--paper);transform-origin:left;transform:scaleX(0)}#land u{position:absolute;left:41.7%;top:-4px;height:14px;width:3px;margin-left:-1px;background:#FF3B2F}#alt{right:32px;text-align:right}
#eng{position:absolute;left:50%;bottom:28px;transform:translateX(-50%);display:flex;gap:26px;align-items:flex-end;font-size:14px;text-align:center}
#eng b{display:block;font-size:20px;font-weight:600}
#thr.rev div{background:#F7C92B}#thrGo{position:absolute;top:-4px;height:14px;width:3px;margin-left:-3px;background:#FF3B2F}#thr{position:relative;width:120px;height:6px;background:rgba(0,0,0,.35);margin-bottom:8px}
#thr div{height:100%;width:100%;background:var(--paper);transform-origin:left;transform:scaleX(0)}
#view.film{filter:grayscale(1) contrast(1.25) brightness(1.05)}.shots{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px}.shots figure{margin:0;font-size:14px}.shots canvas{width:100%;border:1px solid var(--line)}
#inv{position:absolute;left:50%;bottom:106px;transform:translateX(-50%);display:flex;gap:6px}#inv div{position:relative;width:118px;padding:0 0 4px;border:1.5px solid rgba(242,239,230,.28);font-size:12px;line-height:1.25;text-align:center;white-space:nowrap}#inv i{display:block;width:100%;height:50px;margin:0 0 3px}#inv span{display:flex;align-items:center;justify-content:center;white-space:normal;min-height:2.5em;padding:0 4px;overflow-wrap:anywhere}#p-home{align-content:center}.big{font-size:clamp(38px,5vw,68px);line-height:1.05;margin:0 0 8px}#homeT{font-size:19px;color:var(--amber);font-weight:600;margin:0 0 6px}#homeP{max-width:52ch}#inv u{position:absolute;left:6px;top:3px;font-size:13px;text-decoration:none;opacity:.8}#inv .key{border:1px solid rgba(242,239,230,.7);padding:0 6px;opacity:1}#inv b{position:absolute;right:7px;top:3px;font-size:16px;font-weight:600}#inv .sel{border-color:var(--amber);color:var(--amber);box-shadow:0 0 0 1px var(--amber)}#inv .none{opacity:.5}
@media (max-width:900px){#inv div{width:80px}#inv i{height:36px}#inv span{font-size:11px}}
#side{position:absolute;left:32px;bottom:322px;display:grid;gap:6px}#tally{white-space:pre;font-size:15px;font-weight:600;line-height:1.5}#tally.leak{color:#FF9A85}
#arms{position:absolute;left:50%;bottom:204px;transform:translateX(-50%);white-space:pre;font-size:16px}
#gee{position:absolute;left:32px;bottom:164px;font-size:16px}
#hud.out>*:not(#note){visibility:hidden}#hud.aa>#nav,#hud.aa>#mark,#hud.aa>#spd,#hud.aa>#gee,#hud.aa>#side,#hud.aa>#eng,#hud.aa>#alt,#hud.aa>#goals,#hud.aa>#warn{display:none}#hud.aa>#note{top:176px}#hud.aa>#inv{bottom:28px}
#ills{font-size:15px;white-space:pre-line;color:var(--amber);font-weight:600}
#flash{position:fixed;inset:0;pointer-events:none;background:#fffdf4}
#lids{position:fixed;inset:0;pointer-events:none;background:#000}
#dim{position:fixed;inset:0;pointer-events:none;background:radial-gradient(ellipse at center,transparent var(--hole,60%),rgba(0,0,0,.99) calc(var(--hole,60%) + 28%))}
#nav{position:absolute;top:62px;left:50%;transform:translateX(-50%);text-align:center}
#nav b{display:none;font-size:30px;line-height:1.1;font-weight:600}
#nav span{font-size:16px}
#heat{position:absolute;left:50%;bottom:86px;transform:translateX(-50%);width:150px;height:6px;background:rgba(242,239,230,.2);font-size:0}#heat i{display:block;height:100%;background:rgba(242,239,230,.75)}#heat.warm i{background:var(--amber)}#heat.hot i{background:var(--red)}
#warn{position:absolute;top:32%;left:50%;transform:translateX(-50%);white-space:nowrap;font-size:min(26px,calc(2.1vw/var(--u)));font-weight:600;color:var(--red)}
#mark{position:absolute;left:0;top:0;font-size:14px;white-space:nowrap;padding-left:10px;border-left:2px solid var(--amber)}
#note{position:absolute;top:104px;left:50%;transform:translateX(-50%);text-align:center;font-size:18px;background:rgba(20,32,31,.78);padding:12px 20px;text-shadow:none}
#note b{display:block;font-size:26px;font-weight:600}
#stats{position:absolute;left:32px;top:22px;font-size:14px;white-space:pre}
#help{position:absolute;right:26px;top:24px;bottom:136px;margin:0;overflow:hidden;font-size:13px;line-height:1.45;display:grid;grid-template-columns:auto auto;gap:0 12px;align-content:start}
#help.low{top:254px}
@media (max-height:434px){#help.low{top:24px;right:264px}}
#help dt{font-weight:600}#help dd{margin:0;opacity:.9}
#mini{position:fixed;right:calc(24px*var(--u));top:calc(20px*var(--u));width:calc(220px*var(--u));height:calc(220px*var(--u));pointer-events:none}
#atlas.pick header p:not(.w),#atlas.pick footer button:not(.w):not(.z),#atlas:not(.pick) .w{display:none}
#atlas{position:fixed;inset:0;background:#131c1b;user-select:none}
#atlas canvas{position:absolute;inset:0;width:100%;height:100%;cursor:grab;touch-action:none}
#atlas canvas:active{cursor:grabbing}
#atlas header{position:absolute;left:0;top:0;transform:scale(var(--u));transform-origin:0 0;max-width:calc(100vw/var(--u));padding:22px 32px;pointer-events:none;text-shadow:0 1px 4px #131c1b,0 0 14px #131c1b}
#atlas h2{font-size:34px;line-height:1.1;font-weight:600}
#atlas footer{position:absolute;left:32px;bottom:26px;transform:scale(var(--u));transform-origin:0 100%;width:calc((100vw - 64px)/var(--u));display:flex;flex-wrap:wrap;gap:10px;align-items:center}
#atlas button{height:42px;padding:0 16px;background:rgba(19,28,27,.85);border:1px solid var(--line);cursor:pointer}
#atlas button:hover{background:#2a3836}

/* ---- menu: a bar on top, dark cards over the live scene, one accent colour ---- */
.shell,#atlas{font-family:"Source Serif 4",Georgia,serif;font-size:16px}
body.pixel .shell,body.pixel #atlas,body.ascii .shell,body.ascii #atlas{font-family:"JetBrains Mono",Consolas,monospace;font-size:15px}
.shell{--card:#171b1c;--tile:#222728;--edge:#343a3b;--dim:#a9aca6;position:fixed;left:0;top:0;width:calc(100vw/var(--u));height:calc(100vh/var(--u));transform:scale(var(--u));transform-origin:0 0;display:grid;grid-template:auto minmax(0,1fr) auto / minmax(0,1fr);color-scheme:dark;accent-color:var(--amber);transition:opacity .25s;background:linear-gradient(90deg,rgba(10,14,15,.72) 0,rgba(10,14,15,.3) 42%,rgba(10,14,15,0) 70%)}
.shell[data-page=home]:not([data-mode=paused]){background:linear-gradient(90deg,rgba(10,14,15,.82) 0,rgba(10,14,15,.35) 34%,rgba(10,14,15,0) 58%)}
.shell[data-mode=paused]{background:rgba(10,14,15,.45)}
.shell[data-page=hangar],.shell[data-page=hangar][data-mode=paused]{background:none}.shell[data-page=hangar] .main{cursor:grab;touch-action:none}.shell[data-page=hangar] .main:active{cursor:grabbing}.shell[data-page=hangar] .panel{cursor:auto}
.shell{user-select:none;-webkit-user-select:none}.shell input{user-select:text;-webkit-user-select:text}
.shell button,.shell select,.shell input{color:inherit}
.shell .bar{display:flex;align-items:stretch;gap:24px;padding:0 clamp(16px,calc(4vw/var(--u)),78px);background:var(--card);border-bottom:1px solid var(--edge)}
.brand{font-size:19px;font-weight:700;align-self:center}
.bar>span{font-size:13px;color:var(--dim);align-self:center}
.nav{display:flex;margin-left:auto;overflow-x:auto}
.nav button{all:unset;box-sizing:border-box;cursor:pointer;padding:14px 13px 12px;font-size:14px;font-weight:600;color:var(--dim);white-space:nowrap;border-bottom:3px solid transparent}
.nav button:hover{color:var(--paper)}
.nav button[aria-current=page]{color:var(--paper);border-color:var(--amber)}
.nav button:focus-visible{outline:2px solid var(--amber);outline-offset:-3px}
.main{overflow:auto;display:flex;flex-direction:column;padding:26px clamp(16px,4vw/var(--u),78px) 30px;position:relative}
/* the head: logo and the big button on the start page, the pause box over a flight */
#head{flex:none}
.logo{width:clamp(150px,27vh/var(--u),270px);display:block;margin-bottom:20px}
#homeN,#homeP{display:none}
#acts{display:flex;flex-wrap:wrap;gap:10px}
.shell .go,.shell .alt{min-height:46px;height:auto;padding:10px 22px;border-radius:7px;font-size:15px;font-weight:700;cursor:pointer}
.shell .go{background:var(--amber)!important;color:var(--ink)!important;border:1px solid transparent}
.shell .go:hover{background:#f0ad4e!important}.shell .go:disabled{opacity:.55;cursor:default}
.shell .alt{background:var(--tile);color:var(--paper);border:1px solid var(--edge)}
.shell .alt:hover{background:#2f3637}
.shell[data-mode=paused] #head{align-self:center;width:min(640px,100%);background:var(--card);border-radius:10px 10px 0 0;padding:28px 30px 4px}
.shell[data-mode=paused] .logo{display:none}
.shell[data-mode=paused] #homeN{display:block;font-size:27px;font-weight:700;line-height:1.2}
.shell[data-mode=paused] #homeP{display:block;color:var(--dim);margin:4px 0 18px;font-size:14px}
.shell[data-mode=paused] #acts{gap:8px}.shell[data-mode=paused] #acts .go{flex:1 0 100%}.shell[data-mode=paused] #acts .alt{flex:1 1 auto;padding:10px 9px;font-size:13.5px;white-space:nowrap}
.shell[data-mode=paused] #bGo{grid-column:1/-1}
.shell[data-mode=paused] .panel{border-radius:0 0 10px 10px}
.shell[data-mode=paused] .panel>h1{display:none}
.shell[data-mode=paused] #p-missions,.shell[data-mode=paused] #p-hangar,.shell[data-mode=paused] #p-build,.shell[data-mode=paused] #p-log,.shell[data-mode=paused] #p-free{border-radius:10px}
.shell[data-mode=paused] .page>h1{display:block}.shell[data-mode=paused] #p-options>h1,.shell[data-mode=paused] #p-keys>h1{display:none}
.page{min-width:0}
.page[hidden]{display:none}
.panel{align-self:center;width:min(640px,100%);background:var(--card);border-radius:10px;padding:28px 30px 30px}
.panel.wide{width:min(980px,100%)}
#p-hangar{align-self:flex-start;width:min(760px,100%)}
#p-build{align-self:flex-start;width:min(720px,100%)}
.page h1{font-size:30px;line-height:1.15;font-weight:700;margin-bottom:14px;text-wrap:balance}
.panel>p{max-width:62ch;color:var(--dim);font-size:14px;margin-bottom:14px}
.page h2{font-size:17px;font-weight:700;margin:24px 0 8px;padding-bottom:6px;border-bottom:1px solid var(--edge)}
.page h3{font-size:15px;margin:16px 0 8px}
/* start page */
#p-home{flex:1;display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:16px;align-content:end;align-items:stretch;padding-top:34px}
#p-home[hidden]{display:none}
.card{background:var(--card);border-radius:10px;padding:18px}
.card h2{margin:0;padding:0;border:0;font-size:20px}
.card .sub{color:var(--dim);font-size:13px;margin-top:2px}
.card .top{display:flex;justify-content:space-between;gap:16px}.card .top>div:last-child{text-align:right;flex:none}.card .top b{font-size:20px}
.facts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-top:14px}
.facts span{display:block;font-size:12px;color:var(--dim)}.facts b{font-size:16px}
#homePlane{display:flex;flex-direction:column}#homePlane .spec{margin:14px 0 0;max-width:none;font-size:13.5px;gap:5px 14px}#homePlane .row{margin:auto 0 0;padding-top:16px}
#homeNext{position:absolute;right:clamp(16px,4vw/var(--u),78px);top:30px;width:330px}
#homeNext .list{margin:12px 0 14px}
#homeNext .go{width:100%;margin-top:16px}#homeNext .facts{grid-template-columns:repeat(2,minmax(0,1fr))}#homeNext p:not(.sub){margin-top:12px;font-size:13.5px}
.tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:14px}
.tile{all:unset;box-sizing:border-box;cursor:pointer;padding:14px;min-height:88px;display:grid;grid-template-columns:22px minmax(0,1fr);align-content:center;gap:3px 11px;background:var(--tile);border:1px solid var(--edge);border-radius:7px}
.tile svg{width:22px;height:22px;fill:none;stroke:var(--amber);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.tile:hover{background:#2f3637;border-color:var(--amber)}
.tile:focus-visible{outline:2px solid var(--amber);outline-offset:2px}
.tile:disabled{opacity:.55;cursor:default}
.tile b{font-size:15px;font-weight:700}
.tile span{grid-column:1/-1;font-size:12.5px;line-height:1.35;color:var(--dim)}
/* joined buttons: tabs, choices, switches */
.tabs{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:16px}
.tabs button{all:unset;cursor:pointer;padding:8px 13px;font-size:13.5px;font-weight:600;background:var(--tile);border:1px solid var(--edge);border-radius:7px}
.tabs button:hover{background:#2f3637}
.tabs button[aria-selected=true]{background:var(--amber);color:var(--ink);border-color:transparent}
.tabs button:focus-visible{outline:2px solid var(--amber);outline-offset:2px}
.tabs.join{gap:0;flex-wrap:nowrap;border:1px solid var(--edge);border-radius:7px;overflow:hidden}
.tabs.join button{flex:1;text-align:center;border:0;border-radius:0;padding:11px 4px;font-size:14.5px}.tabs.join button+button{border-left:1px solid var(--edge)}
.tabs.join button:focus-visible,.seg button:focus-visible{outline-offset:-3px;outline-color:var(--paper)}
.seg{display:inline-flex;flex:none;border:1px solid var(--edge);border-radius:7px;overflow:hidden;background:var(--tile)}
.seg button{all:unset;cursor:pointer;padding:7px 11px;font-size:13px;font-weight:600}
.seg button+button{border-left:1px solid var(--edge)}
.seg button:hover{background:#2f3637}
.seg button[aria-pressed=true]{background:var(--amber);color:var(--ink)}
.split{display:grid;grid-template-columns:minmax(200px,280px) minmax(0,1fr);gap:26px;align-items:start}
.list{display:grid;border-top:1px solid var(--edge)}
.list button{all:unset;box-sizing:border-box;cursor:pointer;display:flex;justify-content:space-between;gap:12px;padding:9px 11px;font-size:14px;border-bottom:1px solid var(--edge)}
.list button:hover{background:var(--tile)}
.list button[aria-current=true]{background:rgba(227,154,53,.2);font-weight:700}
.list button:focus-visible{outline:2px solid var(--amber);outline-offset:-2px}
.list i{font-style:normal;font-size:12.5px;color:var(--dim)}
#war canvas:not(.flag){display:block;width:100%;height:auto;border-radius:8px;margin:14px 0 18px;cursor:grab;touch-action:none}#war .facts{grid-template-columns:repeat(4,minmax(0,1fr));margin:0 0 6px}#war .flag{width:36px;height:24px;vertical-align:middle;margin-right:10px;border-radius:2px;cursor:default;display:inline-block}#war .versus{display:flex;align-items:center;gap:10px;margin:0 0 14px;font-size:16px;color:var(--dim)}#war .versus b{color:var(--paper)}#war .versus .flag{margin:0}#war .note{background:var(--tile);border-left:3px solid var(--amber);border-radius:6px;padding:12px 16px;margin-bottom:16px;font-size:14px}#war .note b{display:block;font-size:16px;margin-bottom:4px}#war .shop{grid-template-columns:repeat(auto-fill,minmax(270px,1fr));column-gap:16px}#war .shop button:disabled{opacity:.5;cursor:default;background:none}#war .news{font-size:13.5px;color:var(--dim);display:grid;gap:4px;padding:0;list-style:none}#war .news b{color:var(--paper);margin-right:8px}
.brief h2{margin-top:0;font-size:22px;border:0;padding:0}
.brief p{margin:8px 0 14px;max-width:52ch;font-size:14px;line-height:1.5}
.brief ol{padding-left:20px;margin-bottom:16px;display:grid;gap:3px}
.row{display:flex;flex-wrap:wrap;gap:10px;margin:14px 0;align-items:center}
/* one setting: name on the left, choice on the right, a line of explanation below */
.set{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:42px;font-size:14.5px;font-weight:600}
.set+p,.set+.note{font-size:13px;color:var(--dim);margin:-2px 0 8px;max-width:60ch}
.set input[type=range]{width:min(250px,45%)}.set input[type=range]+span{display:none}#pixelRow,#asciiRow{padding-left:18px}#pixelN,#asciiN{margin-left:auto;margin-right:12px;color:var(--dim)}
#sightKm,#uiPc{font-size:13px;color:var(--dim);font-weight:400;margin-left:auto}
.shell input[type=text],.shell input[type=search],.shell select{height:36px;padding:0 10px;background:var(--tile);border:1px solid var(--edge);border-radius:7px;min-width:140px;max-width:100%;font:inherit;font-size:13.5px}
.page option,.page optgroup{background:#171b1c}
.shell input[type=checkbox]{appearance:none;flex:none;margin:0;width:88px;height:32px;display:grid;grid-template-columns:1fr 1fr;border:1px solid var(--edge);border-radius:7px;overflow:hidden;background:var(--tile);cursor:pointer;font-size:13px;font-weight:600;text-align:center;line-height:30px}
.shell input[type=checkbox]::before{content:"On"}.shell input[type=checkbox]::after{content:"Off";background:var(--amber);color:var(--ink)}
.shell input[type=checkbox]:checked::before{background:var(--amber);color:var(--ink)}.shell input[type=checkbox]:checked::after{background:none;color:inherit}
.check{display:flex;align-items:center;gap:12px;font-size:14.5px}
#p-build .stats{grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px 16px;margin:6px 0 12px}#p-build .stats b{font-size:21px}#p-build label{display:grid;gap:4px;font-size:14px}
@media (min-width:471px) and (min-height:385px){.sum{position:sticky;top:-26px;z-index:1;background:var(--card);padding:8px 0;border-bottom:1px solid var(--edge)}}
.tell p{font-size:15px;margin:3px 0;max-width:62ch}.tell .bad{color:var(--amber);font-weight:600}
.build{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,230px),1fr));gap:12px 24px;align-items:end}.build .top{display:flex;justify-content:space-between;gap:10px}.build b{font-weight:600}
.build select{width:100%}.build input[type=range]{width:100%;min-width:0}.build input[type=color]{width:100%;height:42px;padding:4px;background:var(--tile);border:1px solid var(--edge);cursor:pointer}
.foot{display:none;flex-wrap:wrap;gap:6px 30px;padding:11px clamp(16px,4vw/var(--u),78px);background:var(--card);border-top:1px solid var(--edge);font-size:13px}
.shell[data-page=build] .foot{display:flex}
.foot b{font-size:15px;font-weight:700}
.go{height:46px;padding:0 24px;background:var(--amber)!important;border:0;color:var(--ink)!important;font-weight:600;cursor:pointer}
.alt{height:42px;padding:0 16px;background:transparent;border:1px solid var(--line);cursor:pointer}
.spec{display:grid;grid-template-columns:auto 1fr auto;gap:7px 14px;align-items:center;margin:16px 0;max-width:560px;font-size:15px}
.spec div{height:6px;background:rgba(242,239,230,.14)}.spec div i{display:block;height:100%;background:var(--amber)}
.stats{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:18px;margin-bottom:8px}
.stats b{display:block;font-size:30px;font-weight:600;line-height:1.1}
.stats span{font-size:14px;opacity:.8}
.find{display:block;max-width:420px;margin:0 0 6px}.find input{width:100%}.keys [hidden]{display:none}
#songList{list-style:none;margin:0 0 12px;padding:0;max-height:264px;overflow-y:auto;border:1px solid var(--edge);border-radius:8px;scrollbar-color:#8d9391 var(--tile)}#songList:empty{display:none}#songList li{display:flex;align-items:center;height:44px;border-bottom:1px solid var(--edge);background:var(--card)}#songList li:last-child{border-bottom:0}#songList li.held{background:#2f3637;position:relative;z-index:1}#songList button{all:unset;cursor:pointer}#songList button:focus-visible{outline:2px solid var(--amber);outline-offset:-2px}#songList .grip{flex:none;width:36px;height:100%;cursor:grab;touch-action:none;background:radial-gradient(circle,#8d9391 1.3px,transparent 1.7px) center/5px 5px no-repeat;background-repeat:repeat;background-size:5px 5px;background-clip:content-box;box-sizing:border-box;padding:14.5px 11px 14.5px 10px}#songList .grip:active{cursor:grabbing}#songList .name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:43px;font-size:15px;font-weight:600}#songList .name:hover{color:var(--amber)}#songList .now .name{color:var(--amber)}#songList .bad .name{opacity:.55;cursor:default}#songList .drop{flex:none;padding:0 14px;line-height:43px;font-size:13px;color:var(--dim)}#songList .drop:hover{color:var(--paper)}#songActs{margin:0 0 10px}#songActs [aria-pressed=true]{background:var(--amber);color:var(--ink);border-color:transparent}
.keys{display:grid;grid-template-columns:auto 1fr auto 1fr;gap:6px 18px;max-width:680px}
.keys dt{font-weight:600}#binds .keys{grid-template-columns:auto 1fr}.keys dt .way{margin-left:6px;opacity:.65;font-size:12px}.keys dt .way.on{opacity:1;background:var(--amber);color:var(--ink)}.keys dt button,#keysBack{background:rgba(242,239,230,.1);color:var(--paper);border:1px solid rgba(242,239,230,.45);cursor:pointer;border-radius:6px;padding:4px 10px}.keys dt button:hover,#keysBack:hover{background:rgba(227,154,53,.22);border-color:var(--amber)}.keys dt button{min-width:92px;text-align:center}.keys dt button.ask{color:var(--amber);border-color:var(--amber)}.keys{align-items:center}.keys dd{margin:0;opacity:.88}
#credit{font-size:13px;opacity:.75;margin-top:18px}
#goals{position:absolute;left:32px;top:22px;font-size:16px;display:grid;gap:3px;max-width:340px}
#goals b{font-size:18px;font-weight:600}
#goals .done{opacity:.6;text-decoration:line-through}#goals .later{opacity:.6}#goals .now{color:var(--amber)}
#stats{top:auto!important;right:auto!important;left:220px!important;bottom:30px;font-size:13px}
@media (min-width:651px){.shell[data-page=home]:not([data-mode=paused]) #head{min-height:346px}}
#p-home>.card:last-child{display:flex;flex-direction:column}#quick{flex:1;grid-auto-rows:minmax(0,1fr)}
@media (max-width:650px){#homeNext{display:none}.tiles{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:470px){.shell .bar{flex-wrap:wrap;gap:0 18px;padding:8px 12px 0}.nav{margin:0;width:100%}.main{padding:16px 12px}#p-home,.split{grid-template-columns:minmax(0,1fr)}.panel,.shell[data-mode=paused] #head{padding-left:18px;padding-right:18px}.set{flex-wrap:wrap;padding:6px 0}.facts{grid-template-columns:repeat(2,minmax(0,1fr))}.keys{grid-template-columns:auto 1fr}.read b{font-size:32px}#eng{gap:14px}}
#inv em{display:block;font-style:normal;font-size:11px;opacity:.8}#inv em.best{color:var(--amber);opacity:1;font-weight:600}.swap{position:sticky;top:0;z-index:2;background:#3b2c10;border-left:4px solid var(--amber);padding:10px 14px;margin:0 0 14px}.keys .moved{border-color:var(--amber);color:var(--amber)}
#load{position:fixed;inset:0;z-index:50;overflow:hidden;background:linear-gradient(180deg,#0d1c26 0,#1d4652 38%,#5d8580 58%,#e0a765 74%,#f0c78c 79%);transition:opacity .7s;color:var(--paper)}
body.pixel #load,body.pixel #load *{font-family:"JetBrains Mono",Consolas,monospace!important}
#load.gone{opacity:0;pointer-events:none}
#load .sun{position:absolute;left:68%;top:66%;width:15vmin;height:15vmin;border-radius:50%;background:#ffe6b8;box-shadow:0 0 9vmin 5vmin rgba(255,214,150,.5)}
#load .cl{position:absolute;height:3.2vmin;border-radius:9vmin;background:rgba(255,238,214,.28);animation:drift 38s linear infinite}
#load .land{position:absolute;left:0;bottom:0;width:100%;height:36%}
#load .fly{position:absolute;left:0;top:39%;width:100%;transition:transform .9s cubic-bezier(.3,.7,.3,1)}
.parts{flex:none;align-self:center;display:flex;max-width:100%;overflow-x:auto;scrollbar-width:none;margin:-8px 0 16px;background:var(--tile);border:1px solid var(--edge);border-radius:7px;box-shadow:0 6px 20px rgba(0,0,0,.25)}.parts[hidden]{display:none}.shell[data-page=hangar] .parts,.shell[data-page=build] .parts{align-self:flex-start}.bar>span.idle{visibility:hidden}
.parts button{all:unset;box-sizing:border-box;flex:none;cursor:pointer;min-height:40px;padding:0 18px;display:flex;align-items:center;font-size:13.5px;font-weight:600}.parts button+button{border-left:1px solid var(--edge)}.parts button:hover{background:#2f3637}.parts button[aria-current=page],.parts button[aria-selected=true]{background:var(--amber);color:var(--ink)}.parts button:focus-visible{outline:2px solid var(--paper);outline-offset:-3px}
#hTabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:1px;background:var(--edge);border:1px solid var(--edge);border-radius:7px;overflow:hidden}#hTabs button{box-sizing:border-box;border:0;border-radius:0;padding:11px 4px;text-align:center;font-size:13px;white-space:nowrap}#hTabs button:focus-visible{outline-offset:-3px;outline-color:var(--paper)}
#hList{align-content:start;max-height:max(300px,calc(100vh/var(--u) - 340px));overflow-y:auto;scrollbar-width:thin;scrollbar-color:#8d9391 transparent}#hList h3{position:sticky;top:0;margin:0;padding:10px 11px 6px;background:var(--card);color:var(--dim);font-size:12.5px;font-weight:600}
@media (min-width:651px){.shell[data-page=hangar] .main{overflow:hidden;padding-bottom:20px}#p-hangar:not([hidden]){display:flex;flex-direction:column;flex:0 1 auto;min-height:0;box-sizing:border-box;padding:20px 26px 22px}#p-hangar>*{flex:none}#p-hangar>h1{margin-bottom:2px}#p-hangar>p{margin-bottom:10px}#p-hangar>.tabs{margin-bottom:12px}#hTabs button{padding:8px 4px}#p-hangar .split{flex:0 1 auto;min-height:0;grid-template-rows:minmax(0,1fr);align-items:stretch}#hList,#hSpec{align-self:stretch}#hSpec{padding-right:10px}#hSpec p{margin:6px 0}#hSpec h3{margin:8px 0 6px}#hSpec .spec{margin:10px 0;gap:4px 14px}#hSpec .tabs{margin-bottom:12px}#hSpec .tabs button{padding:6px 11px;font-size:13px}#hList,#hSpec{min-height:0;max-height:none;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#8d9391 transparent}#hList button{padding:7px 11px;font-size:13.5px}#hSpec>.go{position:sticky;bottom:0;box-shadow:0 0 0 8px var(--card)}}
@media (max-width:650px){#hTabs{grid-template-columns:repeat(2,minmax(0,1fr))}#hList{max-height:260px}}
#repN{position:fixed;left:50%;bottom:6vh;transform:translateX(-50%);padding:10px 20px;background:rgba(14,22,23,.8);color:#F2EFE6;font-weight:600;z-index:6}#repN[hidden]{display:none}#pops{position:absolute;left:50%;top:57%;transform:translateX(-50%);display:grid;gap:4px;justify-items:center;pointer-events:none}#pops div{text-shadow:0 1px 4px rgba(0,0,0,.85),0 0 2px rgba(0,0,0,.8);font-size:17px;font-weight:600;white-space:nowrap;animation:pop 2.6s ease-out forwards}#pops b{color:var(--amber);font-size:21px}@keyframes pop{0%{opacity:0;transform:translateY(10px) scale(.9)}8%{opacity:1;transform:none}75%{opacity:1}100%{opacity:0;transform:translateY(-22px)}}
#hud.aa>#radio{display:none}#radio{position:absolute;left:32px;bottom:410px;width:350px;font-size:14px;line-height:1.4}#radioL p{margin:0 0 4px;padding:5px 10px;background:rgba(20,32,31,.72);border-left:3px solid #7CC4F2;transition:opacity 1.2s}#radioL p.me{border-color:var(--amber)}#radioL p.foe{border-color:#FF5A3C;background:rgba(74,20,14,.8)}#radioL p.foe b{color:#FF8A73}#radioL p.old{opacity:0}#radio:has(#radioF:not([hidden])) #radioL p.old{opacity:.7}
#radioF{background:rgba(20,32,31,.92);padding:10px;pointer-events:auto}#radioF p{margin:0 0 6px;opacity:.85}#radioT{width:100%;box-sizing:border-box;padding:8px 10px;font:inherit;color:var(--paper);background:#0f1716;border:1px solid #56625f}#radioQ{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px}#radioQ button{font:inherit;font-size:13px;padding:4px 8px;color:var(--paper);background:#26302f;border:1px solid #3d4846;cursor:pointer}#radioN{padding:7px 10px;background:rgba(20,32,31,.92);border-left:3px solid #A8261C;font-size:16px;font-weight:600}#radioN[hidden]{display:none}#radioN::before{content:'';display:inline-block;width:9px;height:9px;margin-right:9px;border-radius:50%;background:#FF5A3C;animation:pulse 1s infinite alternate}@keyframes pulse{to{opacity:.25}}
.locked{opacity:.6}.lockbar{height:6px;background:#2c3634;margin:8px 0 14px}.lockbar i{display:block;height:100%;background:var(--amber)}
#netB textarea{display:block;width:100%;box-sizing:border-box;margin:8px 0;padding:10px;font:12px/1.4 "JetBrains Mono",Consolas,monospace;color:var(--paper);background:#0f1716;border:1px solid #56625f;resize:vertical;word-break:break-all}#netB button{margin:4px 8px 8px 0}#netB h2{margin-top:20px}#netName{font:inherit;padding:8px 10px;color:var(--paper);background:#0f1716;border:1px solid #56625f;width:200px}
#atlasBack{display:none}#atlas.first #atlasBack{display:inline-block}
#apply{position:sticky;top:0;z-index:3;display:flex;align-items:center;justify-content:space-between;gap:14px;padding:10px 14px;margin:0 0 14px;background:#3b2c10;border-left:4px solid var(--amber)}#apply[hidden]{display:none}
#me{display:grid;gap:16px}#me .top{display:flex;align-items:center;gap:18px;flex-wrap:wrap}#me .badge{width:84px;height:84px;flex:none;display:grid;place-items:center;background:var(--amber);color:#17201f;font-size:42px;font-weight:700;border-radius:10px}#me .who b{display:block;font-size:30px;line-height:1.1}#me .who span{opacity:.85}
.xp{height:14px;background:#2c3634;border-radius:7px;overflow:hidden}.xp i{display:block;height:100%;background:var(--amber)}.xpl{display:flex;justify-content:space-between;gap:12px;font-size:13px;margin:6px 0 14px;opacity:.85}
#me .calls{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:6px}#me .calls button{margin:0;padding:8px 4px;text-align:center}#me .calls button[aria-pressed=true]{background:var(--amber);color:#17201f}
#me .medals{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}#me .medals div{display:grid;justify-items:center;text-align:center;gap:3px;padding:10px 6px;background:rgba(255,255,255,.04);border-radius:8px}#me .medals canvas{width:54px;height:72px}#me .medals .no{opacity:.35}#me .medals span{font-size:13px;opacity:.8}
.shell .page .set+p{margin-top:9px!important;margin-bottom:18px!important}#binds>.swap{margin:22px 0 24px!important;line-height:1.55}#p-keys dl.keys{margin-bottom:22px}#p-keys h2,#p-keys h3{margin-top:28px}#radioAll p{margin:0 0 9px;line-height:1.5}
#load .fire{transform-box:fill-box;transform-origin:100% 50%;animation:fire .16s ease-in-out infinite alternate}@keyframes fire{to{transform:scale(1.16,.9)}}#load .fly svg{display:block;width:32vmin;margin-left:4%;animation:bob 4.5s ease-in-out infinite;overflow:visible}
#load .say{position:absolute;left:7%;right:7%;bottom:7%}
#load h1,#load .sub,#load .say{text-shadow:0 1px 10px rgba(8,16,20,.55),0 0 2px rgba(8,16,20,.5)}#load h1{position:absolute;left:7%;top:9%;font-size:clamp(46px,9vw,118px);line-height:1;font-weight:600;letter-spacing:-.02em}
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
@media (max-width:420px){#help{display:none}.keys{grid-template-columns:auto 1fr}.read b{font-size:32px}#eng{gap:14px}}
</style>
</head>
<body>
<script>/* pixel and ASCII mode: mono font before the first word is drawn */try{var o=JSON.parse(localStorage.getItem('flight-sim')||'{}');if(+o.pixel>0||+o.ascii>0)document.body.classList.add('pixel')}catch(e){}</script>
<div id="load" role="status" aria-label="Loading">
  <div class="sun"></div>
  <div class="cl" style="top:24%;width:34vmin;animation-duration:52s;animation-delay:-12s"></div><div class="cl" style="top:33%;width:52vmin;animation-delay:-27s"></div><div class="cl" style="top:51%;width:44vmin;animation-duration:29s;animation-delay:-6s"></div><div class="cl" style="top:46%;width:22vmin;animation-duration:33s;animation-delay:-21s"></div>
  <svg class="land" viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true"><path fill="#6f8478" d="M0 78 70 44 130 70 210 20 290 72 350 50 430 84 520 34 600 76 690 48 770 82 860 40 940 74 1000 52V200H0Z"/><path fill="#33565a" d="M0 112Q120 70 240 104T480 98T720 106T1000 88V200H0Z"/><path fill="#14282c" d="M0 142Q180 108 380 138T760 132T1000 126V200H0Z"/></svg>
  <h1>Skybound</h1><p class="sub">Every flight, a new world</p>
  <div class="fly" id="loadF"><svg viewBox="0 0 200 70" aria-hidden="true"><path fill="rgba(255,255,255,.26)" d="M-95 41 14 38.4 14 44.4Z"/><path class="fire" fill="#e8792c" d="M19 35.6Q4 34.6 -13 41 4 47 19 45.6Z"/><path class="fire" fill="#ffc65a" d="M19 37.2Q8 37 -3 41 8 44.8 19 44.2Z"/><path class="fire" fill="#fff3cf" d="M19 38.8Q12 39 5 41 12 42.8 19 42.8Z"/><path fill="#7e8b8b" d="M40 41 8 36.6 3 38 19 43.6 44 44.4Z"/><path fill="#3a4347" d="M17 34.6 28 33 28 48 17 46.4Z"/><path fill="#566166" d="M21 34 24 33.6 24 47.4 21 47Z"/><path fill="#d6dbd3" d="M29 33 21 4.5Q21 3 23 3L38.5 3 66 29.5Z"/><path fill="#b7c0bb" d="M29 33 21 4.5Q21 3 23 3L27.5 3 37 32.4Z"/><path fill="#e39a35" d="M21 4.5Q21 3 23 3L38.5 3 46 10.2 22.7 10.6Z"/><path fill="#c67f24" d="M21 4.5Q21 3 23 3L27.5 3 29.8 10.5 22.7 10.6Z"/><path fill="#eef0e9" d="M27 33Q62 28.6 94 28.4L150 31.2Q180 33.4 199 39.4 178 43.2 152 44.6L112 46 27 48Z"/><path fill="#c3cbc7" d="M27 41.4 152 40.6Q180 40.4 199 39.4 178 43.2 152 44.6L112 46 27 48Z"/><path fill="#ffffff" d="M60 30.2Q80 28.5 96 28.6L146 31.4 146 32.4 96 30 60 31.4Z"/><path fill="#4d5a5e" d="M181 35.3Q191 37 199 39.4 191 41.2 181 42.6 179 39 181 35.3Z"/><path fill="#aab4b1" d="M80 45.6 126 43.6 131 53.2 106 54.4Q90 53 80 47.6Z"/><path fill="#8b9795" d="M84 49.4 129.4 49.6 131 53.2 106 54.4Q94 53.6 84 49.4Z"/><path fill="#1b2427" d="M124.6 43.7 134.5 44 131 53.2 128.4 53.2Z"/><path fill="#e39a35" d="M44 36.6 150 35.4 150 37 44 38.4Z"/><path fill="#24505f" d="M102 29.2Q117 20.4 132 20.8 150 22 163 32.6Z"/><path fill="#2f6b7c" d="M107 28.4Q119 21.6 131 21.8 126 24.6 124 29.2L107 29Z"/><path fill="#a9d6de" d="M112 26.4Q121 21.8 131 22 122 23.4 115 26.8Z"/><path fill="#e8e4d8" d="M128.4 25.2Q130.8 23.2 133.2 25 134.2 27.4 133.4 30.4L128 30.2Q127.2 27 128.4 25.2Z"/><path fill="#c9552e" d="M128.2 26.6 133.9 26.8 133.9 27.9 128 27.7Z"/><path fill="#dfe3dc" d="M141.4 22.2 143.6 22.8 149.4 32 146.8 31.8Z"/><path fill="#5d6a6c" d="M58 42.4 40 55.6 58 57.6 122 43.4Z"/><path fill="#97a3a1" d="M58 42.4 40 55.6 46 56.2 74 42.6Z"/><path fill="#dbe1dc" d="M122 43.4 58 57.6 40 55.6 40.6 55 58 56.2 116 43.2Z"/><path fill="#f4f3ec" d="M34 55.4 76 55.4 83 57 76 58.6 34 58.6Z"/><path fill="#e39a35" d="M64 55.4 68 55.4 68 58.6 64 58.6Z"/><path fill="#4d5a5e" d="M34 55.4 41 55.4 37 51.6 33 51.6ZM34 58.6 41 58.6 37 62.4 33 62.4Z"/><path fill="rgba(30,50,56,.28)" d="M70 31 70.8 31 70.8 45 70 45ZM100 30 100.8 30 100.8 44 100 44ZM162 33.4 162.7 33.4 162.7 43.4 162 43.4ZM46 32.4 46.8 32.4 46.8 46.6 46 46.6Z"/><path fill="#1f5560" d="M87 32.6A3.4 3.4 0 1 1 86.99 32.6Z"/><path fill="#f2efe6" d="M87 34.2A1.8 1.8 0 1 1 86.99 34.2Z"/></svg></div>
  <div class="say"><div class="row2"><span id="loadT">Loading</span><span id="loadP">0%</span></div><div class="bar2"><i id="loadB"></i></div><p class="tip" id="loadH"></p></div>
</div>
<script>
// Loading screen. LOAD(share 0..1, what happens now) never goes back; at 1 it fades away
(function () {
  var el = function (i) { return document.getElementById(i); }, top = 0, tips = ['Fire a missile without a lock and you steer it yourself, with the mouse or {KeyW} {KeyA} {KeyS} {KeyD}.', 'Press {BracketLeft} to jump between all your missiles and bombs in the air.', '{Boom} blows up the missile you are watching.', 'Set a route on the map and the autopilot flies it.', 'Drop a nuclear bomb from above 3,000 metres, then turn away at once.', 'Hold the right mouse button to look all the way round.', 'Every fighter jet can fly the cobra: hold {KeyU}.', 'Flares only help while a missile is still on its way.', 'You can build your own plane in the menu.'], n = Math.floor(Math.random() * tips.length);
  var own = {}, big = 0, abc = 0, hourNow = 16.5, hour0 = 16.5; try { var o = JSON.parse(localStorage.getItem('flight-sim') || '{}'); own = o.binds || {}; if (isFinite(o.hour)) hour0 = +o.hour; abc = o.ascii >= 6 && o.ascii <= 28 ? +o.ascii : 0; big = abc ? 2 : o.pixel >= 2 && o.pixel <= 8 ? +o.pixel : 0; } catch (e) { /* no storage */ }
  // Pixel mode: the same picture painted small and enlarged without smoothing. u = one big pixel in page pixels, as large as in the game but at least 3
  // Colours of the sky by the hour: five from the top down to the horizon, the disc, its glow, how high it stands (% from the top), three rows of hills
  var DAYS = [[0, '#050a12', '#0a1524', '#122338', '#1d3247', '#27405a', '#e8eef5', '#5d7899', 20, '#22343d', '#162730', '#0a1419'], [4.6, '#050a12', '#0a1524', '#152840', '#2a3d55', '#3d5068', '#e8eef5', '#5d7899', 40, '#22343d', '#162730', '#0a1419'], [5.8, '#0d1c2e', '#2a3d58', '#6b5a70', '#c98468', '#f0b080', '#ffd9a8', '#ff9d5c', 72, '#4a5660', '#2a3d45', '#121e23'],
    [7, '#2d5475', '#6a97ae', '#b7c9c4', '#f0cf9c', '#f7dfb5', '#fff0c8', '#ffd896', 58, '#7d9488', '#45686a', '#1d3538'], [9.5, '#3376ad', '#64a2cd', '#9fcbe0', '#cfe5ec', '#e6f0ee', '#fffbe6', '#fff3c4', 30, '#7fa08c', '#4b7a62', '#1f3a2f'], [13, '#2f70aa', '#5c9dcb', '#98c7de', '#cbe3eb', '#e2eeec', '#fffbe6', '#fff3c4', 13, '#7fa08c', '#4b7a62', '#1f3a2f'],
    [16, '#3a78a8', '#76a9c6', '#b4cfd1', '#ecdcb2', '#f3e2b8', '#fff2cc', '#ffe3a4', 42, '#87a084', '#4e755f', '#213a32'], [18.2, '#0d1c26', '#1d4652', '#5d8580', '#e0a765', '#f0c78c', '#ffe6b8', '#ffd696', 66, '#6f8478', '#33565a', '#14282c'], [19.6, '#0b1420', '#1c2c44', '#4a4a66', '#a8616a', '#d98a68', '#ffc08a', '#ff8a5c', 77, '#46525e', '#26363f', '#0f1a20'], [21, '#050a12', '#0a1524', '#122338', '#1d3247', '#27405a', '#e8eef5', '#5d7899', 24, '#22343d', '#162730', '#0a1419'], [24, '#050a12', '#0a1524', '#122338', '#1d3247', '#27405a', '#e8eef5', '#5d7899', 20, '#22343d', '#162730', '#0a1419']];
  var rgb = function (c) { return [1, 3, 5].map(function (i) { return parseInt(c.substr(i, 2), 16); }); }, css = function (c) { return 'rgb(' + c.map(Math.round).join(',') + ')'; };
  window.DAY = function (h) {
    h = ((+h || 0) % 24 + 24) % 24; var i = 1; while (DAYS[i][0] < h) i++; var a = DAYS[i - 1], b = DAYS[i], t = (h - a[0]) / (b[0] - a[0] || 1), mix = function (k) { var p = rgb(a[k]), q = rgb(b[k]); return p.map(function (v, j) { return v + (q[j] - v) * t; }); };
    return { sky: [1, 2, 3, 4, 5].map(mix), disc: mix(6), glow: mix(7), y: a[8] + (b[8] - a[8]) * t, land: [9, 10, 11].map(mix), night: h < 5.2 || h > 20.3 };
  };
  var AT = [0, 0.38, 0.58, 0.74, 0.79], now = window.DAY(hour0);
  function dress(h) {                                        // the picture for this hour
    hourNow = h; now = window.DAY(h); var L = el('load'), sun = L.querySelector('.sun'), size = now.night ? 9 : 15; L.style.background = 'linear-gradient(180deg,' + now.sky.map(function (c, i) { return css(c) + ' ' + AT[i] * 100 + '%'; }).join(',') + ')';
    sun.style.top = now.y + '%'; sun.style.width = sun.style.height = size + 'vmin'; sun.style.background = css(now.disc); sun.style.boxShadow = '0 0 ' + (now.night ? '5vmin 1vmin' : '9vmin 5vmin') + ' rgba(' + now.glow.map(Math.round).join(',') + ',.5)'; [].forEach.call(L.querySelectorAll('.land path'), function (p, i) { p.setAttribute('fill', css(now.land[Math.min(2, i)])); });
    if (big) { [].forEach.call(L.querySelectorAll('canvas'), function (c) { c.remove(); }); try { pixels(abc ? 2 : Math.max(3, big) / (window.devicePixelRatio || 1)); if (abc) [].forEach.call(L.querySelectorAll('canvas'), letters); } catch (e) { L.classList.remove('px'); } }
  }
  // ASCII mode: every picture of the loading screen again, in coloured letters. A letter brighter than its spot on a darker ground, together as bright as before
  function letters(c) {
    var k = window.devicePixelRatio || 1, W = Math.round(parseFloat(c.style.width) * k), H = Math.round(parseFloat(c.style.height) * k), ch = Math.max(7, Math.round(abc * k)), cw = Math.round(ch * 0.6), nx = Math.ceil(W / cw), ny = Math.ceil(H / ch), s = document.createElement('canvas'), q = s.getContext('2d'), i = 0;
    if (!W || !H) return; s.width = nx; s.height = ny; q.imageSmoothingQuality = 'high'; q.drawImage(c, 0, 0, nx * cw / W * c.width, ny * ch / H * c.height, 0, 0, nx, ny);
    var d = q.getImageData(0, 0, nx, ny).data, g = c.getContext('2d'), sign = ' .`:-~=+*coa#%&$@', up = function (v, m) { return Math.min(255, Math.round(v * m)); }; c.width = W; c.height = H;
    g.font = '700 ' + ch * 0.86 + 'px "JetBrains Mono",Consolas,monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (var y = 0; y < ny; y++) for (var x = 0; x < nx; x++, i += 4) {
      if (d[i + 3] < 110) continue; var a = d[i], b = d[i + 1], e = d[i + 2], l = (a * 0.3 + b * 0.59 + e * 0.11) / 255;
      g.fillStyle = 'rgb(' + up(a, 0.74) + ',' + up(b, 0.74) + ',' + up(e, 0.74) + ')'; g.fillRect(x * cw, y * ch, cw, ch); g.fillStyle = 'rgb(' + up(a, 1.4) + ',' + up(b, 1.4) + ',' + up(e, 1.4) + ')'; g.fillText(sign[Math.min(sign.length - 1, Math.floor(l * sign.length))], (x + 0.5) * cw, (y + 0.53) * ch);
    }
  }
  function pixels(u) {
    var L = el('load'), W = Math.ceil(innerWidth / u), H = Math.ceil(innerHeight / u), vm = Math.min(innerWidth, innerHeight) / 100 / u, all = function (q) { return [].slice.call(L.querySelectorAll(q)); };
    document.body.classList.add('pixel'); L.classList.add('px'); L.style.setProperty('--u', u + 'px'); L.style.setProperty('--u2', 2 * u + 'px');
    function pic(w, h, draw) {
      var c = document.createElement('canvas'), g, d, i; c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); c.style.width = c.width * u + 'px'; c.style.height = c.height * u + 'px'; g = c.getContext('2d'); draw(g, c.width, c.height);
      d = g.getImageData(0, 0, c.width, c.height); for (i = 3; i < d.data.length; i += 4) d.data[i] = d.data[i] > 127 ? 255 : 0; g.putImageData(d, 0, 0); return c;          // hard edges
    }
    var stops = now.sky.map(function (c, i) { return [AT[i]].concat(c); }).concat([[1.01].concat(now.sky[4])]), R = now.night ? 4.5 : 7.5, grid = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    L.insertBefore(pic(W, H, function (g) {
      var d = g.createImageData(W, H), sx = W * 0.68 + R * vm, sy = H * now.y / 100 + R * vm;
      for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
        var n = (grid[(y & 3) * 4 + (x & 3)] + 0.5) / 16, t = Math.min(1, Math.floor(y / H * 26 + n) / 26), k = 1, i = (y * W + x) * 4, r = Math.sqrt((x - sx) * (x - sx) + (y - sy) * (y - sy)) / vm, sun = r < R;
        while (t > stops[k][0]) k++; var a = stops[k - 1], b = stops[k], m = (t - a[0]) / (b[0] - a[0]), glow = (now.night ? 0.35 : 0.6) * Math.floor(Math.max(0, 1 - (r - R) / 15) * 5 + n) / 5, to = now.glow, sc = now.disc;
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
    fly.appendChild(pic(39 * vm, 15 * vm, function (g) { var k = 32 * vm / 200; g.translate(4 * vm, 3 * vm); g.rotate(-0.06); g.scale(k, k); all('#loadF path').forEach(function (p) { g.fillStyle = p.getAttribute('fill'); g.fill(new Path2D(p.getAttribute('d'))); }); }));
    // All words stay real text in JetBrains Mono, never big pixels (user's wish)
    L.style.fontFamily = '"JetBrains Mono",Consolas,monospace';
  }
  dress(hour0); if (abc && document.fonts && document.fonts.load) document.fonts.load('700 12px "JetBrains Mono"').then(function () { dress(hourNow); });          // once more when the letters are there
  function key(m, a) { var used = false; for (var q in own) if (own[q] === 'Space') used = true; var c = String(own[a] || (a === 'Boom' ? used ? 'Delete' : 'Space' : a)); return { BracketLeft: '[', BracketRight: ']', Comma: ',', Period: '.', Slash: '/', Semicolon: ';' }[c] || c.replace(/^Key|^Digit|^Arrow/, '').replace(/([a-z])([A-Z])/g, '$1 $2'); }       // the player's own keys
  function tip() { var h = el('loadH'); if (h) h.textContent = tips[n++ % tips.length].replace(/\{(\w+)\}/g, key); else clearInterval(clock); } var clock = setInterval(tip, 5000); tip();
  window.LOAD = function (p, text) {
    var box = el('load'); if (!box) return; if (text && el('loadT').textContent !== text) el('loadT').textContent = text; if (p <= top) return; top = p;
    el('loadP').textContent = Math.round(p * 100) + '%'; el('loadB').style.transform = 'scaleX(' + p + ')'; el('loadF').style.transform = 'translateX(' + (p * 72).toFixed(1) + '%)';
    if (p >= 1) { box.classList.add('gone'); clearInterval(clock); off = setTimeout(function () { box.style.display = 'none'; }, 800); }
  };
  // The same screen again while something else takes long: open(text), then LOAD(share), LOAD(1) closes it
  var off = 0; window.LOAD.open = function (text, hour) {
    var box = el('load'); if (hour !== undefined) dress(hour); clearTimeout(off); clearInterval(clock); top = 0; box.style.display = ''; box.style.transition = 'none'; box.classList.remove('gone'); el('loadT').textContent = text; el('loadP').textContent = '0%'; el('loadB').style.transform = 'scaleX(0)'; el('loadF').style.transform = 'none'; void box.offsetWidth; box.style.transition = ''; tip(); clock = setInterval(tip, 5000);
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
  <div id="spd" class="read"><b>0</b><span>knots</span><i></i><div id="land"><div></div><u></u></div></div>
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
  <div id="pops" aria-live="polite"></div>
  <div id="radio" hidden><div id="radioL" role="log"></div><div id="radioN" aria-live="polite" hidden></div><div id="radioF" hidden><p id="radioW"></p><input type="text" id="radioT" maxlength="160" placeholder="Write a message, Enter sends" aria-label="Radio message" autocomplete="off"><div id="radioQ"></div></div></div>
  <div id="alt" class="read"><b>0</b><span>metres</span><i></i></div>
</div>
<canvas id="mini" width="330" height="330" hidden></canvas>
<div id="repN" hidden>Replay. Any key ends it</div>
<section id="atlas" aria-label="Map" hidden>
  <canvas id="atlasC"></canvas>
  <header><h2 id="atlasT">Map</h2><p id="atlasI"></p><p>Drag to move, wheel to zoom, click an airport to fly there.</p><p>Route: click anywhere to add a point, drag a point to move it, right click to delete it.</p><p>Marker: right click any other place. You see it from everywhere, through hills too. Right click it again to remove it.</p><p id="atlasR"></p><p class="w">Click a place, or press its number. Drag to move, wheel to zoom.</p></header>
  <footer><button id="atlasAny" class="w">Somewhere at random (0)</button><button id="atlasBack">Back to the menu (Esc)</button><button id="atlasX">Back to the flight (M)</button><button id="atlasMe" class="z">Find my plane</button><button id="atlasP" class="z" aria-label="Zoom in">+</button><button id="atlasN" class="z" aria-label="Zoom out">&minus;</button><button id="atlasLo">Point lower</button><button id="atlasHi">Point higher</button><button id="atlasDel">Clear route</button><button id="atlasGo">Fly the route</button></footer>
</section>

<section class="shell" id="menu" aria-label="Main menu" data-page="home">
  <header class="bar"><div class="brand">Skybound</div><span id="state" role="status">Loading</span>
  <nav class="nav" aria-label="Menu">
    <button data-page="home" id="nHome">Home</button>
    <button data-go="play">Play</button>
    <button data-go="hangar">Hangar</button>
    <button data-page="log">Profile</button>
    <button data-go="options">Settings</button>
  </nav></header>
  <div class="main">
  <div class="parts" data-sub="play" role="group" aria-label="Play" hidden><button data-page="free">Free flight</button><button data-page="missions">Missions</button><button data-page="war">War</button><button data-page="net">Friends</button></div>
  <div class="parts" data-sub="hangar" role="group" aria-label="Hangar" hidden><button data-page="hangar">Planes</button><button data-page="build">Builder</button></div>
  <div class="parts" data-sub="options" role="tablist" aria-label="Settings" hidden><button role="tab" data-tab="game">Game</button><button role="tab" data-tab="picture">Picture</button><button role="tab" data-tab="sound">Sound</button><button role="tab" data-tab="keys">Controls</button></div>
  <div id="head">
    <svg class="logo" viewBox="0 0 64 64" role="img" aria-label="Skybound"><!-- the same drawing as the tab icon at the top of this file --><rect width="64" height="64" rx="14" fill="#14343c"/><path d="M0 46Q32 34 64 46V50a14 14 0 0 1-14 14H14A14 14 0 0 1 0 50z" fill="#e39a35"/><g transform="translate(1.5 0) rotate(38 32 32) translate(32 29.5) scale(.92) translate(-32 -32)"><path d="M28 60h8l-1.2 7L32 74l-2.8-7z" fill="#fff3cf" stroke="#e5533d" stroke-width="2" stroke-linejoin="round"/><path d="M32 2C33.8 5.5 35.2 11 35.6 17L36.6 23.5 40 28 58 43.5V48.5L41.5 46 41 49.5 49 55.5V59.5L38.5 57.8 37 60.5H27L25.5 57.8 15 59.5V55.5L23 49.5 22.5 46 6 48.5V43.5L24 28 27.4 23.5 28.4 17C28.8 11 30.2 5.5 32 2z" fill="#f2efe6" stroke="#14343c" stroke-width="3" stroke-linejoin="round"/><path d="M32 2C33.8 5.5 35.2 11 35.6 17L36.6 23.5 40 28 58 43.5V48.5L41.5 46 41 49.5 49 55.5V59.5L38.5 57.8 37 60.5H27L25.5 57.8 15 59.5V55.5L23 49.5 22.5 46 6 48.5V43.5L24 28 27.4 23.5 28.4 17C28.8 11 30.2 5.5 32 2z" fill="#f2efe6"/><path d="M32 2C33.8 5.5 35.2 11 35.6 17L36.6 23.5 40 28 58 43.5V48.5L41.5 46 41 49.5 49 55.5V59.5L38.5 57.8 37 60.5H32z" fill="#c9d0ca"/><path d="M32 11.5c1.9 2.6 2.4 6.3 1.9 10.5h-3.8c-.5-4.2 0-7.9 1.9-10.5z" fill="#1f5560"/></g></svg>
    <h1 id="homeN"></h1><p id="homeP"></p>
    <div id="acts"><button class="go" id="bGo" disabled>Loading</button><button class="alt" id="bAgain" hidden>Restart</button><button class="alt" id="bPlane">Change plane</button><button class="alt" id="bFull" hidden>Full screen</button><button class="alt" id="bLoad" hidden>Download</button><button class="alt" id="bQuit" hidden>Main menu</button></div>
  </div>
  <div class="page" id="p-home"><div class="card" id="homeNext"></div><div class="card" id="homePlane"></div><div class="card"><h2>Quick start</h2><div class="tiles" id="quick"></div></div></div>
  <div class="page panel wide" id="p-missions" hidden><h1>Missions</h1><div class="tabs" id="cats" role="tablist"></div><div class="split"><div class="list" id="mList"></div><div class="brief" id="mBrief"></div></div></div>
  <div class="page panel wide" id="p-war" hidden><h1>War</h1><div id="war"></div></div>
  <div class="page panel" id="p-free" hidden><h1>Free flight</h1><p id="freeP"></p>
    <label class="set">Start <select id="from" data-seg><option value="runway">On the runway</option><option value="final">On approach</option><option value="air">In the air</option></select></label>
    <label class="set">Region <select id="region" data-seg><option value="">Green land</option><option value="desert">Desert</option><option value="snow">Snow</option><option value="ocean">Ocean</option></select></label>
    <label class="set">Airport <select id="port"></select></label>
    <label class="set">Your side <select id="solo" data-seg><option value="">Normal</option><option value="1">Solo</option></select></label><p id="soloP"></p>
    <label class="set">Time of day <select id="hour" data-seg><option value="8.5">Morning</option><option value="12">Midday</option><option value="16.5">Afternoon</option><option value="18.2">Sunset</option><option value="22">Night</option></select></label>
    <label class="set">Flight model <select id="fmode" data-seg><option value="normal">Normal</option><option value="arcade">Arcade</option></select></label>
    <div class="row"><button class="go" id="bFree" disabled>Fly</button></div>
    <h2>World</h2><p id="where"></p>
    <label class="set">World seed <input type="text" id="seed" maxlength="40" autocomplete="off" spellcheck="false"></label><p>Every seed is its own world, with its own airports and map.</p>
    <div class="row"><button class="alt" id="bSeed">Load this world</button><button class="alt" id="bRand">Random world</button><button class="alt" id="bWar">Rebuild all enemy bases</button></div>
  </div>
  <div class="page panel" id="p-hangar" hidden><h1>Hangar</h1><p>Drag beside this panel to turn the plane, scroll to zoom.</p><div class="tabs" id="hTabs" role="tablist"></div><div class="split"><div class="list" id="hList"></div><div class="brief" id="hSpec"></div></div></div>
  <div class="page panel" id="p-build" hidden></div>
  <div class="page panel" id="p-net" hidden><h1>Friends</h1><p>Up to eight players in the same sky, straight from browser to browser, without an account. One hosts and sends each friend an invite code, by any chat. The friend pastes it here and sends an answer code back.</p><p>You fly as <b id="netName"></b>. Your call sign is on your profile.</p><div id="netB"></div><p>To find each other, the two browsers ask a public address service of Google or Cloudflare, and your friends' browsers learn your internet address. Only play with people you know.</p></div>
  <div class="page panel wide" id="p-log" hidden><h1>Profile</h1><div id="me"></div><h2>Logbook</h2><div class="stats" id="logS"></div><div id="photos" hidden></div><h2>Medals</h2><div class="list" id="logM"></div><div class="row"><button class="alt" id="bClear">Clear the logbook</button></div></div>
  <div class="page panel" id="p-options" hidden><h1>Settings</h1>
    <div id="t-game"><h2>Steering</h2>
    <label class="set">Steer with <select id="control" data-seg><option value="mouse">Mouse point</option><option value="stick">Mouse stick</option><option value="keys">Keyboard</option></select></label><p id="controlP"></p>
    <label class="set">Mouse speed <input type="range" id="sens" min="0.3" max="3" step="0.1"></label>
    <label class="set">Reverse up and down <input type="checkbox" id="invert"></label>
    <label class="set">Landing help <input type="checkbox" id="ease"></label><p>Squares show the way to the runway, and the touchdown is softer.</p>
    <h2>Fighting</h2>
    <label class="set">Fighting <input type="checkbox" id="fight"></label><p>Off: nobody shoots at you. Your own weapons still work.</p>
    <label class="set">All planes open <input type="checkbox" id="allOpen"></label><p>Off: planes open one after the other as you earn points.</p>
    <label class="set">Radio reads answers aloud <input type="checkbox" id="talk"></label>
    <label class="set">Enemy fighters <input type="checkbox" id="roam"></label>
    <label class="set">Anti-air sites <input type="checkbox" id="aa"></label>
    <label class="set">180° cobra <input type="checkbox" id="about"></label><p>Arcade only: the cobra turns the jet right round. Off: a normal cobra.</p>
    <h2>On the screen</h2>
    <label class="set">Size of the display <span id="uiPc"></span><input type="range" id="uiSize" min="0.6" max="1.4" step="0.05"></label>
    <label class="set">Minimap <input type="checkbox" id="miniOn"></label>
    <label class="set">Time passes while you fly <input type="checkbox" id="flow"></label><p>An hour a minute, four times slower in missions.</p>
    </div>
    <div id="t-picture" hidden><div id="apply" role="status" hidden><span>Saved. The world must load again.</span><button class="go" id="applyGo">Apply now</button></div><p id="reloadNote" hidden>Quality, Render distance, Shaders and Block mode load the world again. Free flights go on at the same place, missions and wars do not.</p><h2>Picture</h2>
    <label class="set">Quality <select id="quality" data-seg><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option><option value="potato">Potato</option></select></label>
    <label class="set">Pixel mode <input type="checkbox" id="pixelOn"></label><label class="set" id="pixelRow" hidden>Pixel size <span id="pixelN"></span><input type="range" id="pixel" min="2" max="8" step="1"></label>
    <label class="set">ASCII mode <input type="checkbox" id="asciiOn"></label><label class="set" id="asciiRow" hidden>Letter size <span id="asciiN"></span><input type="range" id="ascii" min="6" max="28" step="1"></label><p>Draws everything with coloured letters. Small letters show more, large ones look bolder.</p>
    <label class="set">Render distance <span id="sightKm"></span><input type="range" id="sight" min="0.5" max="4" step="0.1"></label>
    <label class="set">Block mode <input type="checkbox" id="block"></label><p>The whole world in simple blocks, much faster.</p>
    <h2>Light</h2>
    <label class="set">Shaders <input type="checkbox" id="fx"></label>
    <label class="set">Reflections in water <input type="checkbox" id="mirror"></label><p>On High and Medium.</p>
    <label class="set">Sun rays <select id="rays" data-seg><option value="2">Everywhere</option><option value="1">Toward the sun</option><option value="0">Off</option></select></label>
    <label class="set">Camera shaking <select id="shake" data-seg><option value="0">Off</option><option value="1">Normal</option><option value="2">Strong</option><option value="3.5">Extreme</option></select></label>
    <p style="font-size:13px;opacity:.75;margin-top:18px">Plane models: fighters, warbirds, bombers and most airliners by mgg8 (CC0). From Sketchfab under Creative Commons Attribution 4.0, changed for this game: SF.260, Cessna 421, SR22, Caravan and ERJ 145 by helijah, Boeing 747 and PC-12 by manilov.ap, Cessna 172 by sousinho, Extra 330SC by jeel4554productions, ATR 72 by AirplaneChef, Gulfstream G600 by RBG_illustrations.</p></div>
    <div id="t-sound" hidden><h2>Volume</h2>
    <label class="set">Effects <input type="range" id="vol" min="0" max="1" step="0.05"></label>
    <label class="set" id="musicBox">Music <input type="range" id="music" min="0" max="1" step="0.05"></label>
    <h2>Music</h2>
    <label class="set">Play <select id="songs" data-seg><option value="game">Game songs</option><option value="mine">My playlist</option><option value="both">Both</option></select></label>
    <h2>Your playlist</h2><p class="note" id="songNote" role="status">Your own MP3, M4A or MP4 files. They stay in this browser.</p>
    <ol id="songList" aria-label="Your songs"></ol>
    <div class="row" id="songActs"><button class="alt" id="songAdd">Add songs</button><button class="alt" id="songNext">Next song</button><button class="alt" id="songLoop" aria-pressed="false">Repeat this song</button><input type="file" id="songFile" accept=".mp3,.m4a,.mp4" multiple hidden></div>
    <label class="set">Shuffle <select id="songMix" data-seg><option value="1">On</option><option value="">Off</option></select></label>
    <p id="credit" hidden></p></div>
  </div>
  <div class="page panel" id="p-keys" hidden><h1>Controls</h1><p>Click a key to change it, then press the new one or turn the mouse wheel. <button id="keysBack">Back to the standard keys</button></p>
    <label class="find">Search <input type="search" id="keyFind" placeholder="flaps, missile, G" autocomplete="off" spellcheck="false"></label><p id="keyNone" role="status" hidden>No control found.</p>
    <h2 id="kMouseH">Mouse</h2><dl class="keys" id="kMouse"><dt>Move</dt><dd id="kPitch">steer</dd><dt>Left click</dt><dd>fire the weapon you have chosen</dd><dt>Right click</dt><dd>look around (hold)</dd></dl>
    <div id="binds"></div>
    <h2>What the radio understands</h2><p>Write (9) or hold to speak (7). You do not need the exact words.</p><div id="radioAll"></div>
    <h2 id="kPadH">Gamepad</h2><dl class="keys" id="kPad"><dt>Left stick</dt><dd>fly</dd><dt>Right stick</dt><dd>look around</dd><dt>RT / LT</dt><dd>throttle up / down</dd><dt>RB / LB</dt><dd>rudder, steer on the ground</dd><dt>A / B / X</dt><dd>gun / missile / flares</dd><dt>Y</dt><dd>change view</dd><dt>D-pad</dt><dd>up flaps, down brakes, left next airport, right gear</dd><dt>Left stick press</dt><dd>cobra</dd><dt>Start / Back</dt><dd>pause / map</dd></dl></div>
  </div>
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
