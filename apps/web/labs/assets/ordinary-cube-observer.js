(()=>{
"use strict";

const palettes=[
  {top:"#d8e9ef",front:"#a9c8d5",back:"#91b3c2",left:"#b9d4df",right:"#86aebe",bottom:"#91b3c2"},
  {top:"#b9d9c4",front:"#79aa8d",back:"#639378",left:"#91bea0",right:"#5d8b73",bottom:"#639378"},
  {top:"#f1cf88",front:"#d9ad5d",back:"#be9145",left:"#e4bd70",right:"#b8843a",bottom:"#be9145"}
];
const viewAngles={corner:[-.72,.62],front:[0,.001],side:[Math.PI/2,.001],top:[0,1.569]};

function create(canvas,options={}){
  const ctx=canvas.getContext("2d"),rows=options.rows||1,cols=options.cols||3;
  let heights=[...(options.heights||[])],shownLayer=0,currentView="corner";
  const camera={yaw:viewAngles.corner[0],pitch:viewAngles.corner[1],zoom:1,dragging:false,x:0,y:0};

  function project(point,width,height,scale){
    const cosY=Math.cos(camera.yaw),sinY=Math.sin(camera.yaw),cosP=Math.cos(camera.pitch),sinP=Math.sin(camera.pitch);
    const x=point[0]*cosY-point[1]*sinY,y=point[0]*sinY+point[1]*cosY;
    return{x:width/2+x*scale,y:height*.62-(point[2]*cosP-y*sinP)*scale,depth:y*cosP+point[2]*sinP};
  }

  function cubeFaces(x,y,z,width,height,scale){
    const p=[[x,y,z],[x+1,y,z],[x+1,y+1,z],[x,y+1,z],[x,y,z+1],[x+1,y,z+1],[x+1,y+1,z+1],[x,y+1,z+1]].map(point=>project(point,width,height,scale));
    return[
      {points:[p[0],p[3],p[2],p[1]],tone:"bottom"},{points:[p[4],p[5],p[6],p[7]],tone:"top"},
      {points:[p[0],p[1],p[5],p[4]],tone:"front"},{points:[p[3],p[7],p[6],p[2]],tone:"back"},
      {points:[p[0],p[4],p[7],p[3]],tone:"left"},{points:[p[1],p[2],p[6],p[5]],tone:"right"}
    ].map(face=>({...face,depth:face.points.reduce((sum,point)=>sum+point.depth,0)/4,layer:z}));
  }

  function polygon(points,fill,stroke="#20384a",lineWidth=1.7){
    ctx.beginPath();points.forEach((point,index)=>(index?ctx.lineTo(point.x,point.y):ctx.moveTo(point.x,point.y)));ctx.closePath();ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=stroke;ctx.lineWidth=lineWidth;ctx.lineJoin="round";ctx.stroke();
  }

  function render(){
    const rect=canvas.getBoundingClientRect(),ratio=Math.min(window.devicePixelRatio||1,2),width=Math.max(1,rect.width),height=Math.max(1,rect.height),maxHeight=Math.max(3,...heights);
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,width,height);
    const scale=Math.min(width/(cols+rows*.8+1.55),height/(maxHeight+rows*.55+1.4))*camera.zoom,offsetX=-cols/2,offsetY=-rows/2;
    for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
      const corners=[[col+offsetX,row+offsetY,0],[col+1+offsetX,row+offsetY,0],[col+1+offsetX,row+1+offsetY,0],[col+offsetX,row+1+offsetY,0]].map(point=>project(point,width,height,scale));
      polygon(corners,(row+col)%2?"#f6efdf":"#fffaf0","#cdbd9a",1.35);
    }
    const faces=[];
    heights.forEach((stack,index)=>{const col=index%cols,row=Math.floor(index/cols);for(let z=0;z<stack;z++){if(shownLayer&&z!==shownLayer-1)continue;faces.push(...cubeFaces(col+offsetX,row+offsetY,z,width,height,scale));}});
    faces.sort((a,b)=>a.depth-b.depth).forEach(face=>polygon(face.points,palettes[Math.min(face.layer,2)][face.tone]));
    if(!faces.length){ctx.fillStyle="#687b86";ctx.font="700 15px system-ui";ctx.textAlign="center";ctx.fillText(shownLayer?`第${shownLayer}层还没有方块`:"这里还没有方块",width/2,height*.58);}
  }

  function setView(view){
    currentView=view;const[yaw,pitch]=viewAngles[view]||viewAngles.corner;camera.yaw=yaw;camera.pitch=pitch;render();return api;
  }
  function setHeights(next){heights=[...next];render();return api;}
  function setLayer(layer){shownLayer=Number(layer)||0;render();return api;}
  function getProjection(view){
    const matrix=Array.from({length:rows},(_,row)=>heights.slice(row*cols,(row+1)*cols));
    if(view==="front")return{rows:Math.max(0,...heights),cols,values:Array.from({length:cols},(_,col)=>Math.max(...matrix.map(row=>row[col])))};
    if(view==="side")return{rows:Math.max(0,...heights),cols:rows,values:matrix.map(row=>Math.max(...row)).reverse()};
    return{rows,cols,values:heights.map(value=>value>0?1:0)};
  }

  canvas.addEventListener("pointerdown",event=>{camera.dragging=true;camera.x=event.clientX;camera.y=event.clientY;canvas.setPointerCapture(event.pointerId);canvas.classList.add("dragging")});
  canvas.addEventListener("pointermove",event=>{if(!camera.dragging)return;camera.yaw+=(event.clientX-camera.x)*.012;camera.pitch=Math.max(.08,Math.min(1.5,camera.pitch-(event.clientY-camera.y)*.009));camera.x=event.clientX;camera.y=event.clientY;currentView="free";render();options.onFreeRotate?.()});
  const endDrag=event=>{if(!camera.dragging)return;camera.dragging=false;if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);canvas.classList.remove("dragging");options.onRotateEnd?.()};
  canvas.addEventListener("pointerup",endDrag);canvas.addEventListener("pointercancel",endDrag);
  canvas.addEventListener("wheel",event=>{event.preventDefault();camera.zoom=Math.max(.72,Math.min(1.35,camera.zoom+(event.deltaY<0?.08:-.08)));render()},{passive:false});
  const observer=new ResizeObserver(render);observer.observe(canvas);
  const api={render,setView,setHeights,setLayer,getProjection,get view(){return currentView},destroy(){observer.disconnect()}};
  render();return api;
}

window.OrdinaryCubeObserver={create};
})();
