// 互动页面的外观和对齐：labs/ 里的原文件不改，差别都写在这里

/** 十六块扇形各自的序号，拼圆和拼长方形时按它摆 */
const WEDGES = Array.from({ length: 16 }, (_, i) => `.sector-wedge:nth-child(${i + 1}){--i:${i}}`).join('');

/** 接在页面自己的样式后面。色号沿用这些页面自己的变量 */
export const STYLE = String.raw`
/* 只留操作台：学、练、讲都在应用的卡片上，这里的标题、小测、得分和总结不再重复一遍 */
.lesson-hero,.lesson-footer,[data-quiz],.section-number,.section-heading h2,[hidden]{display:none!important}
.lesson-section{padding:14px 0 20px;border:0}
.reveal{opacity:1!important;transform:none!important;transition:none!important}
.section-heading{display:block;margin-bottom:12px}
.section-heading p{max-width:none;margin:0}
body{padding-bottom:16px}
/* 公共样式把圆的东西都盖成了方的，还原 */
.lab-stage :is(.count-object,.coin,.angle-handle,.remainder-token,.weight-chip,.size-handle,.degree-mark,.spinner,.unit-weight,.line-point,.place-point,.ratio-unit,.circle-model,.rolling-circle,.graph-point),.quarter-clock button,.draw-ray button{border-radius:50%!important}
/* 三年级那套黄色里，深底按钮上的字看不清 */
body[data-grade="g3"] .lab-controls :is(.active,.control-action){color:#fbeecb!important}
/* 有几页的图在竖屏和手机上会撑出去 */
@media(min-width:701px) and (max-width:900px){.lab-grid{grid-template-columns:230px minmax(0,1fr)}}
.clock-stage,.percent-grid,.fraction-area{max-width:100%}
.clock-stage{grid-template-columns:minmax(0,1fr) minmax(0,.58fr)}
.fraction-model,.decimal-model{grid-template-columns:minmax(0,1fr)}
@media(max-width:700px){.digit-ribbon>*{flex-shrink:1;min-width:0}.array-board{grid-template-columns:minmax(0,max-content)}.array-row{gap:4px}.math-dot{flex:0 1 20px;min-width:0;height:auto;aspect-ratio:1}}
/* 底 6、高 4 的平行四边形，原来画得又窄又高 */
.polygon-stage{width:100%;justify-items:center}
.polygon-shape{width:min(285px,100%);min-height:0;aspect-ratio:15/8}
/* 有固定宽度的图都靠左，放到中间 */
:is(.place-board,.angle-board,.motion-board,.fact-family,.digit-house,.balance,.logic-grid,.unit-ladder,.algorithm-board,.multiple-bars,.fraction-strip,.venn-board,.route-board,.double-table,.product-grid,.area-grid,.tenths-strip,.land-grid,.protractor,.partial-stack,.trial-board,.expression-tree,.decimal-house,.decimal-column,.symmetry-board,.motion-grid,.point-counter,.coordinate-grid,.fraction-area,.direction-map,.reciprocal-board,.percent-grid,.percent-scale){margin-inline:auto}

/* 数轴、尺子、时间轴：刻度和数字自己不占宽度，才能正好落在等分点上，和标记对齐 */
.axis-ticks,.ruler-numbers,.timeline-marks{display:flex;justify-content:space-between}
.axis-tick,.ruler-numbers span,.timeline-marks span{width:0;display:flex;justify-content:center;border:0;white-space:nowrap}
.axis-tick::before{content:"";position:absolute;top:0;left:-1px;width:2px;height:20px;background:var(--forest)}
.axis-tick:nth-child(11)::before{left:-2px;width:4px}
.axis-marker{top:84px}
.axis-marker::after{white-space:nowrap}
.timeline-marks span::after{left:-1px}
/* 一格代表一个点的数轴：竖线画在格子中间，正对下面的数 */
.fraction-tick,.decimal-axis button,.elapsed-mark{border:0!important;background-image:linear-gradient(var(--forest),var(--forest))!important;background-position:50% 100%!important;background-size:2px 100%!important;background-repeat:no-repeat!important}
.decimal-axis{margin-bottom:44px}
.decimal-axis button.active::before{font-size:1.4rem;line-height:1}
.decimal-axis small{position:absolute;left:50%;bottom:-26px;transform:translateX(-50%)}
.elapsed-mark{display:grid;align-content:start;justify-items:center;padding-top:6px!important;background-size:2px 45%!important}
/* 接了几段，得数写在这一段的末端 */
.decimal-segment-line{position:relative;grid-template-columns:repeat(4,1fr);margin-bottom:46px}
.decimal-segment-line::before{content:"0";position:absolute;left:0;top:calc(100% + 10px);transform:translateX(-50%);font-weight:900}
.decimal-segment-line button{position:relative;border-radius:0!important}
.decimal-segment-line b{position:absolute;left:100%;top:calc(100% + 10px);transform:translateX(-50%)}
/* 米尺一共 3 米，每一小段 10 厘米，每米一条粗线 */
.meter-strip{background:repeating-linear-gradient(90deg,transparent 0 calc(100%/3 - 3px),var(--forest) calc(100%/3 - 3px) calc(100%/3)),repeating-linear-gradient(90deg,transparent 0 calc(100%/30 - 1px),rgba(32,56,74,.3) calc(100%/30 - 1px) calc(100%/30))}

/* 量角器：射线、刻度绕同一个点转 */
.protractor{container-type:inline-size;background:radial-gradient(circle at 50% calc(100% - 20px),#fffaf0 0 38%,#e7efe2 39% 68%,#fffaf0 69%)}
.degree-mark{--size:min(40px,6.6cqw);left:calc(50% - var(--size)/2);width:var(--size);height:var(--size);padding:0;font-size:min(.65rem,2.6cqw);transform:rotate(var(--mark-neg)) translateX(min(235px,39cqw)) rotate(var(--mark-pos));transform-origin:center}
.angle-base,.angle-ray{bottom:calc(min(40px,6.6cqw)/2 - 2.5px)}
/* 画角：顶点放中间，钝角才不会画到外面去 */
.angle-drawing-board{margin-inline:auto;background:repeating-conic-gradient(from 269.75deg at 50% calc(100% - 40px),rgba(32,56,74,.2) 0 .5deg,transparent .5deg 10deg),radial-gradient(circle at 50% calc(100% - 40px),var(--gold) 0 10px,transparent 11px),var(--paper-light)}
.draw-ray{left:50%;width:40%}
/* 角的扇形：从固定边张开到活动边，圆心就是顶点 */
.angle-sector{border-radius:50%;background:conic-gradient(from calc(90deg - var(--sector)),rgba(217,101,61,.28) 0 var(--sector),transparent 0);transform:translate(-50%,-50%)}
.angle-arm{margin-top:-3.5px}
/* 三角形的高：从对面顶点出发，垂足落在底边上 */
.height-triangle::before,.height-demo::before,.height-demo::after{position:absolute;color:var(--forest);font-weight:900;line-height:1}
.height-triangle::before{content:"A";left:-.36em;top:-20px}
.height-demo{min-height:180px}
.height-demo::before{content:"B";left:calc(50% - 118px);bottom:3px}
.height-demo::after{content:"C";left:calc(50% + 106px);bottom:3px}
.height-line{width:0;margin-left:-1.5px;transform-origin:50% 100%}
.height-line::after{content:"";left:0;bottom:0;width:13px;height:13px;border:solid var(--accent);border-width:3px 3px 0 0}
.height-line[style*="120deg"]{height:164.6px;bottom:93.5px}
.height-line[style*="(120deg"]{left:calc(50% + 35.5px);transform:rotate(-124.6deg)!important}
.height-line[style*="(-120deg"]{left:calc(50% - 35.5px);transform:rotate(124.6deg)!important}
.height-line[style*="(-120deg"]::after{left:auto;right:0;border-width:3px 0 0 3px}

/* 钟面：数字放进圈里，补上 60 个小格，指针从正中间转 */
div.clock-face,.quarter-clock{background:radial-gradient(circle closest-side,var(--gold) 0 6%,var(--paper-light) 7% 91%,transparent 91.5%),repeating-conic-gradient(from -1.5deg,var(--forest) 0 3deg,transparent 3deg 30deg),repeating-conic-gradient(from -.5deg,var(--forest) 0 1deg,transparent 1deg 6deg),var(--paper-light)}
div.clock-face::before{top:12px}
.quarter-clock>b{top:14px}
#clockFace{container-type:inline-size;width:min(290px,100%);margin:auto}
#clockFace::before{content:none}
#clockFace .clock-number{transform:rotate(var(--angle)) translateY(-37cqw) rotate(calc(-1*var(--angle)))}
#clockHourHand{margin-left:-3.5px}
#clockMinuteHand,.quarter-hand{margin-left:-2px}
#clockSecondHand{margin-left:-1px}
/* 秤面：四大格，写上数 */
.dial-scale{container-type:inline-size;overflow:visible;margin-bottom:22px;background:radial-gradient(circle farthest-side at 50% 100%,#fffaf0 0 86%,transparent 86.5%),repeating-conic-gradient(from 269.5deg at 50% 100%,#1d4155 0 1deg,transparent 1deg 9deg)}
.dial-needle{bottom:-2.5px}
.dial-scale b{position:absolute;left:calc(50% - 20px);bottom:-9px;width:40px;text-align:center;font-size:.78rem;line-height:18px;transform:rotate(calc(var(--at) - 180deg)) translateX(33cqw) rotate(calc(180deg - var(--at)))}

/* 统计图：横线一条代表几、数据点多高，都按同一把尺子，左边写上数 */
.bar-chart,.variable-bar-chart,.line-chart,.relation-graph,.rotation-grid{position:relative;--rule:rgba(32,56,74,.2)}
.bar-chart::before,.variable-bar-chart::before,.line-chart::before,.relation-graph::before,.relation-graph::after,.rotation-grid::before,.rotation-grid::after{position:absolute;right:calc(100% + 9px);color:var(--ink-soft);font:700 .76rem Georgia,serif;text-align:right;white-space:pre}
.bar-chart{width:min(620px,100% - 34px);margin-inline:auto;transform:translateX(12px);padding-bottom:0;border-bottom:0;background:linear-gradient(var(--forest),var(--forest)) 0 calc(100% - 44px)/100% 4px no-repeat,repeating-linear-gradient(to top,transparent 0 23px,var(--rule) 23px 24px) left 0 bottom 48px/100% 240px no-repeat}
.bar-chart::before{content:"10\A 9\A 8\A 7\A 6\A 5\A 4\A 3\A 2\A 1\A 0";bottom:36px;line-height:24px}
.bar-chart{border-image:linear-gradient(to top,transparent 44px,var(--forest) 44px) 1}
.bar-column{grid-template-rows:240px 48px}
.bar-level{border-radius:0!important}
.bar-label{align-self:start}
.variable-bar-chart{--n:10;height:300px;margin-left:34px;padding-top:0;border-bottom:0;background:linear-gradient(var(--forest),var(--forest)) 0 calc(100% - 32px)/100% 4px no-repeat,repeating-linear-gradient(to top,transparent 0 calc(100%/var(--n) - 1px),var(--rule) calc(100%/var(--n) - 1px) calc(100%/var(--n))) left 0 bottom 36px/100% 250px no-repeat}
.variable-bar-chart::before{content:"50\A 40\A 30\A 20\A 10\A 0";bottom:11px;line-height:50px}
.variable-bar-chart{border-image:linear-gradient(to top,transparent 32px,var(--forest) 32px) 1}
.scale-workbench:has([data-chart-scale="1"].active) .variable-bar-chart{--n:50}
.scale-workbench:has([data-chart-scale="2"].active) .variable-bar-chart{--n:25}
.scale-workbench:has([data-chart-scale="10"].active) .variable-bar-chart{--n:5}
.variable-bar-column{display:grid;grid-template-rows:250px 36px;justify-content:stretch;justify-items:center;height:auto}
.variable-bar{align-self:end}
.line-chart{height:281px;margin-left:34px;gap:12px;padding:25px 18px 28px;border-bottom:0;background:linear-gradient(var(--forest),var(--forest)) 0 calc(100% - 25px)/100% 3px no-repeat,repeating-linear-gradient(to top,transparent 0 37px,var(--rule) 37px 38px) left 0 bottom 28px/100% 228px no-repeat}
.line-chart::before{content:"30\A 25\A 20\A 15\A 10\A 5\A 0";bottom:9px;line-height:38px}
.line-chart{border-image:linear-gradient(to top,transparent 25px,var(--forest) 25px) 1}
.line-label{white-space:nowrap}
.line-svg{inset:25px auto 28px calc(18px + (100% - 96px)/12);width:calc((100% - 96px)*5/6 + 60px)}
.double-chart-svg{padding:6px calc((100% - 32px)/10) 0 calc((100% - 32px)/10 - 3px);overflow:visible;background:repeating-linear-gradient(to top,transparent 0 calc(100%/7 - 1px),rgba(32,56,74,.14) calc(100%/7 - 1px) calc(100%/7)) left 0 bottom 0/100% calc(100% - 6px) no-repeat}
.relation-graph{container-type:inline-size;width:min(520px,100% - 34px);height:303px;margin:0 auto 26px;background:repeating-linear-gradient(to top,transparent 0 44px,var(--rule) 44px 45px),repeating-linear-gradient(90deg,transparent 0 calc(100%/7 - 1px),var(--rule) calc(100%/7 - 1px) calc(100%/7))}
.relation-graph::before{content:"12\A 10\A 8\A 6\A 4\A 2\A 0";bottom:-22.5px;line-height:45px}
.relation-graph::after{content:"1\A 2\A 3\A 4\A 5\A 6\A 7";inset:calc(100% + 8px) auto auto calc(50cqw/7);line-height:calc(100cqw/7);writing-mode:vertical-lr;text-orientation:upright}
.rotation-grid{container-type:inline-size;width:min(480px,100% - 34px);margin:0 auto 26px;background:repeating-linear-gradient(to top,transparent 0 calc(100%/9 - 1px),var(--rule) calc(100%/9 - 1px) calc(100%/9)),repeating-linear-gradient(90deg,transparent 0 calc(100%/9 - 1px),var(--rule) calc(100%/9 - 1px) calc(100%/9)),var(--paper-light)}
.rotation-grid::before{content:"9\A 8\A 7\A 6\A 5\A 4\A 3\A 2\A 1\A 0";bottom:calc(-50cqw/9);line-height:calc(100cqw/9)}
.rotation-grid::after{content:"1\A 2\A 3\A 4\A 5\A 6\A 7\A 8\A 9";inset:calc(100% + 8px) auto auto calc(50cqw/9);line-height:calc(100cqw/9);writing-mode:vertical-lr;text-orientation:upright}
.rotation-point::after{content:attr(title);position:absolute;left:100%;bottom:80%;font-weight:900;line-height:1}
.rotation-point.target::after{top:80%;bottom:auto}
.percent-scale{width:min(440px,90vw,100%);padding-inline:0}

/* 圆：圈跟着半径变大变小，半径的一头正好在圈上 */
.circle-model{border-color:transparent}
.circle-radius{pointer-events:none}
.circle-radius::before{content:"";position:absolute;left:-100%;top:50%;width:200%;aspect-ratio:1;border:6px solid var(--forest);border-radius:50%;transform:translateY(-50%)}
.radius-choice{width:56px;border-radius:15px!important;padding:0;color:white;font-weight:900;white-space:nowrap}
.radius-choice[data-radius^="4"]{left:73.8%!important;top:26.2%!important}
.radius-choice[data-radius^="3"]{top:24.8%!important}
/* 滚一圈走的路正好是直径的 3.14 倍；地上每个直径一格。右边留出半个圆，滚完不会被切掉 */
.roll-track{width:94.8%;border-color:transparent;overflow:visible}
.roll-track::after{content:"";position:absolute;left:0;right:-5.485%;bottom:-6px;height:6px;background:var(--forest)}
.rolling-circle{width:25.465%;background:radial-gradient(circle,var(--gold) 0 9px,transparent 10px),linear-gradient(var(--accent),var(--accent)) 50% 100%/5px 50% no-repeat}
.roll-track::before{content:"";position:absolute;left:12.73%;bottom:0;width:80%;height:16px;border-right:3px solid var(--forest);background:repeating-linear-gradient(90deg,var(--forest) 0 3px,transparent 3px 31.831%)}
/* 十六块扇形：先是一个圆，点一下上下交错拼成长方形 */
.circle-sectors{container-type:inline-size;position:relative;display:block;height:250px}
.sector-wedge{--r:min(112px,28cqw);--w:calc(var(--r)*.3978);position:absolute;left:calc(50% - var(--w)/2);top:50%;width:var(--w);height:var(--r);background:var(--green);transform:rotate(calc(var(--i)*22.5deg));transform-origin:50% 0;transition:transform .6s}
.sector-wedge:nth-child(even){background:var(--gold)}
.circle-sectors.rearranged .sector-wedge{transform:translate(calc((var(--i) - 7.5)*var(--w)/2),calc(var(--r)/-2))}
.circle-sectors.rearranged .sector-wedge:nth-child(even){transform:translate(calc((var(--i) - 7.5)*var(--w)/2),calc(var(--r)/2)) rotate(180deg)}
${WEDGES}
/* 圆柱展开：长方形的长就是底面一圈的长 */
.cylinder-net-view{grid-template-columns:4fr 12.56fr 4fr}
.cylinder-rectangle{height:auto;aspect-ratio:12.56/5}

/* 地图一格 1 千米，方向和距离照着说的画 */
.relative-map{min-height:290px;background-position:center}
.relative-map::after{content:"北↑";position:absolute;top:10px;right:14px;color:var(--forest);font-weight:900}
.place-point{left:calc(50% - 70.7px)!important;top:calc(50% + 70.7px)!important}
.place-point.b{left:calc(50% + 70.7px)!important;top:calc(50% - 70.7px)!important}
.relative-map[data-case] .place-point{left:calc(50% - 77px)!important;top:calc(50% - 92px)!important}
.relative-map[data-case] .place-point.b{left:calc(50% + 77px)!important;top:calc(50% + 92px)!important}
/* 1 公顷是 1 平方千米的百分之一：10×10 里的一格 */
.land-square.km{position:relative;background:repeating-linear-gradient(0deg,transparent 0 calc(10% - 1px),rgba(32,56,74,.14) calc(10% - 1px) 10%),repeating-linear-gradient(90deg,transparent 0 calc(10% - 1px),rgba(32,56,74,.14) calc(10% - 1px) 10%),rgba(79,138,99,.18)}
.land-square.ha{position:absolute;left:20%;top:70%;width:10%;height:10%;border-width:2px;font-size:.62rem;white-space:nowrap}
/* 走格子：每一行一样高 */
.route-board,.motion-grid,.coordinate-grid{grid-auto-rows:minmax(0,1fr)}
.route-cell,.motion-cell,.coordinate-cell{min-height:0;line-height:1}
/* 几厘米就是几格：边框画在格子外面 */
.grid-rectangle{box-sizing:content-box}
.side-label{white-space:nowrap}
.side-label.height{right:auto;left:calc(100% + 30px);transform:translate(-50%,-50%) rotate(90deg)}
@media(max-width:700px){.side-label.height{left:calc(100% - 20px)}}

/* 除法竖式：个位对个位 */
.division-shell>b,.division-shell>strong{padding-inline:9px;text-align:right}
/* 一家三个数：两条线连着上面和下面的圆 */
.fact-family::before,.fact-family::after{top:52px;bottom:52px;width:auto;height:auto;transform:none}
.fact-family::before{left:calc(12% + 52px);right:50%;background:linear-gradient(to bottom right,transparent calc(50% - 2px),var(--line) calc(50% - 2px) calc(50% + 2px),transparent calc(50% + 2px))}
.fact-family::after{left:50%;right:calc(12% + 52px);background:linear-gradient(to bottom left,transparent calc(50% - 2px),var(--line) calc(50% - 2px) calc(50% + 2px),transparent calc(50% + 2px))}
.fact-node{z-index:1}
/* 天平两边一样高 */
.equation-groups{align-items:stretch}
.unknown-group,.weight-group{align-items:center;align-content:center}
i.unit-weight{display:grid;place-items:center;font-style:normal}
/* 1/2 就占一半，最后空着 1/16 */
.fraction-pieces{padding-right:6.25%}
.fraction-piece{min-width:0;padding:0;font-size:clamp(.6rem,1.5vw,1rem)}
/* 树干在间隔的两头，“几段”写在两棵树正中间 */
.plant-tree{padding:0}
.interval-labels{padding-inline:17px}
.interval-labels span{flex:1;text-align:center}
/* 同一部分用同一种颜色 */
.allocation-part[data-allocation-part="0"]{background:var(--blue)}
.allocation-part[data-allocation-part="1"]{background:var(--accent)}
.allocation-part[data-allocation-part="2"]{background:var(--green)}
/* 沏茶：几分钟就画多长，能同时做的画在烧水下面 */
#teaTimeline{width:100%}
.timeline-track{display:flex}
.timeline-task{flex:0 0 calc(100%/13);height:auto;min-height:34px;margin:0;padding:0 1px;border-right:2px solid #efe4cf;font-size:.7rem;font-style:normal;line-height:1.25;text-align:center}
.timeline-task:nth-child(2){flex-basis:calc(800%/13)}
.timeline-task:nth-child(3):not(:last-child){flex-basis:calc(200%/13)}
.timeline-task.parallel{flex-basis:calc(300%/13);margin-left:calc(100%/13)}
/* 转盘的指针不跟着转盘转 */
.spinner::after{content:none}
div:has(>.spinner){position:relative;display:grid;justify-items:center}
div:has(>.spinner)::before{content:"▼";position:absolute;z-index:1;top:-13px;left:50%;color:var(--forest);font-size:1.3rem;line-height:1;transform:translateX(-50%)}
`;

/** 光改样式改不过来的，替换脚本里的这几处。原文换了版本对不上时，单元测试会报 */
export const PATCHES: readonly (readonly [from: string, to: string])[] = [
  ['每一大段是 10 厘米', '一大格 1 米，一小格 10 厘米'],
  // 画角：顶点在正中间
  ['cx=rect.left+rect.width*.12', 'cx=rect.left+rect.width*.5'],
  // 转盘：停下时指针指着这一次真正抽到的颜色，不压在分界线上
  [
    "function spin(count){for(let i=0;i<count;i++){if(random()<.4)blue++;total++}turns+=count;$('spinner').style.transform=`rotate(${turns*137}deg)`",
    "function spin(count){let at=0;for(let i=0;i<count;i++){at=random();if(at<.4)blue++;total++}turns+=count;$('spinner').style.transform=`rotate(${(turns+1)*360-(at<.4?6+at*330:150+(at-.4)*340)}deg)`",
  ],
  // 秤面：克用 0～400，千克用 0～40，指针按数指
  ["setProperty('--dial-angle','-160deg')", "setProperty('--dial-angle','-180deg')"],
  [
    "$('dialNeedle').style.setProperty('--dial-angle',`${-155+Math.min(chosenMass.value/(chosenMass.unit==='克'?250:40),1)*130}deg`)",
    "const each=chosenMass.unit==='克'?100:10,dial=$('dialNeedle').parentElement;dial.querySelectorAll('b').forEach(one=>one.remove());dial.insertAdjacentHTML('beforeend',[0,1,2,3,4].map(i=>`<b style=\"--at:${i*45}deg\">${i*each}</b>`).join(''));$('dialNeedle').style.setProperty('--dial-angle',`${-180+chosenMass.value/each*45}deg`)",
  ],
  // 换成灯塔和渔船时，图上的点也跟着换
  [
    "=scenario.dataset.relativeCase.split(',');",
    "=scenario.dataset.relativeCase.split(',');document.querySelector('.relative-map').dataset.case=a;document.querySelectorAll('.place-point').forEach((one,i)=>{one.dataset.place=one.textContent=i?b:a});document.querySelector('[aria-labelledby=\"relative-title\"] .stage-topline span').textContent=`蓝点${a} · 橙点${b}`;",
  ],
];
