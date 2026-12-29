// Stitch masks for the seven patterns of standard in the field. The elephant,
// rope, bull, peacock and boar take their subjects from Drona Parva CIV.
// They distinguish companies in this staging, not individual warriors.
import * as T from 'three'
export function standards(){
 const dim=384,canvas=document.createElement('canvas')
 canvas.width=4*dim;canvas.height=2*dim
 const ctx=canvas.getContext('2d',{alpha:false})
 const gold='#ff0000',silver='#00ff00',gem='#0000ff',cut='#000000'
 const fill=(path,ink=gold)=>{
  ctx.fillStyle=ink;ctx.fill(new Path2D(path),'evenodd')
 }
 const seam=(path,w=2,ink=gold)=>{
  ctx.lineWidth=w;ctx.strokeStyle=ink;ctx.stroke(new Path2D(path))
 }
 const bead=(x,y,r,ink=gold)=>{
  ctx.fillStyle=ink;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()
 }
 const pair=draw=>{
  for(let k of [-1,1]){ctx.save();ctx.scale(k,1);draw();ctx.restore()}
 }
 const ring=(n,draw)=>{
  for(let i=0;i<n;i++){
   ctx.save();ctx.rotate(i*2*Math.PI/n);draw(i);ctx.restore()
  }
 }
 for(let j=0;j<7;j++){
  ctx.save()
  ctx.translate(dim*(j%4+.5),dim*(Math.floor(j/4)+.5))
  ctx.scale(dim/112,dim/112);ctx.lineJoin=ctx.lineCap='round'
  if(j===0){
   // Elephant, with mirrored ears and two contrasting ivory tusks.
   pair(()=>{
    fill('M 13 -18 C 26 -33 47 -32 45 -16 Q 44 -3 38 0 Q 40 20 22 17 Q 18 4 13 -18')
    seam('M 23 -18 Q 48 -34 38 -8 M 25 -14 Q 35 -20 33 -12 Q 25 -6 26 12',2,cut)
    fill('M 14 2 Q 18 20 32 25 Q 14 25 8 10',silver)
   })
   fill('M -19 -9 Q -25 -32 0 -34 Q 25 -32 19 -9 Q 17 5 9 11 C 5 23 8 40 -7 41 Q -21 42 -19 29 L -13 29 C -12 37 -4 36 -6 25 L -10 11 Q -18 2 -19 -9')
   pair(()=>{
    fill('M 6 -5 L 16 -8 Q 12 0 6 -5 M 10 4 L 14 0 L 16 4',cut)
    bead(12,-4.1,1.25,silver)
    seam('M 1 -10 Q 12 -17 19 -13 M 3 -15 Q 13 -21 17 -19',2,cut)
   })
   fill('M -15 -28 L -22 -41 L -8 -35 L 0 -48 L 8 -35 L 22 -41 L 15 -28 Q 0 -36 -15 -28')
   fill('M -5 -23 L 0 -31 L 5 -23 L 0 -14 Z',gem)
   bead(0,-23,1.5,silver)
   for(let y=3;y<23;y+=4)seam('M -4 '+y+' q 4 2 9 0',1.35,cut)
  }else if(j===1){
   // Rope and two crossed ends. Its eye stays open at distance.
   const noose='M -23 36 C -17 18 32 11 32 -12 C 31 -43 -27 -48 -32 -12 C -34 15 17 15 23 38'
   seam(noose,10);seam(noose,2.3,cut)
   pair(()=>{
    fill('M 19 29 L 13 43 L 22 40 L 32 45 L 28 29 L 22 22')
    seam('M 16 29 L 28 25',1.9,cut)
    for(let i=0;i<9;i++){
     const a=i*.27-.94
     ctx.save();ctx.translate(Math.cos(a)*31.6,-12+Math.sin(a)*24.66)
     ctx.rotate(a-.21)
     seam('M -4 -3 L 4 1',1.31,cut);ctx.restore()
    }
   })
   fill('M 0 -22 L 8 -9 L 0 4 L -8 -9 Z');bead(0,-9,4,gem)
   seam('M -10 9 L 10 22 M 10 9 L -10 22',5,silver)
  }else if(j===2){
   pair(()=>{
    fill('M 6 -17 C 16 -29 40 -13 43 -43 Q 54 -10 17 -6 Q 13 -5 9 2 M 16 2 Q 31 -5 42 1 Q 22 17 16 2')
    seam('M 16 -13 Q 37 -15 42 -27',1.9,cut)
   })
   fill('M 0 -24 Q 24 -23 22 -5 L 16 20 Q 24 38 0 42 Q -24 38 -16 20 L -22 -5 Q -24 -23 0 -24')
   pair(()=>{
    fill('M 6 1 L 18 4 Q 11 10 6 1 M 5 20 Q 16 16 14 25 Q 9 29 5 20',cut)
    seam('M 6 16 L 11 6',1.51,cut)
   })
   fill('M 0 -39 L 8 -21 L 0 -11 L -8 -21 Z',silver)
   fill('M 0 -15 L 4 -6 L 0 12 L -4 -6 Z',gem)
   seam('M -14 32 Q 0 38 14 32',1.8,cut)
  }else if(j===3){
   for(let i=-5;i<=5;i++){
    ctx.save();ctx.translate(0,15);ctx.rotate(i*.31)
    const reach=.77+.23*Math.cos(.32*i)
    ctx.scale(1,reach)
    fill('M 0 1 Q -15 -52 0 -63 Q 14 -52 0 1')
    bead(0,-47,4.8,gem);bead(0,-45,2.47,silver)
    seam('M 0 -40 L 0 1',1.1,cut);ctx.restore()
   }
   const crest='M 11 -26 Q 2 -39 -5 -28 C -13 -21 1 -5 -11 10 Q -20 27 0 36 Q 21 26 12 10 Q 0 -10 3 -19 L 14 -17 L 7 -22'
   seam(crest,5,cut);fill(crest,silver);bead(2,-25,2,gem)
   pair(()=>seam('M 3 32 Q 5 40 14 43',3))
  }else if(j===4){
   // Boar with swept ears.
   fill('M -41 -34 L -16 -29 L -18 -37 L 1 -33 L 2 -40 L 16 -31 L 34 -35 L 27 -24 L 43 -26 L 29 -6 L 20 5 L 12 32 Q -3 44 -19 32 L -26 3 L -36 -13 Z',silver)
   pair(()=>{
    fill('M 8 -9 L 26 -16 Q 23 -5 8 -9 M 2 -28 L 16 -24 L 2 -19 Z',cut)
    fill('M 6 19 Q 31 22 39 -5 Q 43 24 9 32 Z')
    bead(16,-9,1.7,gem)
    bead(7,24,3.1,cut)
   })
   seam('M -15 17 Q 0 7 15 17',2.1,cut)
  }else if(j===6){
   // Drona's golden water pot. The two wide handles and the empty
   // dark interior of the neck remain legible at the end of the avenue.
   pair(()=>{
     seam('M 13 -19 C 42 -32 47 6 26 15',5)
     fill('M 27 12 Q 46 8 42 -11 Q 50 13 35 19 L 24 26')
     fill('M 24 -25 L 32 -40 L 35 -26 L 29 -21')
   })
   fill('M -23 -17 Q -14 -24 -15 -30 L -23 -35 L -22 -40 L 22 -40 L 23 -35 L 15 -30 Q 14 -24 23 -17 Q 41 6 24 22 Q 18 29 10 31 L 19 35 L 21 41 L -21 41 L -19 35 L -10 31 Q -18 29 -24 22 Q -41 6 -23 -17')
   seam('M -18 -35 L 18 -35 M -13 -26 L 13 -26 M -16 35 L 16 35',2.5,cut)
   seam('M -25 -10 Q 0 -3 25 -10 M -25 13 Q 0 20 25 13',3.1,cut)
   seam('M -20 -16 Q 0 -11 20 -16',2.5,silver)
   for(let k=-2;k<=2;k++)bead(10*k,6-k*k*.86,3.2,k===0?gem:cut)
   bead(0,-1,6,cut);bead(0,-1,3.5,silver)
   fill('M -10 20 Q 0 29 14 19 Q 1 34 -10 20',cut)
  }else{
   ring(12,i=>{
    fill('M 0 -48 Q 15 -23 0 -16 Q -15 -23 0 -48')
    fill('M 0 -40 L 3 -28 L 0 -22 L -3 -28 Z',i%2?cut:gem)
   })
   bead(0,0,17);bead(0,0,13,cut);bead(0,0,8,silver);bead(0,0,4,gem)
  }
  ctx.restore()
 }
 const mask=new T.CanvasTexture(canvas)
 mask.name='Pataka • metal threads'
 mask.anisotropy=4;mask.flipY=false
 return mask
}

