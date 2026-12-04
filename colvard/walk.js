// Colvard Interiors: first-person walk through one floor (outside skin v18, breezeway v19, furnished office v20, doors of every floor v21, drone v22, North steps v23, 2026-11-30). Loaded with the page; three.js itself is fetched the first time the walk is opened.
// World units are metres: x east, z south, y up. One floor at a time is walkable; walls come from the room outlines with a gap cut at every door swing.
(function(){
  var CI=window.CI,D=CI.D,U=D.unit_m,FB=CI.FB,OX=FB[0],OY=FB[1];
  var DEM=window.COLVARD_DEM||null;
  var WH=2.8,DH=2.1,EYE=1.65,RAD=0.28,STOREY=4;
  // ground elevation in metres above sea level at a map position, bilinear in one of the stored grids
  function demGrid(g,mx,my){var fx=(mx-g.x0)/g.step,fy=(my-g.y0)/g.step;fx=fx<0?0:fx>g.nx-1.001?g.nx-1.001:fx;fy=fy<0?0:fy>g.ny-1.001?g.ny-1.001:fy;var i=fx|0,j=fy|0,u=fx-i,v=fy-j,z=g.z,k=j*g.nx+i;return g.base+g.q*(z[k]*(1-u)*(1-v)+z[k+1]*u*(1-v)+z[k+g.nx]*(1-u)*v+z[k+g.nx+1]*u*v);}
  var W={s:0,plats:[],surf:function(){return 0;},h:1.65,land:true,on:false,ready:false,loading:false,floor:null,keys:{},x:0,z:0,yaw:0,pitch:0,segs:[],rooms:[],people:[],last:0,raf:0};
  var box=document.getElementById('walk'),hud=document.getElementById('whud'),where=document.getElementById('wwhere'),mini=document.getElementById('wmini'),btn=document.getElementById('walkbtn');
  function M(q){return [(q[0]-OX)*U,(q[1]-OY)*U];}
  function css(n){return getComputedStyle(document.documentElement).getPropertyValue(n).trim();}
  function pip(p,P){var c=false;for(var i=0,j=P.length-1;i<P.length;j=i++){var a=P[i],b=P[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])c=!c;}return c;}
  function parea(P){var a=0;for(var i=0,j=P.length-1;i<P.length;j=i++)a+=(P[j][0]+P[i][0])*(P[j][1]-P[i][1]);return a/2;}
  function dseg(p,a,b){var dx=b[0]-a[0],dy=b[1]-a[1],t=((p[0]-a[0])*dx+(p[1]-a[1])*dy)/((dx*dx+dy*dy)||1);t=t<0?0:t>1?1:t;var ex=p[0]-a[0]-t*dx,ey=p[1]-a[1]-t*dy;return Math.sqrt(ex*ex+ey*ey);}
  function loadScript(src){return new Promise(function(res,rej){var s=document.createElement('script');s.src=src;s.onload=res;s.onerror=function(){rej(new Error('could not load '+src));};document.head.appendChild(s);});}

  // cut door gaps out of one wall edge; returns solid pieces [a,b] and gaps [a,b] as points
  function cut(a,b,ops){var dx=b[0]-a[0],dy=b[1]-a[1],L=Math.sqrt(dx*dx+dy*dy);if(L<0.02)return {solid:[],gaps:[]};var ux=dx/L,uy=dy/L,iv=[];
    for(var i=0;i<ops.length;i++){var o=ops[i],t1=(o[0]-a[0])*ux+(o[1]-a[1])*uy,t2=(o[2]-a[0])*ux+(o[3]-a[1])*uy,d1=Math.abs((o[0]-a[0])*uy-(o[1]-a[1])*ux),d2=Math.abs((o[2]-a[0])*uy-(o[3]-a[1])*ux);
      if(d1>0.45||d2>0.45)continue;var ol=Math.sqrt(Math.pow(o[2]-o[0],2)+Math.pow(o[3]-o[1],2));if(Math.abs(t2-t1)<0.85*ol)continue;var lo=Math.max(0,Math.min(t1,t2)-0.04),hi=Math.min(L,Math.max(t1,t2)+0.04);if(hi-lo<Math.min(0.6,0.7*ol))continue;iv.push([lo,hi]);}
    iv.sort(function(p,q){return p[0]-q[0];});var solid=[],gaps=[],cur=0;
    function P(t){return [a[0]+ux*t,a[1]+uy*t];}
    iv.forEach(function(g){if(g[1]<=cur)return;if(g[0]>cur+0.02)solid.push([P(cur),P(g[0])]);gaps.push([P(Math.max(cur,g[0])),P(g[1])]);cur=g[1];});
    if(cur<L-0.02)solid.push([P(cur),P(L)]);return {solid:solid,gaps:gaps};}

  function Geo(){this.p=[];this.c=[];this.i=[];}
  Geo.prototype.quad=function(a,b,y0,y1,col){var n=this.p.length/3;this.p.push(a[0],y0,a[1],b[0],y0,b[1],b[0],y1,b[1],a[0],y1,a[1]);for(var k=0;k<4;k++)this.c.push(col.r,col.g,col.b);this.i.push(n,n+1,n+2,n,n+2,n+3);};
  Geo.prototype.flat=function(P,y,col){var T=window.THREE,pts=P.map(function(q){return new T.Vector2(q[0],q[1]);});var f=T.ShapeUtils.triangulateShape(pts,[]),n=this.p.length/3;P.forEach(function(q){this.p.push(q[0],y,q[1]);this.c.push(col.r,col.g,col.b);},this);f.forEach(function(t){this.i.push(n+t[0],n+t[1],n+t[2]);},this);};
  Geo.prototype.strip=function(a,b,w,y,col){var dx=b[0]-a[0],dy=b[1]-a[1],L=Math.sqrt(dx*dx+dy*dy);if(L<0.05)return;var nx=-dy/L*w/2,ny=dx/L*w/2,n=this.p.length/3;this.p.push(a[0]+nx,y,a[1]+ny,b[0]+nx,y,b[1]+ny,b[0]-nx,y,b[1]-ny,a[0]-nx,y,a[1]-ny);for(var k=0;k<4;k++)this.c.push(col.r,col.g,col.b);this.i.push(n,n+1,n+2,n,n+2,n+3);};
  Geo.prototype.q4=function(a,ya,b,yb,c,yc,d,yd,col){var n=this.p.length/3;this.p.push(a[0],ya,a[1],b[0],yb,b[1],c[0],yc,c[1],d[0],yd,d[1]);for(var k=0;k<4;k++)this.c.push(col.r,col.g,col.b);this.i.push(n,n+1,n+2,n,n+2,n+3);};
  Geo.prototype.mesh=function(mat){var T=window.THREE,g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));g.setAttribute('color',new T.Float32BufferAttribute(this.c,3));g.setIndex(this.i);g.computeVertexNormals();return new T.Mesh(g,mat);};
  // textured walls for the outside skin: positions and texture coordinates, one mesh per material
  function TG(){this.p=[];this.u=[];this.i=[];}
  TG.prototype.quad=function(a,b,y0,y1,u0,u1,v0,v1){var n=this.p.length/3;this.p.push(a[0],y0,a[1],b[0],y0,b[1],b[0],y1,b[1],a[0],y1,a[1]);this.u.push(u0,v0,u1,v0,u1,v1,u0,v1);this.i.push(n,n+1,n+2,n,n+2,n+3);};
  TG.prototype.floor=function(x0,z0,x1,z1,y,sc){var n=this.p.length/3;this.p.push(x0,y,z0,x1,y,z0,x1,y,z1,x0,y,z1);this.u.push(x0/sc,z0/sc,x1/sc,z0/sc,x1/sc,z1/sc,x0/sc,z1/sc);this.i.push(n,n+1,n+2,n,n+2,n+3);};
  TG.prototype.mesh=function(mat){var T=window.THREE,g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));g.setAttribute('uv',new T.Float32BufferAttribute(this.u,2));g.setIndex(this.i);g.computeVertexNormals();return new T.Mesh(g,mat);};
  // drawn textures, made once: glazed tile (four 20 cm tiles each way), curtain-wall glass (two bays by six rows), the two flags
  function skinTex(){if(W.tx)return W.tx;var T=window.THREE,sd=11,rnd=function(){sd=(sd*16807)%2147483647;return sd/2147483647;};
    var mk=function(w,h,fn,rep){var c=document.createElement('canvas');c.width=w;c.height=h;fn(c.getContext('2d'),w,h);var t=new T.CanvasTexture(c);if(rep!==false){t.wrapS=t.wrapT=T.RepeatWrapping;}t.anisotropy=Math.min(8,W.renderer.capabilities.getMaxAnisotropy());return t;};
    var tile=function(base,grout,jit){return mk(256,256,function(x,w,h){x.fillStyle=grout;x.fillRect(0,0,w,h);for(var i=0;i<4;i++)for(var j=0;j<4;j++){var d=(rnd()-0.5)*jit;x.fillStyle='rgb('+Math.round(base[0]+d)+','+Math.round(base[1]+d*0.8)+','+Math.round(base[2]+d*0.6)+')';x.fillRect(i*64+2,j*64+2,60,60);}});};
    var glass=function(top,bot,mul,blind){return mk(512,512,function(x,w,h){var g=x.createLinearGradient(0,0,0,h),i,j,cw=w/2,rh=h/6;g.addColorStop(0,top);g.addColorStop(0.5,bot);g.addColorStop(1,top);x.fillStyle=g;x.fillRect(0,0,w,h);
      x.globalAlpha=0.1;x.fillStyle='#ffffff';for(i=0;i<5;i++){x.beginPath();x.ellipse(rnd()*w,rnd()*h,110+rnd()*120,9+rnd()*14,-0.25,0,6.3);x.fill();}
      for(i=0;i<2;i++)for(j=0;j<6;j++){var r=rnd();if(r<0.13){x.globalAlpha=0.38;x.fillStyle=blind;x.fillRect(i*cw,j*rh,cw,rh);}else if(r<0.3){x.globalAlpha=0.13;x.fillStyle='#000000';x.fillRect(i*cw,j*rh,cw,rh);}}
      x.globalAlpha=1;x.fillStyle=mul;for(i=0;i<=2;i++)x.fillRect(i*cw-4,0,8,h);for(j=0;j<=6;j++)x.fillRect(0,j*rh-3,w,6);});};
    var tx={O:tile([222,158,108],'#ecd6b8',22),W:tile([250,249,244],'#dedcd4',6),G:glass('#3466ad','#6f9bd4','#c8cdd1','#c9d3de'),G2:glass('#4a6676','#86a1ad','#c8cdd1','#c3ccd0')};
    tx.us=mk(256,136,function(x,w,h){for(var i=0;i<13;i++){x.fillStyle=i%2?'#ffffff':'#b22234';x.fillRect(0,i*h/13,w,h/13+0.5);}x.fillStyle='#3c3b6e';x.fillRect(0,0,w*0.4,h*7/13);x.fillStyle='#ffffff';for(var r=0;r<9;r++)for(var c=0;c<(r%2?5:6);c++){x.beginPath();x.arc(w*0.4*((c+0.5+(r%2?0.5:0))/6),h*7/13*((r+0.5)/9),1.9,0,6.3);x.fill();}},false);
    tx.nc=mk(256,160,function(x,w,h){x.fillStyle='#bf0a30';x.fillRect(0,0,w,h/2);x.fillStyle='#ffffff';x.fillRect(0,h/2,w,h/2);x.fillStyle='#00205b';x.fillRect(0,0,w*0.36,h);var cx=w*0.18,cy=h/2;x.fillStyle='#ffffff';x.beginPath();for(var k=0;k<10;k++){var rr=k%2?8:20,an=-Math.PI/2+k*Math.PI/5;x.lineTo(cx+Math.cos(an)*rr,cy+Math.sin(an)*rr);}x.closePath();x.fill();x.fillStyle='#e8b923';x.font='700 26px Georgia, serif';x.textAlign='center';x.textBaseline='middle';x.fillText('N',cx-30,cy);x.fillText('C',cx+30,cy);},false);
    tx.mO=new T.MeshLambertMaterial({map:tx.O,side:T.DoubleSide,emissive:0x1a120c});tx.mW=new T.MeshLambertMaterial({map:tx.W,side:T.DoubleSide,emissive:0x2a2a28});tx.mG=new T.MeshPhongMaterial({map:tx.G,side:T.DoubleSide,shininess:70,specular:0x4a5866});tx.mG2=new T.MeshPhongMaterial({map:tx.G2,side:T.DoubleSide,shininess:70,specular:0x4a5866});
    tx.mu=mk(512,256,function(x,w,h){var pal=['#f5e03a','#f5e03a','#58b947','#8fd0e8','#f5a13a','#3fb7ae','#f3b6c8','#9a8fd0'];x.fillStyle='#b9b6ac';x.fillRect(0,0,w,h);for(var i=0;i<46;i++){x.fillStyle=pal[Math.floor(rnd()*pal.length)];x.beginPath();var cx=rnd()*w,cy=rnd()*h,rx=30+rnd()*90,ry=14+rnd()*46,an=rnd()*3.14;[0,w,-w].forEach(function(ox){x.save();x.translate(cx+ox,cy);x.rotate(an);x.beginPath();x.ellipse(0,0,rx,ry,0,0,6.3);x.fill();x.restore();});}});
    W.tx=tx;return tx;}
  // drawn textures for the furnished office, made once. All are stand-ins: no photograph, artwork, diploma text or logo is copied.
  function officeTex(){if(W.otx)return W.otx;var T=window.THREE,sd=5,rnd=function(){sd=(sd*16807)%2147483647;return sd/2147483647;},o={};
    var mk=function(w,h,fn,rep){var c=document.createElement('canvas');c.width=w;c.height=h;fn(c.getContext('2d'),w,h);var t=new T.CanvasTexture(c);if(rep)t.wrapS=t.wrapT=T.RepeatWrapping;return t;};
    o.carpet=mk(256,256,function(x,w,h){x.fillStyle='#7c838c';x.fillRect(0,0,w,h);for(var i=0;i<900;i++){x.fillStyle=['#959ca6','#666d77','#a7adb5','#5b626c'][i%4];var L=10+rnd()*26;if(rnd()<0.5)x.fillRect(rnd()*w,rnd()*h,L,3);else x.fillRect(rnd()*w,rnd()*h,3,L);}},true);
    var books=function(rows,objs){return mk(256,512,function(x,w,h){x.fillStyle='#2a1412';x.fillRect(0,0,w,h);var rh=h/rows,pal=['#b3262b','#1f3f73','#2f6f4f','#d9c24a','#e8e4d8','#7a2f6a','#c9692c','#3a3a3a','#4f86a8','#8a1f1f'];for(var r=0;r<rows;r++){var y0=r*rh+8,bh=rh-22,xx=6;x.fillStyle='#4d2622';x.fillRect(0,(r+1)*rh-10,w,10);
      if(objs&&r<objs){for(var k=0;k<4;k++){x.fillStyle=['#d8d4c8','#b8923f','#6f8fb5','#c9b28a'][k];x.fillRect(14+k*60,y0+bh*0.35,40,bh*0.65);}continue;}
      while(xx<w-12){var bw=8+rnd()*14,hh=bh*(0.72+rnd()*0.28);x.fillStyle=pal[Math.floor(rnd()*pal.length)];x.fillRect(xx,y0+bh-hh,bw,hh);xx+=bw+1;if(rnd()<0.06)xx+=14;}}});};
    o.books=books(5,2);o.books2=books(5,1);o.books3=books(3,0);
    o.win=mk(256,512,function(x,w,h){var g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,'#dfeaf0');g.addColorStop(0.45,'#eef1ee');g.addColorStop(1,'#cfd0cb');x.fillStyle=g;x.fillRect(0,0,w,h);x.fillStyle='#b7b4aa';x.fillRect(0,h*0.5,w*0.62,h*0.3);x.fillStyle='#f1f0ea';x.fillRect(w*0.62,h*0.12,w*0.38,h*0.88);x.strokeStyle='#d8d6cf';for(var i=0;i<12;i++){x.strokeRect(w*0.62,h*0.12+i*36,w*0.38,36);}
      x.fillStyle='rgba(255,255,255,.72)';x.fillRect(0,h*0.44,w,h*0.13);x.fillStyle='#c3c8cb';x.fillRect(0,0,w,10);x.fillRect(0,h-10,w,10);x.fillRect(0,0,10,h);x.fillRect(w-10,0,10,h);x.fillRect(0,h*0.2-5,w,10);});
    var scr=function(a,b){return mk(256,144,function(x,w,h){var g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,a);g.addColorStop(1,b);x.fillStyle=g;x.fillRect(0,0,w,h);x.fillStyle='rgba(255,255,255,.55)';for(var i=0;i<7;i++)x.fillRect(20+rnd()*190,20+rnd()*100,30+rnd()*40,10);});};
    o.screen=scr('#6fb3e6','#2d86b8');o.screen2=scr('#f4f6f9','#dfe6ee');
    o.flags=mk(512,256,function(x,w,h){var cw=w/11,ch=h/5,pal=['#1f3f8f','#1f3f8f','#1f3f8f','#b3262b','#f0c419','#e8e4d8','#2a7fb8','#c9692c'];for(var r=0;r<5;r++)for(var c=0;c<11;c++){if(c<r*1.6-0.5||c>10-r*0.6){continue;}x.fillStyle=pal[Math.floor(rnd()*pal.length)];x.fillRect(c*cw+2,r*ch+2,cw-4,ch-4);x.fillStyle=rnd()<0.6?'#e8c34a':'#ffffff';x.beginPath();x.arc(c*cw+cw/2,r*ch+ch/2,ch*0.2,0,6.3);x.fill();}});
    o.doc=mk(128,160,function(x,w,h){x.fillStyle='#f5f0df';x.fillRect(0,0,w,h);x.fillStyle='#55504a';x.fillRect(22,22,w-44,7);for(var i=0;i<7;i++)x.fillRect(18+(i%2)*8,44+i*13,w-36-(i%3)*14,3);x.fillStyle='#b8923f';x.beginPath();x.arc(w/2,h-26,10,0,6.3);x.fill();});
    o.poster=mk(256,180,function(x,w,h){x.fillStyle='#f3efe4';x.fillRect(0,0,w,h);x.fillStyle='#2a2f2a';x.fillRect(12,12,w-24,h-52);x.fillStyle='#3d6b3d';x.beginPath();x.ellipse(w/2,h/2-12,70,34,0,0,6.3);x.fill();x.fillStyle='#e9e6dc';x.fillRect(w/2-34,h/2-26,68,30);x.fillStyle='#55504a';x.fillRect(70,h-30,w-140,6);});
    o.art=mk(128,96,function(x,w,h){x.fillStyle='#f3efe4';x.fillRect(0,0,w,h);x.fillStyle='#2a2a2a';x.fillRect(30,24,50,40);x.fillStyle='#e2b93b';x.fillRect(64,18,40,26);});
    o.art2=mk(128,160,function(x,w,h){x.fillStyle='#22242a';x.fillRect(0,0,w,h);x.fillStyle='#b3262b';x.fillRect(8,8,44,22);x.fillStyle='#8f949b';x.fillRect(20,50,88,90);});
    o.hours=mk(256,360,function(x,w,h){x.fillStyle='#17181a';x.fillRect(0,0,w,h);x.fillStyle='#f6f5f1';x.fillRect(12,12,w-24,h-24);x.fillStyle='#4f6b57';x.fillRect(22,22,w-44,84);x.fillStyle='#ffffff';x.textAlign='center';x.font='700 26px Arial, sans-serif';x.fillText('OFFICE HOURS',w/2,62);x.fillStyle='#c9b77a';x.font='700 13px Arial, sans-serif';x.fillText('FALL 2026',w/2,88);
      x.fillStyle='#c9c6bb';[[60,134,136,12],[78,180,100,6],[52,200,152,12],[98,240,60,6],[52,260,152,12],[70,298,116,5]].forEach(function(b){x.fillRect(b[0],b[1],b[2],b[3]);});x.fillStyle='#2f5d47';x.fillRect(22,h-40,w-44,8);});
    W.otx=o;return o;}
  // a green ground sign with the building's name. The university mark on the real signs is left off.
  function signTex(name,addr){var T=window.THREE,c=document.createElement('canvas');c.width=256;c.height=200;var x=c.getContext('2d');x.fillStyle='#12432f';x.fillRect(0,0,256,200);x.fillStyle='#f4f3ee';x.fillRect(0,0,256,44);x.fillStyle='#0b6b47';x.fillRect(0,40,256,6);x.fillStyle='#ffffff';x.textAlign='center';x.textBaseline='middle';x.font='600 31px Georgia, serif';x.fillText(name,128,addr?104:118);if(addr){x.font='400 17px Georgia, serif';x.fillText(addr,128,146);}return new T.CanvasTexture(c);}

  function label(text){var T=window.THREE,c=document.createElement('canvas');c.width=256;c.height=96;var x=c.getContext('2d');x.fillStyle='rgba(255,255,255,.92)';x.fillRect(0,0,256,96);x.strokeStyle='#005035';x.lineWidth=6;x.strokeRect(3,3,250,90);x.fillStyle='#10201a';x.font='700 58px Archivo, Arial, sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(text,128,50);
    var s=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(c),depthTest:true}));s.scale.set(1.5,0.56,1);return s;}

  function clean(P){P=P.slice();while(P.length>3&&Math.abs(P[0][0]-P[P.length-1][0])<1e-6&&Math.abs(P[0][1]-P[P.length-1][1])<1e-6)P.pop();return P;}
  function bigLabel(text,strong){var T=window.THREE,c=document.createElement('canvas');c.width=640;c.height=120;var x=c.getContext('2d');x.fillStyle=strong?'rgba(0,80,53,.94)':'rgba(255,255,255,.9)';x.fillRect(0,0,640,120);x.fillStyle=strong?'#ffffff':'#1c2622';x.font='700 '+(text.length>24?44:58)+'px Archivo, Arial, sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(text,320,62);var s=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(c),depthTest:true}));s.scale.set(strong?26:20,strong?4.9:3.75,1);return s;}
  function build(level){var T=window.THREE,f=D.floors.filter(function(x){return x.level===level;})[0];W.floor=f;
    if(W.world){W.scene.remove(W.world);W.world.traverse(function(o){if(o.geometry)o.geometry.dispose();});}
    var G=new T.Group();W.world=G;W.scene.add(G);
    var out=f.outline.map(M),ops=f.dops.map(function(o){var h=M([o[0],o[1]]),e=M([o[2],o[3]]);return [h[0],h[1],e[0],e[1]];});
    // rooms the swing arcs leave with no way in: fall back to the door leaf drawn on the plan (a short line or thin box touching the wall)
    (function(){var ink=f.doors.map(function(l){return l.map(M);}),pts=[];ink.forEach(function(l,li){l.forEach(function(q){pts.push([q[0],q[1],li]);});});W.fixed=0;
      f.rooms.forEach(function(r){if(r.c==='corr'||r.c==='elev')return;var P=r.p.map(M),n=0,i;for(i=0;i<P.length;i++)n+=cut(P[i],P[(i+1)%P.length],ops).gaps.length;if(n)return;var best=null;
        ink.forEach(function(l,li){var A=null,B=null,len=0,x,y;for(x=0;x<l.length;x++)for(y=x+1;y<l.length;y++){var d=Math.sqrt(Math.pow(l[x][0]-l[y][0],2)+Math.pow(l[x][1]-l[y][1],2));if(d>len){len=d;A=l[x];B=l[y];}}if(len<0.65||len>1.25)return;
          for(var e=0;e<P.length;e++){var a=P[e],b=P[(e+1)%P.length],dx=b[0]-a[0],dy=b[1]-a[1],L=Math.sqrt(dx*dx+dy*dy);if(L<len)continue;var ux=dx/L,uy=dy/L,dA=dseg(A,a,b),dB=dseg(B,a,b);
            var prj=function(q){var t=(q[0]-a[0])*ux+(q[1]-a[1])*uy;return t;},at=function(t){return [a[0]+ux*t,a[1]+uy*t];};
            if(dA<0.25&&dB<0.25){var c1={s:dA+dB,o:[at(prj(A)),at(prj(B))]};if(!best||c1.s<best.s)best=c1;continue;}
            if(Math.min(dA,dB)>0.2||Math.max(dA,dB)<0.6*len)continue;var th=prj(dA<dB?A:B);if(th<-0.05||th>L+0.05)continue;
            [1,-1].forEach(function(sg){var te=th+sg*len;if(te<-0.05||te>L+0.05)return;var E=at(te),near=9;pts.forEach(function(q){if(q[2]===li)return;var d=Math.abs(q[0]-E[0])+Math.abs(q[1]-E[1]);if(d<near)near=d;});if(near>0.4)return;var c2={s:Math.min(dA,dB)+near,o:[at(th),E]};if(!best||c2.s<best.s)best=c2;});}});
        if(best){ops.push([best.o[0][0],best.o[0][1],best.o[1][0],best.o[1][1]]);W.fixed++;}});})();
    var C=function(n){return new T.Color(css(n));};
    var cWall=new T.Color('#f1efe8'),cExt=new T.Color('#cdc8bd'),cUp=new T.Color('#a37f61'),cLint=new T.Color('#e2ded3'),cCeil=new T.Color('#fbfaf6'),cRoof=new T.Color('#6f6b63');
    var walls=new Geo(),floors=new Geo(),tiles=new Geo(),shell=new Geo(),edges=[];W.segs=[];W.rooms=[];W.gaps=[];
    var cBase=new T.Color('#6f6a5e'),cFrame=new T.Color('#5a3d28'),BASE=0.12,FR=0.09;
    function nrm(a,b){var dx=b[0]-a[0],dy=b[1]-a[1],L=Math.sqrt(dx*dx+dy*dy)||1;return [-dy/L,dx/L,dx/L,dy/L];}
    // a solid run of wall: dark skirting, then the wall, with a drawn edge at each end and along the top
    function wallRun(g,s,col,top,bot){bot=bot||0;g.quad(s[0],s[1],bot,bot+BASE,cBase);g.quad(s[0],s[1],bot+BASE,top,col);edges.push(s[0][0],0,s[0][1],s[0][0],top,s[0][1],s[1][0],0,s[1][1],s[1][0],top,s[1][1],s[0][0],top-0.01,s[0][1],s[1][0],top-0.01,s[1][1],s[0][0],BASE,s[0][1],s[1][0],BASE,s[1][1]);}
    // a doorway: wall above the head, a brown frame across the head and a post each side that also closes the gap between the two wall faces
    function doorway(g,s,col,top,y0){y0=y0||0;var n=nrm(s[0],s[1]),hd=y0+DH;if(y0>0)g.quad(s[0],s[1],0,y0,col);if(top>hd+FR)g.quad(s[0],s[1],hd+FR,top,col);g.quad(s[0],s[1],hd,hd+FR,cFrame);[s[0],s[1]].forEach(function(q,i){var d=i?-1:1,a=[q[0]+n[0]*0.11,q[1]+n[1]*0.11],b=[q[0]-n[0]*0.11,q[1]-n[1]*0.11],a2=[a[0]+n[2]*FR*d,a[1]+n[3]*FR*d],b2=[b[0]+n[2]*FR*d,b[1]+n[3]*FR*d];g.quad(a,b,y0,hd+FR,cFrame);g.quad(a,a2,y0,hd+FR,cFrame);g.quad(b,b2,y0,hd+FR,cFrame);});
      var a=[s[0][0]+n[0]*0.11,s[0][1]+n[1]*0.11],b=[s[1][0]+n[0]*0.11,s[1][1]+n[1]*0.11],c=[s[1][0]-n[0]*0.11,s[1][1]-n[1]*0.11],d2=[s[0][0]-n[0]*0.11,s[0][1]-n[1]*0.11];g.q4(a,hd,b,hd,c,hd,d2,hd,cFrame);}
    // floor slab, then one tile per room (large first so small rooms sit on top)
    var CAT={class:'--teach',clab:'--teach',csvc:'--teach',rlab:'--rlab',study:'--study',general:'--gen',corr:'--corr',stair:'--stair',elev:'--elev',rest:'--rest',service:'--svc',office:'--office',blank:'--svc'};
    var light={'--teach':'#f0e8c9','--rlab':'#dde3ef','--study':'#e8e1ef','--gen':'#ebe6da','--corr':'#f3f1ea','--stair':'#c9d2d9','--elev':'#aeb9c3','--rest':'#dbe7ea','--svc':'#e4e2d9','--office':'#d9d6cc'};
    W.plats=[];W.turned=0;
    // stair flights exactly where the plan draws the treads: lines of about a stair's width, evenly spaced, grouped into runs
    var flights=[],ENT=[];(function(){var tr=[];f.stairs.forEach(function(l){for(var i=1;i<l.length;i++){var a=M(l[i-1]),b=M(l[i]),dx=Math.abs(b[0]-a[0]),dz=Math.abs(b[1]-a[1]),L=Math.sqrt(dx*dx+dz*dz);if(L<0.75||L>1.6)continue;if(dx>0.12&&dz>0.12)continue;var v=dz>dx;tr.push({v:v,run:v?(a[0]+b[0])/2:(a[1]+b[1])/2,lo:v?Math.min(a[1],b[1]):Math.min(a[0],b[0]),hi:v?Math.max(a[1],b[1]):Math.max(a[0],b[0])});}});
      var lanes={};tr.forEach(function(t){var k=(t.v?'v':'h')+Math.round(t.lo/0.35)+'_'+Math.round(t.hi/0.35);(lanes[k]=lanes[k]||[]).push(t);});
      Object.keys(lanes).forEach(function(k){var L=lanes[k].sort(function(p,q){return p.run-q.run;}),cur=[L[0]];for(var i=1;i<=L.length;i++){if(i<L.length&&L[i].run-L[i-1].run<0.5){if(L[i].run-L[i-1].run>0.05)cur.push(L[i]);continue;}if(cur.length>=4)flights.push(cur);if(i<L.length)cur=[L[i]];}});
      var dm=ops.map(function(o){return [(o[0]+o[2])/2,(o[1]+o[3])/2];});
      flights.forEach(function(F){var t0=F[0],t1=F[F.length-1],mid=(t0.lo+t0.hi)/2,e0=t0.v?[t0.run,mid]:[mid,t0.run],e1=t0.v?[t1.run,mid]:[mid,t1.run],d0=1e9,d1=1e9;dm.forEach(function(q){d0=Math.min(d0,Math.hypot(q[0]-e0[0],q[1]-e0[1]));d1=Math.min(d1,Math.hypot(q[0]-e1[0],q[1]-e1[1]));});F.rev=d1<d0;F.v=t0.v;F.r0=t0.run;F.r1=t1.run;F.lo=t0.lo;F.hi=t0.hi;F.base=0;F.c=[(e0[0]+e1[0])/2,(e0[1]+e1[1])/2];});
      // a split-level entry: an outside door that opens into a stairwell where two flights start side by side, one down to this floor and one up to the next.
      // The door and the short hall inside it sit half a storey above this floor.
      var stairRooms=f.rooms.filter(function(r){return r.c==='stair';}).map(function(r){return r.p.map(M);}),eg=[];f.r1.concat(f.r2).forEach(function(l){l.forEach(function(q){eg.push(M(q));});});
      stairRooms.forEach(function(P){var bb=[1e9,1e9,-1e9,-1e9];P.forEach(function(q){if(q[0]<bb[0])bb[0]=q[0];if(q[1]<bb[1])bb[1]=q[1];if(q[0]>bb[2])bb[2]=q[0];if(q[1]>bb[3])bb[3]=q[1];});
        var mine=flights.filter(function(F){return pip(F.c,P);}),pair=null;mine.forEach(function(F){mine.forEach(function(H){if(pair||H===F||H.v!==F.v)return;var side=Math.abs(H.lo-F.hi)<0.6||Math.abs(F.lo-H.hi)<0.6,over=Math.min(F.r1,H.r1)-Math.max(F.r0,H.r0);if(side&&over>0.6)pair=[F,H];});});if(!pair)return;
        var door=null;ops.forEach(function(o){var m=[(o[0]+o[2])/2,(o[1]+o[3])/2],dmin=1e9;for(var e=0;e<out.length;e++){var d=dseg(m,out[e],out[(e+1)%out.length]);if(d<dmin)dmin=d;}if(dmin>0.6)return;var vv=pair[0].v,cc=vv?m[1]:m[0];if(cc<(vv?bb[1]:bb[0])+0.1||cc>(vv?bb[3]:bb[2])-0.1)return;var near=false;for(e=0;e<P.length;e++)if(dseg(m,P[e],P[(e+1)%P.length])<1.2)near=true;if(near&&(!door||Math.hypot(m[0]-pair[0].c[0],m[1]-pair[0].c[1])<Math.hypot(door[0]-pair[0].c[0],door[1]-pair[0].c[1])))door=m;});if(!door)return;
        var F=pair[0],H=pair[1],v=F.v,r0=Math.min(F.r0,H.r0),r1=Math.max(F.r1,H.r1),dr=v?door[0]:door[1],nearEnd=Math.abs(dr-r0)<Math.abs(dr-r1)?r0:r1,farEnd=nearEnd===r0?r1:r0;if(Math.abs(dr-nearEnd)<1.2)return;
        var cnt=function(L){var n=0;eg.forEach(function(q){var run=v?q[0]:q[1],c=v?q[1]:q[0];if(run>Math.min(r0,r1)&&run<Math.max(r0,r1)&&c>L.lo-0.1&&c<L.hi+0.1)n++;});return n;},dn=H.length!==F.length?(H.length>F.length?H:F):(cnt(H)>cnt(F)?H:F),up=dn===F?H:F,lvl=-Math.min(2.2,(dn.length+1)*0.17),wl=DEM?DEM.wingLevels[f.wing]:[level],wi=wl.indexOf(level),yTop=(DEM&&wi>=0&&wi<wl.length-1)?DEM.levels[wl[wi+1]]-DEM.levels[level]:lvl+2.5;
        dn.ent=up.ent=true;ENT.push({P:P,bb:bb,v:v,door:door,near:nearEnd,far:farEnd,dn:dn,up:up,lvl:lvl,yTop:yTop,top:yTop+2.6,low:[]});});
      flights.forEach(function(F){flights.forEach(function(H){if(H===F||H.v!==F.v||H.base||F.base||H.ent||F.ent)return;var side=Math.abs(H.lo-F.hi)<0.5||Math.abs(F.lo-H.hi)<0.5,over=Math.min(F.r1,H.r1)-Math.max(F.r0,H.r0);if(side&&over>1){H.base=F.length*0.17;H.rev=!F.rev;}});});})();
    function entOf(P){for(var i=0;i<ENT.length;i++)if(ENT[i].P.length===P.length&&Math.abs(ENT[i].P[0][0]-P[0][0])<1e-6&&Math.abs(ENT[i].P[0][1]-P[0][1])<1e-6)return ENT[i];return null;}
    function entDoor(s){var m=[(s[0][0]+s[1][0])/2,(s[0][1]+s[1][1])/2];for(var i=0;i<ENT.length;i++)if(Math.hypot(m[0]-ENT[i].door[0],m[1]-ENT[i].door[1])<2.2)return ENT[i];return null;}
    // a door drawn open can be read along the wrong wall. Beside an entry stairwell, a door that came out lying on the outside wall is turned back onto the stairwell's own wall when it fits there:
    // the entry's double door is the only way in from outside at that corner.
    ENT.forEach(function(E){ops.forEach(function(o,k){var m=[(o[0]+o[2])/2,(o[1]+o[3])/2];if(Math.abs((E.v?m[0]:m[1])-(E.v?E.door[0]:E.door[1]))<0.3&&Math.hypot(m[0]-E.door[0],m[1]-E.door[1])<2.2)return;var dmin=1e9,e;for(e=0;e<out.length;e++)dmin=Math.min(dmin,dseg(m,out[e],out[(e+1)%out.length]));if(dmin>0.6)return;var dp=1e9;for(e=0;e<E.P.length;e++)dp=Math.min(dp,dseg([o[0],o[1]],E.P[e],E.P[(e+1)%E.P.length]));if(dp>0.9)return;
        var dx=o[2]-o[0],dz=o[3]-o[1],best=null;[[-dz,dx],[dz,-dx]].forEach(function(r){var e2=[o[0]+r[0],o[1]+r[1]],m2=[(o[0]+e2[0])/2,(o[1]+e2[1])/2];for(var e=0;e<E.P.length;e++){var a=E.P[e],b=E.P[(e+1)%E.P.length],d1=dseg([o[0],o[1]],a,b),d2=dseg(e2,a,b);if(d1<0.45&&d2<0.45&&(!best||d1+d2<best.d))best={d:d1+d2,e:e2};}});
        if(best){ops[k]=[o[0],o[1],best.e[0],best.e[1]];W.turned=(W.turned||0)+1;}});});
    // rooms on the entry hall's level: those reached from the hall through doors without climbing the steps (the corner suite)
    var RP=f.rooms.map(function(r){return r.p.map(M);}),dpoly=function(p,P){var m=1e9;for(var i=0;i<P.length;i++){var d=dseg(p,P[i],P[(i+1)%P.length]);if(d<m)m=d;}return m;},LOWP=[];
    ENT.forEach(function(E){var v=E.v,hallSide=function(m){var r=v?m[0]:m[1],d=v?E.door[0]:E.door[1];return (r-E.near)*(d-E.near)>0;},dm=ops.map(function(o){return [(o[0]+o[2])/2,(o[1]+o[3])/2];}),isStair=function(i){return f.rooms[i].c==='stair';},q=[],seen={};
      dm.forEach(function(m){if(dpoly(m,E.P)>0.6||!hallSide(m))return;RP.forEach(function(P,i){if(isStair(i)||seen[i]||dpoly(m,P)>0.6)return;var c=f.rooms[i].c;if(c==='corr'||c==='blank')return;seen[i]=1;q.push(i);});});
      while(q.length&&E.low.length<14){var i=q.shift();E.low.push(RP[i]);LOWP.push({P:RP[i],L:E.lvl});dm.forEach(function(m){if(dpoly(m,RP[i])>0.6)return;RP.forEach(function(P,j){if(isStair(j)||seen[j]||dpoly(m,P)>0.6)return;var c=f.rooms[j].c;if(c==='corr'||c==='blank')return;seen[j]=1;q.push(j);});});}});
    function lowOf(P){for(var i=0;i<LOWP.length;i++)if(LOWP[i].P.length===P.length&&Math.abs(LOWP[i].P[0][0]-P[0][0])<1e-6&&Math.abs(LOWP[i].P[0][1]-P[0][1])<1e-6)return LOWP[i].L;return 0;}
    // the floor slab, with openings where the entry stairwell and the lower rooms are
    (function(){var holes=ENT.map(function(E){return clean(E.P);}).concat(LOWP.map(function(o){return clean(o.P);})),C=clean(out),all=C.concat.apply(C,holes),fc=T.ShapeUtils.triangulateShape(C.map(function(q){return new T.Vector2(q[0],q[1]);}),holes.map(function(h2){return h2.map(function(q){return new T.Vector2(q[0],q[1]);});})),n=floors.p.length/3,col=new T.Color('#e9e6dc');all.forEach(function(q){floors.p.push(q[0],0.01,q[1]);floors.c.push(col.r,col.g,col.b);});fc.forEach(function(t){floors.i.push(n+t[0],n+t[1],n+t[2]);});})();
    var rs=f.rooms.map(function(r){return {r:r,P:r.p.map(M)};}).sort(function(a,b){return Math.abs(parea(b.P))-Math.abs(parea(a.P));});
    W.sched=[];var seen={};
    rs.forEach(function(o,k){var r=o.r,P=o.P,y=0.012;W.rooms.push(o);o.gaps=0;
      if(r.s){var g1=new Geo();g1.flat(P,y,new T.Color('#ffffff'));var mat=new T.MeshLambertMaterial({color:0xe6ece7,side:T.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});var m=g1.mesh(mat);m.material.vertexColors=false;m.renderOrder=2;G.add(m);
        // seats: desks in rows facing the front of the room, one figure per enrolled student, and a teacher at the front. Figures have a torso, head, arms and legs; about half have a mullet and moustache and half a ponytail. Hair, clothes and layout are invented for the picture.
        var bb=[1e9,1e9,-1e9,-1e9];P.forEach(function(q){if(q[0]<bb[0])bb[0]=q[0];if(q[1]<bb[1])bb[1]=q[1];if(q[0]>bb[2])bb[2]=q[0];if(q[1]>bb[3])bb[3]=q[1];});
        var cap=(CI.BYROOM[r.n]||[[0,0,0,0,40]])[0][4],seed=7+k*13,rnd=function(){seed=(seed*16807)%2147483647;return seed/2147483647;};
        var alongX=(bb[2]-bb[0])>=(bb[3]-bb[1]),yaw=alongX?Math.PI/2:0,Dp=alongX?bb[2]-bb[0]:bb[3]-bb[1],Wd=alongX?bb[3]-bb[1]:bb[2]-bb[0],spots=[];
        var PT=function(d,a){return alongX?[bb[0]+d,bb[1]+a]:[bb[0]+a,bb[1]+d];},okS=function(q){if(!pip(q,P))return false;for(var e=0;e<P.length;e++)if(dseg(q,P[e],P[(e+1)%P.length])<0.4)return false;return true;};
        var perRow=Math.max(1,Math.floor((Wd-1.1)/.95)+1),rowsN=Math.ceil(cap/perRow),spread=Math.max(1.2,Math.min(1.9,(Dp-3.4)/Math.max(1,rowsN)));
        [[spread,.95],[1.2,.9],[1.05,.8],[.9,.7],[.8,.62]].some(function(sp){spots=[];for(var d=2.4;d<Dp-.5&&spots.length<cap;d+=sp[0])for(var a2=.6;a2<Wd-.5&&spots.length<cap;a2+=sp[1]){var q=PT(d,a2);if(okS(q))spots.push(q);}return spots.length>=cap;});
        var SHc=[0x0b6b48,0xb3a369,0xf2f2ee,0x3a5f8f,0x8a8f96,0x7a2f3a,0x2d2d33],HAIRc=[0x2b1d14,0x5a3b22,0x9a7a45,0x141414,0xb8502a],SKINc=[0xe2b996,0xc99a73,0x9a6b4a,0x6d4a34,0xf0cdb0],JEANc=[0x2f4366,0x3b3b40,0x6b5a45,0x1f2a3a],pk=function(A){return A[Math.floor(rnd()*A.length)];};
        var figB=function(BX,HD,x,z,yw,o){var cs=Math.cos(yw),sn=Math.sin(yw),B=function(lx,ly,lz,sx,sy,sz,col){BX.push([x+cs*lx+sn*lz,ly,z-sn*lx+cs*lz,sx,sy,sz,yw,col]);},hy=o.sit?.5:.92,sh=o.shirt,sk=o.skin,hr=o.hair,jn=o.jean;
          B(0,hy+.27,0,.38,.52,.22,sh);HD.push([x,hy+.66,z,sk]);
          if(o.sit){B(-.1,hy,-.2,.14,.13,.44,jn);B(.1,hy,-.2,.14,.13,.44,jn);B(-.1,hy-.24,-.41,.12,.46,.12,jn);B(.1,hy-.24,-.41,.12,.46,.12,jn);B(-.235,hy+.36,-.02,.09,.3,.1,sh);B(.235,hy+.36,-.02,.09,.3,.1,sh);B(-.21,hy+.25,-.2,.08,.08,.34,sk);B(.21,hy+.25,-.2,.08,.08,.34,sk);B(0,.36,.02,.42,.04,.42,0x4a4d52);B(0,.6,.23,.42,.44,.04,0x4a4d52);B(0,.72,-.42,.62,.035,.46,0xc9b48a);B(-.27,.36,-.42,.04,.7,.04,0x6f7378);B(.27,.36,-.42,.04,.7,.04,0x6f7378);}
          else{B(-.1,.46,0,.14,.92,.15,jn);B(.1,.46,0,.14,.92,.15,jn);B(-.25,hy+.25,0,.09,.56,.1,sh);B(.25,hy+.3,-.16,.09,.1,.42,sh);B(.25,hy+.3,-.4,.07,.07,.1,sk);}
          B(0,hy+.77,.01,.235,.06,.235,hr);if(o.boy){B(0,hy+.6,.115,.21,.26,.05,hr);B(0,hy+.615,-.112,.11,.028,.02,hr);}else{B(0,hy+.68,.11,.2,.14,.05,hr);B(0,hy+.56,.165,.06,.26,.06,hr);}};
        var mkI=function(BX,HD){var col=new T.Color(),mx=new T.Matrix4(),qq=new T.Quaternion(),ee=new T.Euler(),vv=new T.Vector3(),ss=new T.Vector3(),bm=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshLambertMaterial({color:0xffffff}),Math.max(1,BX.length)),hm2=new T.InstancedMesh(new T.SphereGeometry(0.115,10,8),new T.MeshLambertMaterial({color:0xffffff}),Math.max(1,HD.length));
          BX.forEach(function(b,i){ee.set(0,b[6],0);qq.setFromEuler(ee);vv.set(b[0],b[1],b[2]);ss.set(b[3],b[4],b[5]);mx.compose(vv,qq,ss);bm.setMatrixAt(i,mx);bm.setColorAt(i,col.setHex(b[7]));});HD.forEach(function(h,i){mx.makeTranslation(h[0],h[1],h[2]);hm2.setMatrixAt(i,mx);hm2.setColorAt(i,col.setHex(h[3]));});if(bm.instanceColor)bm.instanceColor.needsUpdate=true;if(hm2.instanceColor)hm2.instanceColor.needsUpdate=true;return [bm,hm2];};
        var BXs=[],HDs=[];spots.forEach(function(q){figB(BXs,HDs,q[0],q[1],yaw,{sit:true,boy:rnd()<.5,shirt:pk(SHc),skin:pk(SKINc),hair:pk(HAIRc),jean:pk(JEANc)});});var KB=spots.length?BXs.length/spots.length:1;
        var sm=mkI(BXs,HDs),im=sm[0],hm=sm[1];im.count=0;hm.count=0;G.add(im);G.add(hm);
        var tm=null,th=null,tp=null;[Wd/2,Wd/3,Wd*2/3].some(function(a3){var q=PT(1.1,a3);if(okS(q)){tp=q;return true;}return false;});
        if(tp){var BXt=[],HDt=[];figB(BXt,HDt,tp[0],tp[1],yaw+Math.PI,{sit:false,boy:rnd()<.5,shirt:0xb3a369,skin:pk(SKINc),hair:pk(HAIRc),jean:0x33363b});var tq=PT(1.7,Math.min(Wd-.8,Math.max(.8,(alongX?tp[1]-bb[1]:tp[0]-bb[0])+1.2)));if(okS(tq)){BXt.push([tq[0],.74,tq[1],1.3,.05,.6,yaw,0x8a6a45]);BXt.push([tq[0],.37,tq[1],1.2,.72,.5,yaw,0x6b5238]);}var tt=mkI(BXt,HDt);tm=tt[0];th=tt[1];tm.visible=false;th.visible=false;G.add(tm);G.add(th);}
        W.sched.push({r:r,mat:mat,im:im,hm:hm,n:spots.length,K:KB,tm:tm,th:th});
      }else if(!(r.c==='stair'&&entOf(P)))tiles.flat(P,lowOf(P)+0.012,new T.Color(light[CAT[r.c]]||'#e4e2d9'));
      if(r.n){var cx=0,cz=0;P.forEach(function(q){cx+=q[0];cz+=q[1];});var sp=label(r.n);sp.position.set(cx/P.length,2.25,cz/P.length);G.add(sp);}
      for(var i=0;i<P.length;i++){var a=P[i],b=P[(i+1)%P.length],key=[Math.round(Math.min(a[0],b[0])*20),Math.round(Math.min(a[1],b[1])*20),Math.round(Math.max(a[0],b[0])*20),Math.round(Math.max(a[1],b[1])*20)].join(',');if(seen[key])continue;seen[key]=1;
        var en=r.c==='stair'?entOf(P):null,wt=en?en.top:WH,lw=en?en.lvl:lowOf(P);var c=cut(a,b,ops);c.solid.forEach(function(s){wallRun(walls,s,cWall,wt,lw);W.segs.push(s);});c.gaps.forEach(function(s){var y0=lw;if(en){var gm=en.v?(s[0][0]+s[1][0])/2:(s[0][1]+s[1][1])/2,dd=en.v?en.door[0]:en.door[1];y0=(gm-en.near)*(dd-en.near)>0?en.lvl:0;}doorway(walls,s,cWall,wt,y0);o.gaps++;W.gaps.push(Math.sqrt(Math.pow(s[1][0]-s[0][0],2)+Math.pow(s[1][1]-s[0][1],2)));});}
    });
    if(window.COLVARD_NUMS&&CI.state.nums!==false){var had={};f.rooms.forEach(function(r){if(r.n)had[r.n]=1;});(window.COLVARD_NUMS[f.id]||[]).forEach(function(q){if(had[q[2]])return;var m=M(q),sp=label(q[2]);sp.scale.set(0.95,0.36,1);sp.position.set(m[0],2.0,m[1]);G.add(sp);});}
    // stairwells and elevators: steps going up where this wing has a floor above, a dark well where it has one below
    var WL=DEM?DEM.wingLevels[f.wing]:[level],wi=WL.indexOf(level);W.upL=wi>=0&&wi<WL.length-1?WL[wi+1]:null;W.dnL=wi>0?WL[wi-1]:null;W.wingL=WL;
    var cTr=new T.Color('#8d897d'),cRi=new T.Color('#5d5a52'),cWell=new T.Color('#3f3d38');
    W.rooms.forEach(function(o){if(o.r.c!=='stair'&&o.r.c!=='elev')return;var P=o.P,bb=[1e9,1e9,-1e9,-1e9],cx=0,cz=0;P.forEach(function(q){if(q[0]<bb[0])bb[0]=q[0];if(q[1]<bb[1])bb[1]=q[1];if(q[0]>bb[2])bb[2]=q[0];if(q[1]>bb[3])bb[3]=q[1];cx+=q[0];cz+=q[1];});o.c=[cx/P.length,cz/P.length];o.bb=bb;
      var sp=label(o.r.c==='stair'?'Stairs':'Elevator');sp.position.set(o.c[0],2.25,o.c[1]);G.add(sp);if(o.r.c!=='stair')return;
});
    flights.forEach(function(F){if(F.ent)return;var n=F.length,pt=function(r,c){return F.v?[r,c]:[c,r];};for(var k=0;k<n-1;k++){var i=F.rev?n-1-k:k,j=F.rev?i-1:i+1,y=F.base+0.17*(k+1);if(y>WH-0.02)break;walls.q4(pt(F[i].run,F.lo),y,pt(F[j].run,F.lo),y,pt(F[j].run,F.hi),y,pt(F[i].run,F.hi),y,cTr);walls.quad(pt(F[i].run,F.lo),pt(F[i].run,F.hi),y-0.17,y,cRi);}});W.flights=flights.length;
    W.zones=[];function addZone(P,h){var bb=[1e9,1e9,-1e9,-1e9];P.forEach(function(q){if(q[0]<bb[0])bb[0]=q[0];if(q[1]<bb[1])bb[1]=q[1];if(q[0]>bb[2])bb[2]=q[0];if(q[1]>bb[3])bb[3]=q[1];});W.zones.push({P:P,bb:bb,h:typeof h==='function'?h:function(){return h;}});}
    ENT.forEach(function(E){var v=E.v,pt=function(r,c){return v?[r,c]:[c,r];},c0=v?E.bb[1]:E.bb[0],c1=v?E.bb[3]:E.bb[2],e0=v?E.bb[0]:E.bb[1],e1=v?E.bb[2]:E.bb[3],doorEnd=E.near<E.far?e0:e1,farWall=E.near<E.far?e1:e0,L=E.lvl,cFl=new T.Color('#e4e2d9');
      // floors: the hall at entry level, this floor's level beyond the steps
      var hall=[pt(doorEnd,c0),pt(E.near,c0),pt(E.near,c1),pt(doorEnd,c1)],upper=[pt(E.far,c0),pt(farWall,c0),pt(farWall,c1),pt(E.far,c1)];walls.q4(hall[0],L+0.01,hall[1],L+0.01,hall[2],L+0.01,hall[3],L+0.01,cFl);walls.q4(upper[0],0.012,upper[1],0.012,upper[2],0.012,upper[3],0.012,cFl);
      // the short flight up from the hall to this floor
      var n=Math.max(2,Math.round(-L/0.17)),dr=(E.far-E.near)/n,k;for(k=0;k<n;k++){var ra=E.near+dr*k,rb=ra+dr,y=L+(-L)*(k+1)/n;walls.q4(pt(ra,E.dn.lo),y,pt(rb,E.dn.lo),y,pt(rb,E.dn.hi),y,pt(ra,E.dn.hi),y,cTr);walls.quad(pt(ra,E.dn.lo),pt(ra,E.dn.hi),y+L/n,y,cRi);}
      var lo=Math.min(E.near,E.far),hi=Math.max(E.near,E.far);addZone([pt(lo,E.dn.lo-0.06),pt(hi,E.dn.lo-0.06),pt(hi,E.dn.hi+0.06),pt(lo,E.dn.hi+0.06)],function(X,Z){var t=((v?X:Z)-E.near)/(E.far-E.near);t=t<0?0:t>1?1:t;return L*(1-t);});
      addZone(hall,L);addZone([pt(lo,E.up.lo-0.06),pt(hi,E.up.lo-0.06),pt(hi,E.up.hi+0.06),pt(lo,E.up.hi+0.06)],L);walls.q4(pt(lo,E.up.lo),L+0.01,pt(hi,E.up.lo),L+0.01,pt(hi,E.up.hi),L+0.01,pt(lo,E.up.hi),L+0.01,cFl);walls.quad(pt(E.far,E.up.lo),pt(E.far,E.up.hi),L,0,cRi);
      // the flight to the next floor: it starts on this floor beside the top of the short flight, turns back and rises over the hall
      var dir=E.near>E.far?1:-1,run=Math.min(E.yTop/0.6,Math.abs(doorEnd-E.far)-1.2),upEnd=E.far+dir*run,m=Math.max(2,Math.round(E.yTop/0.17)),du=(upEnd-E.far)/m;for(k=0;k<m;k++){var ua=E.far+du*k,ub=ua+du,yy=E.yTop*(k+1)/m;walls.q4(pt(ua,E.up.lo),yy,pt(ub,E.up.lo),yy,pt(ub,E.up.hi),yy,pt(ua,E.up.hi),yy,cTr);walls.quad(pt(ua,E.up.lo),pt(ua,E.up.hi),yy-E.yTop/m,yy,cRi);walls.q4(pt(ua,E.up.lo),yy-0.25,pt(ub,E.up.lo),yy-0.25+E.yTop/m,pt(ub,E.up.hi),yy-0.25+E.yTop/m,pt(ua,E.up.hi),yy-0.25,cRi);}
      var ulo=Math.min(E.far,upEnd),uhi=Math.max(E.far,upEnd);addPlat([pt(ulo,E.up.lo-0.05),pt(uhi,E.up.lo-0.05),pt(uhi,E.up.hi+0.05),pt(ulo,E.up.hi+0.05)],function(X,Z){var t=((v?X:Z)-E.far)/(upEnd-E.far);t=t<0?0:t>1?1:t;return E.yTop*t;});
      var tl=[pt(upEnd,c0),pt(doorEnd,c0),pt(doorEnd,c1),pt(upEnd,c1)];walls.q4(tl[0],E.yTop,tl[1],E.yTop,tl[2],E.yTop,tl[3],E.yTop,cTr);walls.q4(tl[0],E.yTop-0.25,tl[1],E.yTop-0.25,tl[2],E.yTop-0.25,tl[3],E.yTop-0.25,cRi);addPlat(tl,E.yTop);
      // a rail between the two flights, and the roof of the stairwell
      var dv=(E.dn.lo<E.up.lo?E.dn.hi+E.up.lo:E.up.hi+E.dn.lo)/2;walls.q4(pt(E.near,dv),L+1,pt(E.far,dv),1,pt(E.far,dv),0,pt(E.near,dv),L,cWall);
      var cp=new Geo();cp.flat(clean(E.P),E.top,cCeil);G.add(cp.mesh(new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})));var sp=label('Entry');sp.position.set((hall[0][0]+hall[2][0])/2,L+2.2,(hall[0][1]+hall[2][1])/2);G.add(sp);
      E.low.forEach(function(P){addZone(P,L);});var bs=[pt(E.far,E.up.lo),pt(E.far,E.up.hi)];bs.y=[-99,-0.3];W.segs.push(bs);});
    W.ENT=ENT;W.FL=flights;
    // ---- outside skin (v18), from Jason's photographs of 2026-11-30: a ribbon of blue curtain-wall glass round the top storey, orange glazed tile below it,
    // white glazed tile on the walls that face the breezeway and under the two overhangs, and darker glass at ground level where the photographs show it.
    // Each wing is built storey by storey from its own floor outlines, so the upper storeys overhang at the west end of South and the east end of North.
    // Heights in bandsFor are metres above floor 1. Which stretch of wall gets which treatment was read off the photographs by eye; the photographs carried no position data.
    var LV=DEM?DEM.levels:{1:0,2:2.85,3:3.7,4:7.4,5:7.6},WT=DEM?DEM.wingTop:{South:11.1,North:12.35},REL=LV[level],wtop=function(w){return WT[w]-REL;};W.relPrev=W.rel===undefined?REL:W.rel;W.rel=REL;
    var TX=skinTex(),cFas=new T.Color('#55595b'),cSof=new T.Color('#ded8c9'),cTO=new T.Color('#c98d5e'),cTW=new T.Color('#ecebe5'),cAl=new T.Color('#b9c0c4'),cDg=new T.Color('#33434b'),SK={O:new TG(),W:new TG(),G:new TG(),G2:new TG()},sofG=new Geo();
    var BRK={South:{x:[586.2,590.52,600,606],y:[484.62]},North:{x:[586.2,587.6,589.1,602.5,606],y:[469.5]}};
    function bandsFor(w,fc,mx,my){
      if((fc==='E'||fc==='W')&&((w==='South'&&my<477.75&&mx>586.6&&mx<606.9)||(w==='North'&&my>471.4&&mx>585.2&&mx<605.3)))fc=w==='South'?'N':'S';
      if(w==='South'){var T0=WT.South,g0=T0-3.5,s3=LV[3],cap=[[g0,T0-0.15,'G'],[T0-0.15,T0,'F']];
        if(fc==='N'){if(mx<586.2)return [[-99,s3,'W'],[s3,g0,'O']].concat(cap);return mx>606?[[-99,g0,'W']].concat(cap):[[-99,T0-0.15,'W'],[T0-0.15,T0,'F']];}
        if(fc==='W')return (my>484.62?[[-99,-0.9,'W'],[-0.9,s3-0.15,'G2'],[s3-0.15,s3,'W']]:[[-99,s3,'W']]).concat([[s3,g0,'O']],cap);
        if(fc==='S')return (mx<590.52?[[-99,-1.0,'O'],[-1.0,s3-0.2,'G2'],[s3-0.2,g0,'O']]:mx<600?[[-99,0.25,'O'],[0.25,s3-0.2,'G2'],[s3-0.2,g0,'O']]:[[-99,g0,'O']]).concat(cap);
        return [[-99,g0,'O']].concat(cap);}
      var T1=WT.North,h0=T1-3.6,capN=[[h0,T1-0.15,'G'],[T1-0.15,T1,'F']],capW=[[h0,T1-0.15,'W'],[T1-0.15,T1,'F']],full=[[-99,3.0,'O'],[3.0,T1-0.15,'G'],[T1-0.15,T1,'F']];
      var rib=function(a,b){return [[-99,a,'O'],[a,b,'G2'],[b,h0,'O']].concat(capN);},plain=[[-99,h0,'O']].concat(capN);
      if(fc==='S'){if(my<470)return plain;if(mx<587.6)return [[-99,1.7,'O'],[1.7,5.3,'G2'],[5.3,h0,'O']].concat(mx<586.2?capN:capW);return mx>606?[[-99,h0,'W']].concat(capN):[[-99,h0,'W']].concat(capW);}
      if(fc==='W')return my>469.5?rib(1.7,5.3):rib(3.9,6.2);
      if(fc==='E'){if(mx>591&&mx<598.5)return full;if(mx>604)return [[-99,3.7,'W'],[3.7,5.35,'G2'],[5.35,LV[2]+WH,'W'],[LV[2]+WH,h0,'O']].concat(capN);return plain;}
      if(my<457.5)return mx<589.1?rib(3.9,6.2):full;
      if(my<462&&mx>591)return full;
      if(my>463&&my<464.5&&mx>602.5)return rib(3.9,5.5);
      return plain;}
    function outN(a,b,P){var dx=b[0]-a[0],dy=b[1]-a[1],L=Math.sqrt(dx*dx+dy*dy)||1,nx=dy/L,ny=-dx/L;if(pip([(a[0]+b[0])/2+nx*0.4,(a[1]+b[1])/2+ny*0.4],P)){nx=-nx;ny=-ny;}return [nx,ny,L];}
    function faceOf(nx,ny){return Math.abs(nx)>Math.abs(ny)?(nx>0?'E':'W'):(ny>0?'S':'N');}
    // one stretch of outside wall between two heights (relative to this floor), pushed 15 cm outward, split where the treatment changes along it
    function skin(a,b,nx,ny,y0,y1,w,ua,Lt){var dx=b[0]-a[0],dy=b[1]-a[1],L=Math.sqrt(dx*dx+dy*dy);if(L<0.02||y1-y0<0.01)return;var fc=faceOf(nx,ny),ts=[0,1],bk=BRK[w];
      bk.x.forEach(function(v){var t=((v-OX)*U-a[0])/(dx||1e-9);if(Math.abs(dx)>0.05&&t>0.02&&t<0.98)ts.push(t);});bk.y.forEach(function(v){var t=((v-OY)*U-a[1])/(dy||1e-9);if(Math.abs(dy)>0.05&&t>0.02&&t<0.98)ts.push(t);});ts.sort(function(p,q){return p-q;});
      Lt=Lt||L;ua=ua||0;var bw=Lt/Math.max(1,Math.round(Lt/3.05));
      for(var k=0;k<ts.length-1;k++){var t0=ts[k],t1=ts[k+1];if(t1-t0<1e-4)continue;var p=[a[0]+dx*t0+nx*0.15,a[1]+dy*t0+ny*0.15],q=[a[0]+dx*t1+nx*0.15,a[1]+dy*t1+ny*0.15],mx=(a[0]+dx*(t0+t1)/2)/U+OX,my=(a[1]+dy*(t0+t1)/2)/U+OY,u0=ua+L*t0,u1=ua+L*t1;
        bandsFor(w,fc,mx,my).forEach(function(B){var lo=Math.max(B[0]-REL,y0),hi=Math.min(B[1]-REL,y1);if(hi-lo<0.01)return;var m=B[2];
          if(m==='F'){shell.quad(p,q,lo,hi,cFas);return;}
          if(m==='O'||m==='W'){SK[m].quad(p,q,lo,hi,u0/0.8,u1/0.8,(lo+REL)/0.8,(hi+REL)/0.8);return;}
          var rows=Math.max(1,Math.round((B[1]-B[0])/0.58)),rh=(B[1]-B[0])/rows;SK[m].quad(p,q,lo,hi,u0/(2*bw),u1/(2*bw),(lo+REL-B[0])/(6*rh),(hi+REL-B[0])/(6*rh));});}}
    // this floor's own outside walls, with the door gaps cut
    var above=Math.max(0.3,wtop(f.wing)-WH);W.ext=[];W.xd=[];
    for(var i=0;i<out.length;i++){var a=out[i],b=out[(i+1)%out.length],nn0=outN(a,b,out),nx=nn0[0],ny=nn0[1],L=nn0[2];if(L<0.02)continue;var c=cut(a,b,ops),ea=a;
      var off=function(q){return [q[0]+nx*0.15,q[1]+ny*0.15];};
      c.solid.forEach(function(s){skin(s[0],s[1],nx,ny,0,WH,f.wing,Math.hypot(s[0][0]-ea[0],s[0][1]-ea[1]),L);s.y=[-2.2,999];W.segs.push(s);});
      c.gaps.forEach(function(s){var ed=entDoor(s),lv=ed?ed.lvl:0;if(!ed){var pin=[(s[0][0]+s[1][0])/2-nx*0.7,(s[0][1]+s[1][1])/2-ny*0.7];LOWP.forEach(function(o){if(pip(pin,o.P))lv=o.L;});}
        var bm='W';bandsFor(f.wing,faceOf(nx,ny),(s[0][0]+s[1][0])/2/U+OX,(s[0][1]+s[1][1])/2/U+OY).forEach(function(B){if(REL+1.2>=B[0]&&REL+1.2<B[1])bm=B[2];});
        doorway(shell,[off(s[0]),off(s[1])],bm==='O'?cTO:bm==='W'?cTW:cAl,WH,lv);W.ext.push({a:s[0],b:s[1],n:[nx,ny],ent:ed,lv:lv});var hi=[s[0],s[1]],lo=[s[0],s[1]];hi.y=[lv+1.2,999];lo.y=[-999,lv-1.2];W.segs.push(hi,lo);});}
    var ceil=new Geo();(function(){var holes=ENT.map(function(E){return clean(E.P);}),C=clean(out),all=C.concat.apply(C,holes),fc=T.ShapeUtils.triangulateShape(C.map(function(q){return new T.Vector2(q[0],q[1]);}),holes.map(function(Hh2){return Hh2.map(function(q){return new T.Vector2(q[0],q[1]);});})),n=ceil.p.length/3;all.forEach(function(q){ceil.p.push(q[0],WH,q[1]);ceil.c.push(cCeil.r,cCeil.g,cCeil.b);});fc.forEach(function(t){ceil.i.push(n+t[0],n+t[1],n+t[2]);});})();
    var ow=D.floors.filter(function(x){return x.wing!==f.wing;})[0],oo=ow?ow.outline.map(M):null;
    var gf=D.floors.filter(function(x){return x.wing===f.wing;})[0],outG=gf===f?out:gf.outline.map(M);
    // ---- terrain. y = 0 is this floor; the ground is the lidar surface minus this floor's assumed elevation
    var F=DEM?DEM.floor1+REL:0,FRc=null,GD=[];W.F=F;
    function rawH(X,Z){if(!DEM)return -0.02;var mx=X/U+OX,my=Z/U+OY,c=demGrid(DEM.wide,mx,my);if(FRc&&X>FRc[0]&&X<FRc[2]&&Z>FRc[1]&&Z<FRc[3]){var w=Math.min(X-FRc[0],FRc[2]-X,Z-FRc[1],FRc[3]-Z)/6;if(w>1)w=1;c=c*(1-w)+demGrid(DEM.near,mx,my)*w;}return c-F;}
    function Hh0(X,Z){var h=rawH(X,Z),wd=0,tg=0;for(var i=0;i<GD.length;i++){var t=1-Math.sqrt(Math.pow(X-GD[i][0],2)+Math.pow(Z-GD[i][1],2))/(GD[i][3]||7);if(t>0){t=t*t*(3-2*t);if(t>wd){wd=t;tg=GD[i][2]||0;}}}return h*(1-wd)+tg*wd;}
    // the sunken walk along the South wing (Jason's photograph IMG_0415, 2026-11-30): floor 1's breezeway doors sit below the paving, so a walk at floor 1 level runs along the wall
    // from steps at the west end to steps at the east end. Beside each flight of steps a ramp comes down on the breezeway side and joins the walk.
    var AW=null;
    function wellH(X,Z){var w=AW,t;if(!w||Z<w.zr||Z>w.zw)return null;
      if(Z>=w.zn){if(X>=w.xw&&X<=w.xe)return w.y;if(X<w.xw&&X>=w.xw-w.rs)return w.y+(w.gW-w.y)*(w.xw-X)/w.rs;if(X>w.xe&&X<=w.xe+w.rs)return w.y+(w.gE-w.y)*(X-w.xe)/w.rs;return null;}
      if(X>=w.xw-w.rs&&X<=w.xw-w.rs+w.rl){t=(X-(w.xw-w.rs))/w.rl;return w.gW+(w.y-w.gW)*t;}if(X<=w.xe+w.rs&&X>=w.xe+w.rs-w.rl){t=(w.xe+w.rs-X)/w.rl;return w.gE+(w.y-w.gE)*t;}return null;}
    function Hh(X,Z){var v=wellH(X,Z);return v===null?Hh0(X,Z):v;}
    function clusters(xs){var s=xs.slice().sort(function(p,q){return p-q;}),r=[];s.forEach(function(x){var c=r[r.length-1];if(c&&x-c[1]<6)c[1]=x;else r.push([x,x]);});return r;}
    var bbx=[1e9,1e9,-1e9,-1e9];[out].concat(oo?[oo]:[]).forEach(function(P){P.forEach(function(q){if(q[0]<bbx[0])bbx[0]=q[0];if(q[1]<bbx[1])bbx[1]=q[1];if(q[0]>bbx[2])bbx[2]=q[0];if(q[1]>bbx[3])bbx[3]=q[1];});});
    var CS=2*U,gw=DEM?DEM.wide:null,i0=0,i1=0,j0=0,j1=0,Xn=function(i){return (gw.x0+i*gw.step-OX)*U;},Zn=function(j){return (gw.y0+j*gw.step-OY)*U;};
    if(DEM){i0=Math.floor(((bbx[0]-30)/U+OX-gw.x0)/gw.step);i1=Math.ceil(((bbx[2]+30)/U+OX-gw.x0)/gw.step);j0=Math.floor(((bbx[1]-30)/U+OY-gw.y0)/gw.step);j1=Math.ceil(((bbx[3]+30)/U+OY-gw.y0)/gw.step);FRc=[Xn(i0),Zn(j0),Xn(i1),Zn(j1)];}
    // ---- the breezeway between the wings. From photographs and the architect's renderings: a brick-paved open-air space under a high glazed roof,
    // with open galleries along each wing at the upper floors, bridges across, and straight stairs running along the breezeway.
    // Where things sit comes from the plans: a gallery runs past the doors that face the breezeway on each floor, and a bridge goes wherever doors on the two wings line up.
    function breeze(){if(!DEM||!ow)return null;var fl={},wingOf={},lv=function(l){return DEM.levels[l]-REL;};
      D.floors.forEach(function(f2){var o2=f2.outline.map(M),op2=f2.level===level?ops:f2.dops.map(function(o){var h=M([o[0],o[1]]),e=M([o[2],o[3]]);return [h[0],h[1],e[0],e[1]];}),south=f2.wing==='South',xs=[],zs=[],zf=south?1e9:-1e9;o2.forEach(function(q){zf=south?Math.min(zf,q[1]):Math.max(zf,q[1]);});
        for(var e=0;e<o2.length;e++){var a=o2[e],b=o2[(e+1)%o2.length];if(Math.abs(a[1]-b[1])>0.3||Math.abs((a[1]+b[1])/2-zf)>3.5)continue;cut(a,b,op2).gaps.forEach(function(s){xs.push((s[0][0]+s[1][0])/2);zs.push((s[0][1]+s[1][1])/2);});}
        zs.sort(function(p,q){return p-q;});fl[f2.level]={lvl:f2.level,south:south,xs:xs,z:zs.length?zs[zs.length>>1]:zf,zf:zf,L:lv(f2.level),o:o2};});
      var S1=fl[1],N2=fl[2],S3=fl[3],S4=fl[4],N5=fl[5];if(!S1||!N2||!S3||!S4||!N5)return null;
      var zNf=Math.max(N2.zf,N5.zf),zSf=Math.min(S1.zf,S3.zf,S4.zf),GW=2.4,zNo=zNf+GW,zSo=zSf-4.2,zc=(zNf+zSf)/2,x0=1e9,x1=-1e9;[1,2,3,4,5].forEach(function(l){fl[l].o.forEach(function(q){if(q[0]<x0)x0=q[0];if(q[0]>x1)x1=q[0];});});
      var pairs=function(A,B){var r=[];A.xs.forEach(function(x){var m=null;B.xs.forEach(function(y){if(Math.abs(x-y)<1.4)m=(x+y)/2;});if(m===null)return;for(var i=0;i<r.length;i++)if(Math.abs(r[i]-m)<2.6)return;r.push(m);});return r.sort(function(p,q){return p-q;});};
      var lowB=pairs(S3,N2),upB=pairs(S4,N5),BWd=1.3,cRl=new T.Color('#2f3532'),cSl=new T.Color('#1f2b38'),cTopS=new T.Color('#a9a79f'),cSt=new T.Color('#25303c'),cCol=new T.Color('#f2f1ec'),bands=['#2f6fd0','#e58fb8','#2f9e6b','#f0c419'];
      function inZone(z){return z>zNf-0.6&&z<zSf+0.6;}
      (function(){var c=clusters(S1.xs);if(c.length<2)return;var y1=S1.L,zS1=S1.zf,X0=x0-12,zn=zNf+Math.round(zS1-2.8-zNf),tW=X0+Math.floor(c[0][0]-6.6-X0),tE=X0+Math.ceil(c[c.length-1][1]+6.6-X0),gW=Hh0(tW-0.5,zn+1),gE=Hh0(tE+0.5,zn+1),g0=Math.max(gW,gE);if(g0-y1<0.4)return;
        var ns=Math.max(2,Math.ceil((g0-y1)/0.165)),rs=ns*0.3;AW={y:y1,xw:tW+rs,xe:tE-rs,rs:rs,ns:ns,rl:Math.max(4,(g0-y1)*9),zn:zn,zr:zn-1,zw:zS1+1.2,gW:gW,gE:gE};})();
      return {faces:function(g){return Math.abs(g.n[1])>0.9&&inZone(g.m[1]+g.n[1]*2);},
        build:function(g){
          function slab(P,ys){g.q4(P[0],ys[0],P[1],ys[1],P[2],ys[2],P[3],ys[3],cTopS);for(var e=0;e<4;e++){var f=(e+1)%4;g.q4(P[e],ys[e]-0.3,P[f],ys[f]-0.3,P[f],ys[f],P[e],ys[e],cSl);}}
          function rail(a,ya,b,yb){var L=Math.hypot(b[0]-a[0],b[1]-a[1]);if(L<0.3)return;[1.05,0.55].forEach(function(h){g.q4(a,ya+h-0.07,b,yb+h-0.07,b,yb+h,a,ya+h,cRl);});var n=Math.max(1,Math.round(L/1.5));for(var k=0;k<=n;k++){var t=k/n,p=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],q=[p[0]+(b[0]-a[0])/L*0.05,p[1]+(b[1]-a[1])/L*0.05],y=ya+(yb-ya)*t;g.quad(p,q,y,y+1.05,cRl);}}
          // ---- v19, from Jason's breezeway photographs of 2026-11-30. Top level: a gallery along each wing (floors 4 and 5), a terrace across each end and a bridge
          // wherever doors on floors 4 and 5 line up (all from the plans). Floor 3: a gallery set back in the South wing's recess. Floor 2: a raised walk along the North wing,
          // reached by steps and a ramp. Stairs: at each end a concrete flight up to a landing outside floor 3 and a steel flight on up to the floor 4 gallery, plus a long
          // flight from the paving to the nearest top bridge. Which stair lands where is read off the photographs; the exact positions along the breezeway are estimates.
          (function(){var cCon=new T.Color('#bdb9ae'),cPav=new T.Color('#c9c5ba'),MU=new TG(),yT4=function(z){var t=(z-zNo)/(zSo-zNo);t=t<0?0:t>1?1:t;return N5.L+(S4.L-N5.L)*t;};
            function under(P,ys){g.q4(P[0],ys[0]-0.3,P[1],ys[1]-0.3,P[2],ys[2]-0.3,P[3],ys[3]-0.3,cSl);}
            function deck(P,y,lvl){var ys=typeof y==='number'?[y,y,y,y]:y;slab(P,ys);under(P,ys);addPlat(P,typeof y==='number'?y:function(X,Z){return yT4(Z);});if(lvl)W.gal.push({level:lvl,P:P,L:ys[0]});}
            function railGaps(xa,xb,z,y,gaps){var cur=xa;gaps.slice().sort(function(p,q){return p[0]-q[0];}).forEach(function(q){if(q[1]<xa||q[0]>xb)return;if(q[0]>cur)rail([cur,z],y,[q[0],z],y);cur=Math.max(cur,q[1]);});if(cur<xb)rail([cur,z],y,[xb,z],y);}
            // a straight flight from p0 (low end) to p1 (high end), half-width hw. solid: a concrete stair with painted side walls; otherwise a steel stair, open underneath
            function fl2(p0,y0,p1,y1,hw,o){o=o||{};var dx=p1[0]-p0[0],dz=p1[1]-p0[1],Ln=Math.hypot(dx,dz)||1,ux=dx/Ln,uz=dz/Ln,nx=-uz*hw,nz=ux*hw,n=Math.max(2,Math.ceil(Math.abs(y1-y0)/0.17)),k,at=function(t,s){return [p0[0]+dx*t+nx*s,p0[1]+dz*t+nz*s];},gb=Math.min(y0,Hh(p1[0],p1[1]))-0.3;
              for(k=0;k<n;k++){var t0=k/n,t1=(k+1)/n,yp=y0+(y1-y0)*k/n,y=y0+(y1-y0)*(k+1)/n;g.q4(at(t0,1),y,at(t1,1),y,at(t1,-1),y,at(t0,-1),y,cSt);g.quad(at(t0,1),at(t0,-1),yp,y,cSt);
                if(o.solid)[1,-1].forEach(function(s){var a=at(t0,s),b=at(t1,s);if(o.mural&&nz*s<0)MU.quad(a,b,gb,y,(a[0]+a[1])/6,(b[0]+b[1])/6,0,(y-gb)/3);else g.quad(a,b,gb,y,cCon);});
                else g.q4(at(t0,1),yp-0.22,at(t1,1),y-0.22,at(t1,-1),y-0.22,at(t0,-1),yp-0.22,cSl);}
              if(o.solid)g.quad(at(1,1),at(1,-1),gb,y1,cCon);
              if(!o.norail){rail(at(0,1),y0,at(1,1),y1);rail(at(0,-1),y0,at(1,-1),y1);}
              addPlat([at(0,1),at(1,1),at(1,-1),at(0,-1)],function(X,Z){var t=((X-p0[0])*ux+(Z-p0[1])*uz)/Ln;t=t<0?0:t>1?1:t;return y0+(y1-y0)*t;});}
            // top level: terraces at the two ends, bridges between
            var tops=upB.map(function(x,i){var hw=upB.length>=4&&(i===0||i===upB.length-1)?2.9:BWd;return [x-hw,x+hw];}),zL=zc-2.4,arr={};
            if(tops.length>=4){arr[1]=1;arr[tops.length-2]=-1;}
            tops.forEach(function(q,i){var P=[[q[0],zNo],[q[1],zNo],[q[1],zSo],[q[0],zSo]];deck(P,[N5.L,N5.L,S4.L,S4.L]);
              [[q[0],1],[q[1],-1]].forEach(function(e){if(arr[i]===e[1]){rail([e[0],zNo],N5.L,[e[0],zL-1],yT4(zL-1));rail([e[0],zL+1],yT4(zL+1),[e[0],zSo],S4.L);}else rail([e[0],zNo],N5.L,[e[0],zSo],S4.L);});
              // the long flight from the paving up to this bridge
              if(arr[i]){var dir=arr[i],xt=dir>0?q[0]:q[1],yU=yT4(zL),run=10,k;for(k=0;k<4;k++){run=(yU-Hh(xt-dir*run,zL))/0.6;run=run<3?3:run>14?14:run;}fl2([xt-dir*run,zL],Hh(xt-dir*run,zL),[xt,zL],yU,1.0);}});
            // concrete flight, landing outside floor 3, steel flight up to the floor 4 gallery
            var c3=clusters(S3.xs),sets=[],zA=zc+1.3,zB=zc+3.3,zm=(zA+zB)/2,zg3=S3.zf-0.3,deckGaps=[],landGaps=[];
            if(c3.length){sets.push({a:c3[0][0]-0.9,b:c3[0][1]+1.1,dir:1});if(c3.length>1)sets.push({a:c3[c3.length-1][0]-1.1,b:c3[c3.length-1][1]+0.9,dir:-1});}
            sets.forEach(function(s){var yL=S3.L,lo=s.dir>0?s.a:s.b,hi=s.dir>0?s.b:s.a,run=4.5,k;for(k=0;k<4;k++){run=(yL-Hh(lo-s.dir*run,zm))/0.56;run=run<1.5?1.5:run>9?9:run;}
              var xb0=lo-s.dir*run;fl2([xb0,zm],Hh(xb0,zm),[lo,zm],yL,1.0,{solid:true,mural:true});
              var P=[[s.a,zA],[s.b,zA],[s.b,zg3],[s.a,zg3]];deck(P,yL,3);landGaps.push([s.a,s.b]);MU.quad(P[0],P[1],Math.min(Hh(s.a,zA),Hh(s.b,zA))-0.3,yL-0.3,(s.a+zA)/6,(s.b+zA)/6,0,1);
              rail(P[0],yL,P[1],yL);rail([lo,zB],yL,[lo,zg3],yL);rail([hi,zB],yL,[hi,zg3],yL);
              var yU=S4.L,xt=hi+s.dir*(yU-yL)/0.58,xe=xt+s.dir*2.2;fl2([hi,zm],yL,[xt,zm],yU,1.0);
              var Dk=[[Math.min(xt,xe),zA],[Math.max(xt,xe),zA],[Math.max(xt,xe),zSo],[Math.min(xt,xe),zSo]];deck(Dk,yU);deckGaps.push([Dk[0][0],Dk[1][0]]);rail(Dk[0],yU,Dk[1],yU);rail([xe,zA],yU,[xe,zSo],yU);rail([xt,zB],yU,[xt,zSo],yU);});
            // galleries along each wing at the top level
            [[N5,1,zNo,[]],[S4,-1,zSo,deckGaps]].forEach(function(q){var F2=q[0],sg=q[1],zo=q[2];if(!F2.xs.length)return;var a=Math.max(x0,Math.min.apply(null,F2.xs)-2.2),b=Math.min(x1,Math.max.apply(null,F2.xs)+2.2),zi=F2.z+sg*0.15,P=[[a,zi],[b,zi],[b,zo],[a,zo]];
              deck(P,F2.L,F2.lvl);railGaps(a,b,zo,F2.L,tops.concat(q[3]));rail([a,zi],F2.L,[a,zo],F2.L);rail([b,zi],F2.L,[b,zo],F2.L);});
            // floor 3: the gallery set back in the South wing's recess, with its rail on the wall line
            if(S3.xs.length){var a3=Math.min.apply(null,S3.xs)-0.75,b3=Math.max.apply(null,S3.xs)+0.75,P3=[[a3,S3.z-0.15],[b3,S3.z-0.15],[b3,zg3],[a3,zg3]];deck(P3,S3.L,3);railGaps(a3,b3,zg3,S3.L,landGaps);}
            // floor 2 (v23, Jason's close-up of IMG_0404): at each pair of North doors a landing at door level against the wall. The steps run along the wall and come up from the
            // building-end side; a ramp leaves the other side, runs along the wall, turns back on itself and comes down on the breezeway side. The grey cart by the east steps is a pretzel stand.
            (function(){var yN=N2.L,cl=clusters(N2.xs);if(!cl.length)return;var z0=zNf-0.1,zw=zNf+2.3,zh=zNf+1.15,zo=zw+0.8,midX=(x0+x1)/2;
              function blk(xa,xb,za,zb,ya,yb,lvl){var P=[[xa,za],[xb,za],[xb,zb],[xa,zb]],lo=Math.min(Hh(xa,zo),Hh(xb,zo))-0.3;g.q4(P[0],ya,P[1],yb,P[2],yb,P[3],ya,cPav);g.q4(P[3],lo,P[2],lo,P[2],yb,P[3],ya,cCon);g.q4(P[0],lo,P[1],lo,P[1],yb,P[0],ya,cCon);g.quad(P[0],P[3],lo,ya,cCon);g.quad(P[1],P[2],lo,yb,cCon);
                addPlat(P,ya===yb?ya:function(X){var t=(X-xa)/(xb-xa);t=t<0?0:t>1?1:t;return ya+(yb-ya)*t;});if(lvl)W.gal.push({level:2,P:P,L:ya});}
              cl.forEach(function(c){var d=(c[0]+c[1])/2<midX?1:-1,la=c[0]-1.6,lb=c[1]+1.6,so=d>0?la:lb,si=d>0?lb:la,zm2=(z0+zw)/2,gs=Hh(so-d*3,zo);if(yN-gs<0.35)return;
                blk(la,lb,z0,zw,yN,yN,2);var sg=[[la,zw],[lb,zw]];sg.y=[-999,yN-0.6];W.segs.push(sg);rail([la,zw],yN,[lb,zw],yN);
                var ns=Math.max(2,Math.ceil((yN-gs)/0.17)),xf=so-d*ns*0.3;fl2([xf,zm2],Hh(xf,zm2),[so,zm2],yN,(zw-z0)/2,{solid:true});
                var gr=Hh(si+d*4,zo),run=Math.max(3,(yN-gr)*5),xt=si+d*run,xq=xt+d*1.3,ym=(yN+gr)/2,xa=Math.min(si,xt),xb=Math.max(si,xt);
                blk(xa,xb,z0,zh,d>0?yN:ym,d>0?ym:yN);blk(Math.min(xt,xq),Math.max(xt,xq),z0,zw,ym,ym);blk(xa,xb,zh+0.05,zw,d>0?gr:ym,d>0?ym:gr);
                rail([si,zh],yN,[xt,zh],ym);rail([xq,z0],ym,[xq,zw],ym);rail([xq,zw],ym,[xt,zw],ym);rail([xt,zw],ym,[si-d*1.4,zw],gr+(ym-gr)*1.4/run);
                if(d<0){var px=xf+1.0,cGy=new T.Color('#8d8f93'),cGd=new T.Color('#6f7175'),gy=Hh(px+1,zNf+1),bx=function(xa2,xb2,za2,zb2,y0,y1,col){var Q=[[xa2,za2],[xb2,za2],[xb2,zb2],[xa2,zb2]];for(var e=0;e<4;e++)g.quad(Q[e],Q[(e+1)%4],y0,y1,col);g.q4(Q[0],y1,Q[1],y1,Q[2],y1,Q[3],y1,col);};
                  bx(px,px+2.3,zNf+0.45,zNf+1.6,gy+0.55,gy+1.75,cGy);bx(px+0.15,px+2.15,zNf+0.6,zNf+1.45,gy+1.75,gy+2.0,cGd);bx(px+1.55,px+1.62,zNf+0.38,zNf+0.45,gy,gy+0.75,new T.Color('#3a2c22'));bx(px+1.55,px+1.62,zNf+1.6,zNf+1.67,gy,gy+0.75,new T.Color('#3a2c22'));bx(px+0.2,px+0.3,zNf+0.7,zNf+1.35,gy,gy+0.55,cGd);
                  bx(px+2.9,px+3.7,zNf+0.3,zNf+0.9,gy,gy+0.45,new T.Color('#3f9a47'));}});})();
            // the sunken walk: treads on the two flights of steps, a rail between each ramp and the walk, and a rail along the top of the wall between the ramps
            if(AW)(function(w){[[w.xw,-1,w.gW],[w.xe,1,w.gE]].forEach(function(q){var xb=q[0],d=q[1],gt=q[2],dy=(gt-w.y)/w.ns,i,xt=xb+d*w.rs,xr=xt-d*w.rl;
                for(i=0;i<w.ns;i++){var xa=xt-d*0.3*i,xn=xa-d*0.3,y=gt-dy*i;g.q4([xa,w.zn],y,[xn,w.zn],y,[xn,w.zw-1.2],y,[xa,w.zw-1.2],y,cSt);g.quad([xn,w.zn],[xn,w.zw-1.2],y-dy,y,cSt);}
                rail([xt,w.zn],gt,[xr,w.zn],w.y);rail([xt,w.zr],gt,[xr,w.zr],Hh0(xr,w.zr-0.6));});
              var a=w.xw-w.rs+w.rl,b=w.xe+w.rs-w.rl;rail([a,w.zn],Hh0(a,w.zr-0.6),[b,w.zn],Hh0(b,w.zr-0.6));rail([a,w.zr],Hh0(a,w.zr-0.6),[a,w.zn],Hh0(a,w.zr-0.6));rail([b,w.zr],Hh0(b,w.zr-0.6),[b,w.zn],Hh0(b,w.zr-0.6));})(AW);
            // the two wall directories at the ends
            [[S1,Math.min.apply(null,S1.o.map(function(v){return v[0];}))+2.2,-1,'Colvard South'],[N2,Math.max.apply(null,N2.o.map(function(v){return v[0];}))-2.2,1,'Colvard North']].forEach(function(q){var z=q[0].zf+(q[2]<0?-0.2:0.2),gy=Hh0(q[1],zc),t=new TG();t.quad([q[1]-q[2]*0.75,z],[q[1]+q[2]*0.75,z],gy+1.25,gy+2.45,0,1,0,1);G.add(t.mesh(new T.MeshBasicMaterial({map:signTex(q[3],''),side:T.DoubleSide})));});
            G.add(MU.mesh(new T.MeshBasicMaterial({map:TX.mu,side:T.DoubleSide})));})();
          // the canopy, from the 2026-11-30 photographs: a white steel frame on white columns with coloured bases, a solid white roof a storey above the wings,
          // glazing with coloured film between each wing's roof and the canopy roof, and a porch that runs past both ends of the wings
          var EX=4.6,xa=x0-EX,xb=x1+EX,hm=Math.max(wtop('South'),wtop('North')),topY=hm+3.6,film=['#e0409a','#f08a3c','#f2cf3a','#58b46c','#3f74d6'],fcol=function(x){var t=(x-x0)/(x1-x0);t=t<0?0:t>0.999?0.999:t;return film[Math.floor(t*5)];};
          var nc=Math.max(2,Math.round((xb-xa-1.2)/6.2)),cs=(xb-xa-1.2)/nc,cxs=[],k2,e2;for(k2=0;k2<=nc;k2++)cxs.push(xa+0.6+cs*k2);
          var basec=['#b3186f','#f05a28','#f2d21f','#9bd32a','#35b24a','#27b3a2','#2a6fd6','#7a7fd8'],cPk=new T.Color('#e88cc4');
          cxs.forEach(function(cx,ci){[zNo,zSo].forEach(function(z){var gy=Hh(cx,z),tb=(cx-xa)/(xb-xa),bc=new T.Color(basec[Math.min(7,Math.floor(tb*8))]),c=[],e;for(e=0;e<10;e++)c.push([cx+Math.cos(e*Math.PI/5)*0.28,z+Math.sin(e*Math.PI/5)*0.28]);for(e=0;e<10;e++){var f=(e+1)%10;g.quad(c[e],c[f],gy-1.6,gy+1.15,bc);g.quad(c[e],c[f],gy+1.15,gy+1.42,cPk);g.quad(c[e],c[f],gy+1.42,topY-0.3,cCol);}});});
          var cDk=new T.Color('#f3f2ee'),R=[[xa,zNf],[xb,zNf],[xb,zSf],[xa,zSf]];g.q4(R[0],topY,R[1],topY,R[2],topY,R[3],topY,cDk);sofG.q4(R[0],topY-0.3,R[1],topY-0.3,R[2],topY-0.3,R[3],topY-0.3,new T.Color('#eeede7'));for(e2=0;e2<4;e2++)g.quad(R[e2],R[(e2+1)%4],topY-0.3,topY,cDk);
          var gl=new Geo(),cClr=new T.Color('#dbe9f1'),cWh=new T.Color('#ffffff'),ln=[],yT=topY-0.3,yB=topY-2.5;
          [[zNf,wtop('North')],[zSf,wtop('South')]].forEach(function(q){var z=q[0],yb=q[1],nb=Math.round((xb-xa)/3.05),bwid=(xb-xa)/nb,r2;
            for(var b2=0;b2<nb;b2++){var xl=xa+bwid*b2,xr=xl+bwid;gl.quad([xl,z],[xr,z],yb,yT,xl>=x0-0.1&&xr<=x1+0.1?new T.Color(fcol((xl+xr)/2)).lerp(cWh,0.2):cClr);ln.push(xl,yb,z,xl,yT,z);}
            ln.push(xb,yb,z,xb,yT,z);for(r2=0;r2<=4;r2++)ln.push(xa,yb+(yT-yb)*r2/4,z,xb,yb+(yT-yb)*r2/4,z);});
          [xa,xb].forEach(function(x){var yb=topY-3.3,r3,c3;gl.quad([x,zNf],[x,zSf],yb,yT,cClr);for(r3=0;r3<=4;r3++)ln.push(x,yb+(yT-yb)*r3/4,zNf,x,yb+(yT-yb)*r3/4,zSf);for(c3=0;c3<=5;c3++){var z=zNf+(zSf-zNf)*c3/5;ln.push(x,yb,z,x,yT,z);}});
          G.add(gl.mesh(new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,opacity:0.62,depthWrite:false})));
          cxs.forEach(function(cx){ln.push(cx,yB,zNo,cx,yB,zSo);for(var d=0;d<4;d++){var za=zNo+(zSo-zNo)*d/4,zb=zNo+(zSo-zNo)*(d+1)/4,zm=(za+zb)/2;ln.push(cx,yB,za,cx,yT,zm,cx,yT,zm,cx,yB,zb);}});
          [zNo,zSo].forEach(function(z){ln.push(xa+0.6,yB,z,xb-0.6,yB,z);});
          var tg=new T.BufferGeometry();tg.setAttribute('position',new T.Float32BufferAttribute(ln,3));G.add(new T.LineSegments(tg,new T.LineBasicMaterial({color:0xd9dcd8})));
          W.bz={x0:x0,x1:x1,zN:zNf,zS:zSf};},
        inz:inZone,under:function(x,z){return x>x0-11&&x<x1+11&&z>zNf+0.6&&z<zSf+0.9;},
        // brick panels in a concrete grid, one flat-cornered cell per metre so the sunken entries keep upright edges; a low wall is drawn wherever two cells meet at different heights
        pave:function(geo,col){var cc=new T.Color('#87857d'),e=0.002,X0=x0-12,nx=Math.ceil(x1+12-X0),nz=Math.ceil(zSf+1.2-zNf),H=[],i,j,X,Z,a,b,inb=function(p){return pip(p,outG)||pip(p,oo);};
          for(i=0;i<nx;i++){H[i]=[];for(j=0;j<nz;j++){X=X0+i;Z=zNf+j;if(inb([X+0.5,Z+0.5])&&inb([X+e,Z+e])&&inb([X+1-e,Z+e])&&inb([X+1-e,Z+1-e])&&inb([X+e,Z+1-e])){H[i][j]=null;continue;}
            a=H[i][j]=[Hh(X+e,Z+e)+0.12,Hh(X+1-e,Z+e)+0.12,Hh(X+1-e,Z+1-e)+0.12,Hh(X+e,Z+1-e)+0.12];geo.q4([X,Z],a[0],[X+1,Z],a[1],[X+1,Z+1],a[2],[X,Z+1],a[3],(i%6===2||j%5===2||wellH(X+0.5,Z+0.5)!==null)?cc:col);}}
          for(i=0;i<nx;i++)for(j=0;j<nz;j++){a=H[i][j];if(!a)continue;X=X0+i;Z=zNf+j;b=i+1<nx?H[i+1][j]:null;if(b&&(Math.abs(a[1]-b[0])>0.04||Math.abs(a[2]-b[3])>0.04))geo.q4([X+1,Z],a[1],[X+1,Z+1],a[2],[X+1,Z+1],b[3],[X+1,Z],b[0],cc);
            b=j+1<nz?H[i][j+1]:null;if(b&&(Math.abs(a[3]-b[0])>0.04||Math.abs(a[2]-b[1])>0.04))geo.q4([X,Z+1],a[3],[X+1,Z+1],a[2],[X+1,Z+1],b[1],[X,Z+1],b[0],cc);}}};}
    // which outside doors meet the ground, and which open above it (onto a bridge to the other wing, or a landing)
    var decks=[];W.decks=[];W.gal=[];
    function addPlat(P,h){var bb=[1e9,1e9,-1e9,-1e9];P.forEach(function(q){if(q[0]<bb[0])bb[0]=q[0];if(q[1]<bb[1])bb[1]=q[1];if(q[0]>bb[2])bb[2]=q[0];if(q[1]>bb[3])bb[3]=q[1];});W.plats.push({P:P,bb:bb,h:typeof h==='function'?h:function(){return h;}});}
    var BZ=breeze();
    W.ext.forEach(function(g){var L=Math.hypot(g.b[0]-g.a[0],g.b[1]-g.a[1]);g.m=[(g.a[0]+g.b[0])/2,(g.a[1]+g.b[1])/2];if(L<0.6){g.kind='x';return;}g.hd=rawH(g.m[0]+g.n[0]*1.5,g.m[1]+g.n[1]*1.5);
      if(BZ&&level!==1&&BZ.faces(g)){g.kind='gallery';return;}
      if(BZ&&level===1&&BZ.faces(g)&&wellH(g.m[0]+g.n[0]*1.2,g.m[1]+g.n[1]*1.2)!==null){g.kind='ground';return;}
      if(g.ent){g.kind='ground';GD.push([g.m[0]+g.n[0]*3,g.m[1]+g.n[1]*3,g.ent.lvl,24]);return;}
      if(g.hd>-1.5){g.kind='ground';GD.push(g.lv?[g.m[0]+g.n[0]*2,g.m[1]+g.n[1]*2,g.lv,16]:[g.m[0]+g.n[0]*1.2,g.m[1]+g.n[1]*1.2]);return;}
      g.kind='deck';var len=3.2,br=false,d;if(oo)for(d=1;d<=26;d+=0.25)if(pip([g.m[0]+g.n[0]*d,g.m[1]+g.n[1]*d],oo)){len=d;br=true;break;}
      var t=[-g.n[1],g.n[0]],hw=Math.max(2.4,L+1.4)/2,dk=null;decks.forEach(function(k){if(dk||k.n[0]*g.n[0]+k.n[1]*g.n[1]<0.99)return;var ex=g.m[0]-k.o[0],ez=g.m[1]-k.o[1],al=ex*k.t[0]+ez*k.t[1],pe=Math.abs(ex*k.n[0]+ez*k.n[1]);if(pe<0.6&&al>k.lo-hw-2.5&&al<k.hi+hw+2.5)dk=k;});
      if(dk){var al=(g.m[0]-dk.o[0])*dk.t[0]+(g.m[1]-dk.o[1])*dk.t[1];dk.lo=Math.min(dk.lo,al-hw);dk.hi=Math.max(dk.hi,al+hw);if(br&&(!dk.br||len<dk.len)){dk.len=len;dk.br=true;}}else decks.push(dk={o:g.m,n:g.n,t:t,lo:-hw,hi:hw,len:len,br:br});g.dk=dk;});
    var deckG=new Geo(),cDeck=new T.Color('#c3bfb2'),cRail=new T.Color('#4c5a55');
    decks.forEach(function(k){var P=function(al,d){return [k.o[0]+k.t[0]*al+k.n[0]*d,k.o[1]+k.t[1]*al+k.n[1]*d];},R=[P(k.lo,0.15),P(k.hi,0.15),P(k.hi,k.len),P(k.lo,k.len)];W.decks.push(R);addPlat(R,0);deckG.q4(R[0],-0.03,R[1],-0.03,R[2],-0.03,R[3],-0.03,cDeck);
      for(var e=0;e<4;e++)deckG.quad(R[e],R[(e+1)%4],-0.4,-0.03,cDeck);[[R[1],R[2]],[R[3],R[0]]].concat(k.br?[]:[[R[2],R[3]]]).forEach(function(sg){deckG.quad(sg[0],sg[1],-0.03,1.05,cRail);W.segs.push(sg);});});
    if(BZ)BZ.build(deckG);
    G.add(deckG.mesh(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})));
    W.surf=function(X,Z,S){var p=[X,Z],ins=pip(p,out),zn=null;if(ins)for(var zi=0;zi<W.zones.length&&zn===null;zi++){var zq=W.zones[zi];if(X>=zq.bb[0]&&X<=zq.bb[2]&&Z>=zq.bb[1]&&Z<=zq.bb[3]&&pip(p,zq.P))zn=zq.h(X,Z);}var best=ins?(zn!==null&&S<zn+1.5?zn:(S<1.5&&S>-2.5?0:-1e9)):Hh(X,Z);for(var i=0;i<W.plats.length;i++){var q=W.plats[i];if(X<q.bb[0]||X>q.bb[2]||Z<q.bb[1]||Z>q.bb[3]||!pip(p,q.P))continue;var h=q.h(X,Z);if(h<=S+0.6&&h>best)best=h;}return best<-1e8?(ins&&(S>-2.5||pip(p,outG))?0:Hh(X,Z)):best;};W.terrain=Hh;W.groundAt=function(X,Z){return Hh(X,Z)+F;};
    // ---- the rest of both wings, storey by storey. South: floor 1's outline up to floor 3, floor 3's outline (carried out to the west end) up to floor 4, floor 4's outline to the roof.
    // North: floor 2's outline for the ground storey, floor 5's outline above it. Where an upper storey is larger than the one below, the underside is drawn as a soffit.
    var flr=function(l){return D.floors.filter(function(x){return x.level===l;})[0];},mp=function(l){return clean(flr(l).outline.map(M));},f4p=mp(4),wx=1e9,n4=1e9,s4=-1e9;
    f4p.forEach(function(q){if(q[0]<wx)wx=q[0];});f4p.forEach(function(q){if(Math.abs(q[0]-wx)<0.2){n4=Math.min(n4,q[1]);s4=Math.max(s4,q[1]);}});
    var STO={South:[{l:1,P:mp(1),y1:LV[3]},{l:3,P:mp(3).concat([[wx,s4],[wx,n4]]),y0:LV[3],y1:LV[4]},{l:4,P:f4p,y0:LV[4],y1:WT.South}],North:[{l:2,P:mp(2),y1:LV[2]+WH},{l:-1,P:mp(5),y0:LV[2]+WH,y1:LV[5]},{l:5,P:mp(5),y0:LV[5],y1:WT.North}]};
    var okey=function(a,b){return a[0].toFixed(2)+','+a[1].toFixed(2)+','+b[0].toFixed(2)+','+b[1].toFixed(2);},oset={};for(i=0;i<out.length;i++)oset[okey(out[i],out[(i+1)%out.length])]=1;
    ['South','North'].forEach(function(wn){STO[wn].forEach(function(S,si){var P=S.P,cur=wn===f.wing&&S.l===level,y1=S.y1-REL,y0;
      if(S.y0===undefined){y0=1e9;P.forEach(function(q){var h=rawH(q[0],q[1]);if(h<y0)y0=h;});y0-=1.5;}else y0=S.y0-REL;
      for(var e=0;e<P.length;e++){var a=P[e],b=P[(e+1)%P.length],n=outN(a,b,P);if(n[2]<0.02)continue;
        if(cur&&oset[okey(a,b)]){skin(a,b,n[0],n[1],WH,y1,wn);var cc=cut(a,b,ops);
          cc.solid.forEach(function(s){skin(s[0],s[1],n[0],n[1],y0,0,wn,Math.hypot(s[0][0]-a[0],s[0][1]-a[1]),n[2]);});
          cc.gaps.forEach(function(s){var ed=entDoor(s);skin(s[0],s[1],n[0],n[1],y0,ed?ed.lvl:0,wn,Math.hypot(s[0][0]-a[0],s[0][1]-a[1]),n[2]);});}
        else{skin(a,b,n[0],n[1],y0,y1,wn);if(wn===f.wing&&si===0&&!cur){var sg=[a,b];sg.y=[-999,-2.2];W.segs.push(sg);}
          if(S.l>0&&S.l!==level){if(!S.ops)S.ops=flr(S.l).dops.map(function(o){var h=M([o[0],o[1]]),e2=M([o[2],o[3]]);return [h[0],h[1],e2[0],e2[1]];});
            cut(a,b,S.ops).gaps.forEach(function(s){var Ld=Math.hypot(s[1][0]-s[0][0],s[1][1]-s[0][1]);if(Ld<0.6||Ld>2.6)return;var fy=LV[S.l]-REL,gh=Hh((s[0][0]+s[1][0])/2+n[0]*1.2,(s[0][1]+s[1][1])/2+n[1]*1.2),yb=fy-gh>0.3&&fy-gh<2?gh:fy,ux=(s[1][0]-s[0][0])/Ld,uz=(s[1][1]-s[0][1])/Ld,pt=function(t,d){return [s[0][0]+ux*t+n[0]*d,s[0][1]+uz*t+n[1]*d];};
              shell.quad(pt(0,0.18),pt(Ld,0.18),yb,yb+2.2,cAl);shell.quad(pt(0.07,0.2),pt(Ld-0.07,0.2),yb+0.07,yb+2.13,cDg);if(Ld>1.3)shell.quad(pt(Ld/2-0.03,0.21),pt(Ld/2+0.03,0.21),yb+0.07,yb+2.13,cAl);
              W.xd.push({level:S.l,L:yb,n:[n[0],n[1]],P:[pt(-0.25,-0.1),pt(Ld+0.25,-0.1),pt(Ld+0.25,1.15),pt(-0.25,1.15)]});});}}}
      try{if(si>0)sofG.flat(P,cur?y0-0.05:y0+0.02,cSof);shell.flat(P,si===2?y1:y1-0.06,cRoof);}catch(err){}});});
    // flagpole on the west plaza and the two ground signs. Their positions are by eye from the photographs.
    (function(){var pg=new Geo(),cPo=new T.Color('#c4c9cc'),fp=M([582.9,478.4]),gy=Hh(fp[0],fp[1]),c=[],e;for(e=0;e<6;e++)c.push([fp[0]+Math.cos(e*Math.PI/3)*0.08,fp[1]+Math.sin(e*Math.PI/3)*0.08]);for(e=0;e<6;e++)pg.quad(c[e],c[(e+1)%6],gy,gy+12,cPo);
      G.add(pg.mesh(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})));
      [['us',gy+10.2],['nc',gy+8.4]].forEach(function(q){var t=new TG();t.quad([fp[0]+0.1,fp[1]],[fp[0]+2.55,fp[1]+0.45],q[1],q[1]+1.55,0,1,0,1);G.add(t.mesh(new T.MeshBasicMaterial({map:TX[q[0]],side:T.DoubleSide})));});
      [[586.6,489.25,0,1,'Colvard South',''],[607.95,466.2,1,0,'Colvard North','9105 University Rd.']].forEach(function(s){var p=M([s[0],s[1]]),y=Hh(p[0],p[1]),hw=0.8,r=[s[3],-s[2]],mat=new T.MeshBasicMaterial({map:signTex(s[4],s[5])});
        [1,-1].forEach(function(sd){var t=new TG(),o=[p[0]+s[2]*0.07*sd,p[1]+s[3]*0.07*sd];t.quad([o[0]-r[0]*hw*sd,o[1]-r[1]*hw*sd],[o[0]+r[0]*hw*sd,o[1]+r[1]*hw*sd],y,y+1.25,0,1,0,1);G.add(t.mesh(mat));});
        var bx=new Geo(),cGn=new T.Color('#12432f'),q4=[[p[0]-r[0]*hw-s[2]*0.07,p[1]-r[1]*hw-s[3]*0.07],[p[0]-r[0]*hw+s[2]*0.07,p[1]-r[1]*hw+s[3]*0.07],[p[0]+r[0]*hw+s[2]*0.07,p[1]+r[1]*hw+s[3]*0.07],[p[0]+r[0]*hw-s[2]*0.07,p[1]+r[1]*hw-s[3]*0.07]];bx.quad(q4[0],q4[1],y,y+1.25,cGn);bx.quad(q4[2],q4[3],y,y+1.25,cGn);bx.q4(q4[0],y+1.25,q4[1],y+1.25,q4[2],y+1.25,q4[3],y+1.25,cGn);G.add(bx.mesh(new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})));});})();
    W.obst=[];if(ow){W.obst.push(oo);for(i=0;i<oo.length;i++)W.segs.push([oo[i],oo[(i+1)%oo.length]]);}
    var top=bigLabel('Colvard '+f.wing+' · floor '+f.level,true),tc=[0,0];out.forEach(function(q){tc[0]+=q[0];tc[1]+=q[1];});top.position.set(tc[0]/out.length,WH+above+4,tc[1]/out.length);G.add(top);
    var ctx=new Geo(),roads=new Geo(),cB=new T.Color('#c9c4b6'),cBn=new T.Color('#d8d2c2'),cRd=new T.Color('#8d8f8c'),cPa=new T.Color('#b4ae9f'),NAME={'McKnight Hall':'Cone University Center'};W.ctxB=[];
    (D.ctx.blds||[]).forEach(function(bd){var P=clean(bd.p.map(M)),h=bd.n?13:5,lo=1e9,hi=-1e9;if(P.length<3)return;P.forEach(function(q){var y=Hh(q[0],q[1]);if(y<lo)lo=y;if(y>hi)hi=y;});var tp=hi+h;for(var j=0;j<P.length;j++){ctx.quad(P[j],P[(j+1)%P.length],lo-1,tp,bd.n?cBn:cB);W.segs.push([P[j],P[(j+1)%P.length]]);}try{ctx.flat(P,tp,cRoof);}catch(e){}W.obst.push(P);W.ctxB.push(P);
      if(bd.n){var cx=0,cz=0;P.forEach(function(q){cx+=q[0];cz+=q[1];});var sp=bigLabel(NAME[bd.n]||bd.n,false);sp.position.set(cx/P.length,tp+4,cz/P.length);G.add(sp);}});
    // streets and paths laid on the ground in short pieces so they follow the slope
    function drape(a,b,w,lift,col){var dx=b[0]-a[0],dy=b[1]-a[1],L=Math.sqrt(dx*dx+dy*dy);if(L<0.05)return;var n=Math.ceil(L/3),nx=-dy/L*w/2,ny=dx/L*w/2;for(var k=0;k<n;k++){var p=[a[0]+dx*k/n,a[1]+dy*k/n],q=[a[0]+dx*(k+1)/n,a[1]+dy*(k+1)/n],c=[(p[0]+q[0])/2,(p[1]+q[1])/2];if(pip(c,outG)||(oo&&pip(c,oo))||(BZ&&BZ.under(c[0],c[1])))continue;var A=[p[0]+nx,p[1]+ny],B=[q[0]+nx,q[1]+ny],C=[q[0]-nx,q[1]-ny],E=[p[0]-nx,p[1]-ny];roads.q4(A,Hh(A[0],A[1])+lift,B,Hh(B[0],B[1])+lift,C,Hh(C[0],C[1])+lift,E,Hh(E[0],E[1])+lift,col);}}
    W.ctxS=[];(D.ctx.streets||[]).forEach(function(st){var P=st.pts.map(M);W.ctxS.push(P);for(var j=1;j<P.length;j++)drape(P[j-1],P[j],7,0.1,cRd);});
    (D.ctx.paths||[]).forEach(function(l){var P=l.map(M);for(var j=1;j<P.length;j++)drape(P[j-1],P[j],2.4,0.07,cPa);});
    // a paved strip round both wings; it also covers the join between the ground mesh and the walls
    [outG].concat(oo?[oo]:[]).forEach(function(P){P=clean(P);var N=P.length,nn=[];for(var e=0;e<N;e++){var a=P[e],b=P[(e+1)%N],dx=b[0]-a[0],dy=b[1]-a[1],L=Math.sqrt(dx*dx+dy*dy)||1,nx=dy/L,ny=-dx/L;if(pip([(a[0]+b[0])/2+nx*0.4,(a[1]+b[1])/2+ny*0.4],P)){nx=-nx;ny=-ny;}nn.push([nx,ny,L]);}
      var hp=function(q){return Hh(q[0],q[1])+0.05;};
      for(e=0;e<N;e++){var a=P[e],b=P[(e+1)%N],n=nn[e],m=nn[(e+1)%N];if(BZ&&(BZ.inz((a[1]+b[1])/2-0.9)||BZ.inz((a[1]+b[1])/2+0.9)||(Math.abs(n[1])>0.9&&BZ.inz((a[1]+b[1])/2+n[1]*2))))continue;var st=Math.max(1,Math.ceil(n[2]/1.2));for(var k=0;k<st;k++){var p=[a[0]+(b[0]-a[0])*k/st,a[1]+(b[1]-a[1])*k/st],q=[a[0]+(b[0]-a[0])*(k+1)/st,a[1]+(b[1]-a[1])*(k+1)/st],A=[p[0]+n[0]*0.15,p[1]+n[1]*0.15],B=[q[0]+n[0]*0.15,q[1]+n[1]*0.15],C=[q[0]+n[0]*2,q[1]+n[1]*2],E=[p[0]+n[0]*2,p[1]+n[1]*2];roads.q4(A,hp([p[0]+n[0]*0.5,p[1]+n[1]*0.5]),B,hp([q[0]+n[0]*0.5,q[1]+n[1]*0.5]),C,hp(C),E,hp(E),cPa);}
        var c1=[b[0]+n[0]*2,b[1]+n[1]*2],c2=[b[0]+(n[0]+m[0])*2,b[1]+(n[1]+m[1])*2],c3=[b[0]+m[0]*2,b[1]+m[1]*2];if(!pip([(b[0]+c2[0])/2,(b[1]+c2[1])/2],P)&&!pip(c2,P))roads.q4(b,hp(c2),c1,hp(c1),c2,hp(c2),c3,hp(c3),cPa);}});
    // outdoor stairs from the campus stairs list: stairways OpenStreetMap maps, with their rise from lidar, and the stretches the lidar flags as probable steps
    var stairG=new Geo(),cSt2=new T.Color('#9c988c'),cRi2=new T.Color('#6a665c'),cPr=new T.Color('#b98a4a');W.ctxSt=[];
    function outStair(P,col){if(P.length<2)return;var a=P[0],b=P[P.length-1],dx=b[0]-a[0],dz=b[1]-a[1],L=Math.sqrt(dx*dx+dz*dz);if(L<0.6)return;var ya=Hh(a[0],a[1]),yb=Hh(b[0],b[1]);if(pip(a,outG)||pip(b,outG)||(oo&&(pip(a,oo)||pip(b,oo))))return;if(yb<ya){var t=a;a=b;b=t;t=ya;ya=yb;yb=t;dx=-dx;dz=-dz;}
      var rise=yb-ya,n=Math.max(2,Math.round(rise/0.16)),ux=dx/L,uz=dz/L,nx=-uz*1.1,nz=ux*1.1;if(rise<0.25)return;
      for(var k=0;k<n;k++){var t0=k/n,t1=(k+1)/n,y=ya+rise*(k+1)/n,p0=[a[0]+dx*t0,a[1]+dz*t0],p1=[a[0]+dx*t1,a[1]+dz*t1];stairG.q4([p0[0]+nx,p0[1]+nz],y,[p1[0]+nx,p1[1]+nz],y,[p1[0]-nx,p1[1]-nz],y,[p0[0]-nx,p0[1]-nz],y,col);stairG.quad([p0[0]+nx,p0[1]+nz],[p0[0]-nx,p0[1]-nz],y-rise/n,y,cRi2);}
      [1,-1].forEach(function(sg){stairG.q4([a[0]+nx*sg,a[1]+nz*sg],ya-0.4,[b[0]+nx*sg,b[1]+nz*sg],yb-0.4,[b[0]+nx*sg,b[1]+nz*sg],yb+0.02,[a[0]+nx*sg,a[1]+nz*sg],ya+0.02,cRi2);});
      addPlat([[a[0]+nx,a[1]+nz],[b[0]+nx,b[1]+nz],[b[0]-nx,b[1]-nz],[a[0]-nx,a[1]-nz]],function(X,Z){var t=((X-a[0])*ux+(Z-a[1])*uz)/L;t=t<0?0:t>1?1:t;return ya+rise*t;});W.ctxSt.push([a,b]);}
    (D.ctx.steps||[]).forEach(function(q){if(!q.cov)outStair(q.p.map(M),cSt2);});(D.ctx.prob||[]).forEach(function(q){outStair(q.p.map(M),cPr);});
    G.add(stairG.mesh(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3})));
    if(BZ)BZ.pave(roads,new T.Color('#94604a'));
    // the lake in front of the building, for a point of reference
    W.ctxW=[];var lake=new Geo(),cWa=new T.Color('#4f86a8');(D.ctx.water||[]).forEach(function(wb){var P=clean(wb.p.map(M)),y=0,cx=0,cz=0;if(P.length<3)return;P.forEach(function(q){y+=Hh(q[0],q[1]);cx+=q[0];cz+=q[1];});y=y/P.length+0.15;try{lake.flat(P,y,cWa);}catch(e){return;}W.ctxW.push(P);if(wb.n){var sp=bigLabel(wb.n,false);sp.position.set(cx/P.length,y+7,cz/P.length);G.add(sp);}});
    G.add(lake.mesh(new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3})));
    G.add(ctx.mesh(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})));
    G.add(roads.mesh(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})));
    // ---- one furnished office (Jason's own, floor 1), from his photographs of 2026-11-30. The room is found by a point inside it; its number is not stored or shown.
    // Personal photographs, diplomas, posters and the flags are drawn as plain stand-ins. Furniture positions are read off the photographs by eye.
    if(level===1)(function(){var c0=M([595.12,478.08]),rm=null;f.rooms.forEach(function(r){if(pip([595.12,478.08],r.p))rm=r;});if(!rm)return;
      var X0=1e9,X1=-1e9,Z1=-1e9;rm.p.map(M).forEach(function(q){if(q[0]<X0)X0=q[0];if(q[0]>X1)X1=q[0];if(q[1]>Z1)Z1=q[1];});var Z0=Z1-3.8,OT=officeTex(),fur=new Geo(),tq={},e=0.02;
      var C=function(h){return new T.Color(h);},wood=C('#4d2622'),woodD=C('#3a1c19'),dark=C('#3a3835'),blk=C('#17181a'),grey=C('#8f949b'),sage=C('#bcd3c0'),sageD=C('#a5c0aa'),alu=C('#c3c8cb'),gold=C('#b8923f'),cream=C('#efe9d6');
      function tex(k){return tq[k]||(tq[k]=new TG());}
      function box(x0,x1,z0,z1,y0,y1,col,solid){var P=[[x0,z0],[x1,z0],[x1,z1],[x0,z1]];for(var i=0;i<4;i++)fur.quad(P[i],P[(i+1)%4],y0,y1,col);fur.q4(P[0],y1,P[1],y1,P[2],y1,P[3],y1,col);if(y0>0.03)fur.q4(P[0],y0,P[1],y0,P[2],y0,P[3],y0,col);
        if(solid)for(i=0;i<4;i++){var sg=[P[i],P[(i+1)%4]];sg.y=[-0.6,2.2];W.segs.push(sg);}}
      // a framed picture on a wall: axis 'x' = wall runs east-west at z=w, axis 'z' = wall runs north-south at x=w; d = +1 or -1, the side the room is on
      function frame(ax,w,d,a,b,y0,y1,fc,key,mat){var m=0.07,p=function(t,o){return ax==='x'?[t,w+d*o]:[w+d*o,t];};fur.quad(p(a,0.015),p(b,0.015),y0,y1,fc);if(mat)fur.quad(p(a+m,0.022),p(b-m,0.022),y0+m,y1-m,mat);
        var g=mat?m+0.07:m,flip=(ax==='x'&&d>0)||(ax==='z'&&d<0);tex(key).quad(p(flip?b-g:a+g,0.03),p(flip?a+g:b-g,0.03),y0+g,y1-g,0,1,0,1);}
      // carpet
      tex('carpet').floor(X0+e,Z0+e,X1-e,Z1-e,0.03,0.9);
      // north wall: the closet door with a framed poster over it, the glazed panel onto the outside recess, the narrow bookcase in its niche
      fur.quad([X0+0.17,Z0+0.03],[X0+1.04,Z0+0.03],0,2.08,dark);box(X0+0.92,X0+1.0,Z0+0.03,Z0+0.1,0.98,1.02,alu);var cs=[[X0+0.16,Z0],[X0+1.05,Z0]];cs.y=[-0.6,2.2];W.segs.push(cs);
      frame('x',Z0,1,X0+0.2,X0+1.0,2.14,2.7,C('#8a6a3a'),'poster');
      var gx0=X0+1.49,gx1=X0+2.35,gz=Z0+0.2;fur.quad([gx0-0.07,gz-0.01],[gx1+0.07,gz-0.01],0,2.68,alu);tex('win').quad([gx1,gz],[gx0,gz],0.08,2.04,0,1,0,0.78);tex('win').quad([gx1,gz],[gx0,gz],2.12,2.62,0,1,0.8,1);
      box(X1-1.08,X1-0.03,Z0+0.02,Z0+0.34,0,1.95,wood,true);tex('books').quad([X1-0.06,Z0+0.35],[X1-1.05,Z0+0.35],0.06,1.9,0,1,0,1);
      frame('x',Z0,1,X1-0.92,X1-0.22,2.05,2.6,blk,'art',C('#e2b93b'));
      // the visitor's chair in front of the glass
      (function(cx,cz){box(cx-0.28,cx+0.28,cz-0.25,cz+0.27,0.4,0.48,grey);box(cx-0.26,cx+0.26,cz-0.3,cz-0.24,0.48,0.9,grey);[[-0.29,-0.29],[0.25,-0.29],[-0.29,0.24],[0.25,0.24]].forEach(function(q,i){box(cx+q[0],cx+q[0]+0.045,cz+q[1],cz+q[1]+0.045,0,i<2?0.92:0.62,wood);});box(cx-0.3,cx-0.25,cz-0.29,cz+0.28,0.6,0.64,wood);box(cx+0.25,cx+0.3,cz-0.29,cz+0.28,0.6,0.64,wood);box(cx-0.3,cx+0.3,cz-0.31,cz-0.27,0.88,0.94,wood);})(X0+1.95,Z0+0.95);
      // east wall: the couch, a framed cover above it, the tall bookcase by the desk
      box(X1-0.9,X1-0.03,Z0+0.45,Z0+2.05,0,0.42,sage,true);box(X1-0.28,X1-0.03,Z0+0.45,Z0+2.05,0.42,0.84,sageD);box(X1-0.9,X1-0.03,Z0+0.45,Z0+0.62,0.42,0.6,sageD);box(X1-0.9,X1-0.03,Z0+1.88,Z0+2.05,0.42,0.6,sageD);box(X1-0.72,X1-0.38,Z0+0.75,Z0+1.05,0.42,0.86,C('#1f4a4f'));
      frame('z',X1,-1,Z0+0.9,Z0+1.45,1.5,2.2,blk,'art2',C('#f3f2ee'));
      box(X1-0.36,X1-0.03,Z0+2.12,Z0+3.02,0,1.85,wood,true);tex('books2').quad([X1-0.37,Z0+2.15],[X1-0.37,Z0+2.99],0.06,1.8,0,1,0,1);box(X1-0.3,X1-0.08,Z0+2.3,Z0+2.8,1.87,2.2,C('#d9d4c4'));
      // south wall: sit-stand desk with two screens, the degrees above it, the high window, the recycling bin by the door
      var dx0=X0+1.75,dx1=X1-0.42,dz0=Z1-0.8,dz1=Z1-0.05;box(dx0,dx1,dz0,dz1,0.74,0.78,blk,true);[dx0+0.12,dx1-0.18].forEach(function(x){box(x,x+0.06,dz0+0.3,dz0+0.36,0.06,0.74,alu);box(x-0.02,x+0.08,dz0+0.05,dz1-0.05,0,0.06,alu);});
      [[dx0+0.12,dx0+0.72,'screen'],[dx0+0.8,dx0+1.4,'screen2']].forEach(function(q){box(q[0],q[1],dz1-0.2,dz1-0.17,0.98,1.36,blk);tex(q[2]).quad([q[1]-0.02,dz1-0.205],[q[0]+0.02,dz1-0.205],1.0,1.34,0,1,0,1);box((q[0]+q[1])/2-0.03,(q[0]+q[1])/2+0.03,dz1-0.16,dz1-0.1,0.78,1.1,blk);});
      box(dx0+0.45,dx0+0.9,dz0+0.12,dz0+0.3,0.78,0.8,blk);box(dx0+0.1,dx0+0.2,dz0+0.1,dz0+0.2,0.78,1.0,C('#2f7d4f'));box(dx0-0.42,dx0-0.06,dz1-0.5,dz1-0.12,0,0.4,C('#2356b8'));
      frame('x',Z1,-1,dx0-0.05,dx0+0.55,1.5,2.1,blk,'doc',C('#9db7d6'));[0,1,2].forEach(function(k){frame('x',Z1,-1,dx0+0.68+k*0.42,dx0+1.05+k*0.42,1.5,1.95,gold,'doc',C('#e7dfc9'));});
      fur.quad([dx0+0.5,Z1-0.015],[dx0+1.5,Z1-0.015],2.25,2.62,dark);fur.quad([dx0+0.57,Z1-0.022],[dx0+1.43,Z1-0.022],2.31,2.56,C('#7d8a90'));
      // the desk chair
      (function(cx,cz){box(cx-0.24,cx+0.24,cz-0.24,cz+0.24,0.44,0.52,blk);box(cx-0.22,cx+0.22,cz-0.3,cz-0.24,0.52,1.02,blk);box(cx-0.03,cx+0.03,cz-0.03,cz+0.03,0.08,0.44,alu);box(cx-0.28,cx+0.28,cz-0.03,cz+0.03,0.03,0.08,blk);box(cx-0.03,cx+0.03,cz-0.28,cz+0.28,0.03,0.08,blk);})((dx0+dx1)/2,dz0-0.45);
      // west wall: the flags, the low bookcase with a screen on it, the air cleaner and a box, and the entry door standing open against the wall
      tex('flags').quad([X0+0.02,Z0+0.35],[X0+0.02,Z0+2.55],1.5,2.72,0,1,0,1);
      box(X0+0.03,X0+0.38,Z0+0.75,Z0+1.75,0,0.95,wood,true);tex('books3').quad([X0+0.39,Z0+1.72],[X0+0.39,Z0+0.78],0.05,0.9,0,1,0,1);box(X0+0.16,X0+0.2,Z0+0.82,Z0+1.68,0.97,1.52,blk);box(X0+0.1,X0+0.28,Z0+1.15,Z0+1.35,0.95,0.97,blk);
      box(X0+0.05,X0+0.3,Z0+2.0,Z0+2.25,0,0.6,C('#f2f2ef'));box(X0+0.05,X0+0.35,Z0+2.32,Z0+2.7,0,0.36,C('#c59a62'));
      var lx=X0+0.09,lz0=Z1-0.9,lz1=Z1-0.03;box(lx-0.045,lx,lz0,lz1,0,2.08,dark);fur.quad([lx+0.006,lz0+0.1],[lx+0.006,lz0+0.2],0.95,1.9,C('#7d8a90'));box(lx,lx+0.07,lz0+0.07,lz0+0.2,0.96,1.0,alu);
      tex('hours').quad([lx+0.008,lz1-0.12],[lx+0.008,lz1-0.5],1.05,1.6,0,1,0,1);
      [[0.3,1.72,'#6f8fb5'],[0.32,1.36,'#8aa873'],[0.3,0.72,'#c9b28a'],[0.6,1.75,'#a9967a'],[0.62,0.62,'#e9e6dc'],[0.14,0.55,'#e9e6dc'],[0.06,1.25,'#b56a5a']].forEach(function(q){fur.quad([lx+0.007,lz1-q[0]],[lx+0.007,lz1-q[0]-0.2],q[1],q[1]+0.15,C(q[2]));});
      // the same glazed panel seen from the outside recess
      fur.quad([gx0,Z0-0.14],[gx1,Z0-0.14],0.05,2.62,C('#3d5560'));
      G.add(fur.mesh(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})));for(var k in tq){var mm=tq[k].mesh(new T.MeshBasicMaterial(k==='carpet'?{map:OT[k],side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-6}:k==='flags'?{map:OT[k],side:T.DoubleSide,transparent:true,alphaTest:0.5}:{map:OT[k],side:T.DoubleSide}));if(k==='carpet')mm.renderOrder=2;G.add(mm);}})();
    var lam=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    G.add(floors.mesh(lam));G.add(walls.mesh(lam));G.add(shell.mesh(lam));G.add(ceil.mesh(new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})));
    G.add(SK.O.mesh(TX.mO));G.add(SK.W.mesh(TX.mW));G.add(SK.G.mesh(TX.mG));G.add(SK.G2.mesh(TX.mG2));G.add(sofG.mesh(new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})));
    var tm=tiles.mesh(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));tm.renderOrder=1;G.add(tm);
    var eg=new T.BufferGeometry();eg.setAttribute('position',new T.Float32BufferAttribute(edges,3));G.add(new T.LineSegments(eg,new T.LineBasicMaterial({color:0x8d887b})));
    // the ground: a coarse grid (6 m) across the area and a fine one (1 m) round the building, with the wings cut out and a contour line every 2 m
    if(DEM){var cLo=new T.Color('#58724d'),cHi=new T.Color('#a3b384'),cont=[],CI2=2;
      var gcol=function(h){var t=(h+F-DEM.lo)/(DEM.hi-DEM.lo);t=t<0?0:t>1?1:t;return [cLo.r+(cHi.r-cLo.r)*t,cLo.g+(cHi.g-cLo.g)*t,cLo.b+(cHi.b-cLo.b)*t];};
      var grid=function(nx,nz,X,Z,skip){var pos=new Float32Array(nx*nz*3),col=new Float32Array(nx*nz*3),ins=new Uint8Array(nx*nz),idx=[],a,b,k;
        for(b=0;b<nz;b++)for(a=0;a<nx;a++){k=b*nx+a;var x=X(a),z=Z(b),h=Hh(x,z),c=gcol(h);if(BZ&&BZ.under(x,z))h-=2.2;pos[k*3]=x;pos[k*3+1]=h;pos[k*3+2]=z;col[k*3]=c[0];col[k*3+1]=c[1];col[k*3+2]=c[2];if(skip===true)ins[k]=(pip([x,z],outG)||(oo&&pip([x,z],oo)))?1:0;}
        var tri=function(p,q,r){if(ins[p]||ins[q]||ins[r])return;idx.push(p,q,r);var y=[pos[p*3+1]+F,pos[q*3+1]+F,pos[r*3+1]+F],v=[p,q,r],lo=Math.min(y[0],y[1],y[2]),hi=Math.max(y[0],y[1],y[2]);for(var Lv=Math.ceil(lo/CI2)*CI2;Lv<hi;Lv+=CI2){var pt=[];for(var e=0;e<3;e++){var u=v[e],w=v[(e+1)%3],yu=y[e],yw=y[(e+1)%3];if((yu<Lv)!==(yw<Lv)){var t=(Lv-yu)/(yw-yu);pt.push(pos[u*3]+(pos[w*3]-pos[u*3])*t,Lv-F+0.09,pos[u*3+2]+(pos[w*3+2]-pos[u*3+2])*t);}}if(pt.length===6)for(e=0;e<6;e++)cont.push(pt[e]);}};
        for(b=0;b<nz-1;b++)for(a=0;a<nx-1;a++){if(typeof skip==='function'&&skip(a,b))continue;k=b*nx+a;tri(k,k+nx,k+1);tri(k+1,k+nx,k+nx+1);}
        var g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('color',new T.BufferAttribute(col,3));g.setIndex(idx);g.computeVertexNormals();G.add(new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})));};
      grid(gw.nx,gw.ny,Xn,Zn,function(a,b){return a>=i0&&a<i1&&b>=j0&&b<j1;});
      var SUB=6,fs=CS/SUB;grid((i1-i0)*SUB+1,(j1-j0)*SUB+1,function(a){return FRc[0]+a*fs;},function(b){return FRc[1]+b*fs;},true);
      var cg=new T.BufferGeometry();cg.setAttribute('position',new T.Float32BufferAttribute(cont,3));G.add(new T.LineSegments(cg,new T.LineBasicMaterial({color:0x5f7656})));
    }else{var gs=new T.Shape([new T.Vector2(-765,752),new T.Vector2(835,752),new T.Vector2(835,-848),new T.Vector2(-765,-848)]);[out].concat(ow?[oo]:[]).forEach(function(P){gs.holes.push(new T.Path(clean(P).map(function(q){return new T.Vector2(q[0],-q[1]);})));});
      var gr=new T.Mesh(new T.ShapeGeometry(gs),new T.MeshLambertMaterial({color:0x8fa27c,side:T.DoubleSide}));gr.rotation.x=-Math.PI/2;gr.position.y=-0.02;G.add(gr);}
    W.out=out;start();sync();}

  // start outside the exterior door nearest a posted exit; upper floors with no outside door start at the stairs
  function clearAhead(m,n){for(var d=2;d<=90;d+=1.5){var p=[m[0]+n[0]*d,m[1]+n[1]*d];for(var i=0;i<W.obst.length;i++)if(pip(p,W.obst[i]))return d-1.5;}return 90;}
  function start(){var f=W.floor,best=null,bs=-1e9,ex=f.exits.map(M);W.goBusy=false;
    if(W.drone&&W.started){W.spawn=null;W.dy+=(W.relPrev||0)-(W.rel||0);hud.textContent=DRONE_HELP;return;}W.started=true;
    if(W.spawn){var sp=W.spawn,how='';W.spawn=null;W.pitch=0;W.h=EYE;W.land=true;W.s=0;
      if(sp.mode==='door'){W.x=sp.x;W.z=sp.z;W.s=W.surf(sp.x,sp.z,sp.s===undefined?0:sp.s);how='This door is on floor '+f.level+', which is now the floor shown. Keep walking to go in.';}
      else if(sp.mode==='gallery'){W.x=sp.x;W.z=sp.z;how='You are on the gallery outside floor '+f.level+'. Its doors are in the wall beside you.';}
      else{var tgt=null,bd=1e9;W.rooms.forEach(function(o){if(o.r.c!==sp.mode||!o.c)return;var d=Math.hypot(o.c[0]-sp.x,o.c[1]-sp.z);if(d<bd){bd=d;tgt=o;}});
        if(tgt&&sp.mode==='stair'&&bd<12){W.x=tgt.c[0];W.z=tgt.c[1];how='You took the stairs to floor '+f.level+'.';}
        else if(sp.mode==='stair'){var fd=false;for(var rr=0;rr<=30&&!fd;rr+=1)for(var a2=0;a2<12&&!fd;a2++){var q2=[sp.x+Math.cos(a2*Math.PI/6)*rr,sp.z+Math.sin(a2*Math.PI/6)*rr];W.rooms.forEach(function(o){if(!fd&&o.r.c==='corr'&&pip(q2,o.P)){W.x=q2[0];W.z=q2[1];fd=true;}});}if(!fd){W.x=tgt?tgt.c[0]:sp.x;W.z=tgt?tgt.c[1]:sp.z;}how='You took the stairs to floor '+f.level+'. This stairwell is not marked on the floor '+f.level+' plan, so you are in the nearest corridor.';}
        else if(tgt){var r=Math.max(tgt.bb[2]-tgt.bb[0],tgt.bb[3]-tgt.bb[1])/2+0.9,done=false;for(var a=0;a<16&&!done;a++){var q=[tgt.c[0]+Math.cos(a*Math.PI/8)*r,tgt.c[1]+Math.sin(a*Math.PI/8)*r];W.rooms.forEach(function(o){if(!done&&o.r.c==='corr'&&pip(q,o.P)){W.x=q[0];W.z=q[1];done=true;}});}if(!done){W.x=sp.x;W.z=sp.z;}how='You took the elevator to floor '+f.level+'.';}
        else{W.x=sp.x;W.z=sp.z;how='You are on floor '+f.level+'.';}}
      W.startMsg=how;hud.textContent=how+' Move with W A S D or the arrow keys, drag to look, hold Shift to run. The Speed button makes every step longer.';return;}
    var want=['ground','gallery','deck'].filter(function(k){return W.ext.some(function(g){return g.kind===k;});})[0];W.ext.forEach(function(g){if(g.kind!==want)return;var m=g.m,d=30;ex.forEach(function(e){var dd=Math.hypot(e[0]-m[0],e[1]-m[1]);if(dd<d)d=dd;});var cl=clearAhead(m,g.n),mn=f.main?M(f.main):null,sc=cl-0.4*d+(g.dk&&g.dk.br?40:0)+(mn&&Math.hypot(m[0]-mn[0],m[1]-mn[1])<3?25:0);if(sc>bs){bs=sc;best={m:m,n:g.n,cl:cl,g:g};}});
    if(best){var onDeck=best.g.kind!=='ground',back=onDeck?(best.g.dk?Math.min(2.4,best.g.dk.len-0.8):1.3):Math.max(5,Math.min(12,best.cl-4));W.gx=best.m[0]+best.n[0]*back;W.gz=best.m[1]+best.n[1]*back;W.x=best.m[0]+best.n[0]*95;W.z=best.m[1]+best.n[1]*95;W.yaw=Math.atan2(best.n[0],best.n[1]);W.pitch=-0.5;W.h=52;W.land=false;W.startMsg='You start in the air looking at Colvard '+f.wing+', so you can see where it sits on the hill; nearby buildings are labelled and the ground has a contour line every 2 m. '+(onDeck?'Floor '+f.level+' has no door at ground level, so pressing W or the up arrow brings you down onto the gallery outside one of its doors, above the breezeway. The stairs down to the paving are beside the bridges.':'Press W or the up arrow to come down to the ground '+Math.round(back)+' m from the door of floor '+f.level+', then walk straight ahead.');}
    else{var st=W.rooms.filter(function(o){return o.r.c==='corr';})[0]||W.rooms[0],cx=0,cz=0;st.P.forEach(function(q){cx+=q[0];cz+=q[1];});W.x=cx/st.P.length;W.z=cz/st.P.length;W.yaw=0;W.pitch=0;W.h=EYE;W.land=true;W.s=0;W.startMsg='Floor '+f.level+' has no door to the outside on its plan, so you start in the corridor.';}
    W.s=W.surf(W.x,W.z,1e9);
    hud.textContent=W.startMsg+' Move with W A S D or the arrow keys, drag to look, hold Shift to run. The Speed button makes every step longer.';}

  function collide(){for(var it=0;it<3;it++){for(var i=0;i<W.segs.length;i++){var s=W.segs[i];if(s.y&&(W.s<s.y[0]||W.s>s.y[1]))continue;var a=s[0],b=s[1],dx=b[0]-a[0],dy=b[1]-a[1],t=((W.x-a[0])*dx+(W.z-a[1])*dy)/((dx*dx+dy*dy)||1);t=t<0?0:t>1?1:t;var px=a[0]+t*dx,pz=a[1]+t*dy,ex=W.x-px,ez=W.z-pz,d=Math.sqrt(ex*ex+ez*ez);if(d<RAD&&d>1e-6){W.x=px+ex/d*RAD;W.z=pz+ez/d*RAD;}}}}

  function whereAmI(){var p=[W.x,W.z];if(!pip(p,W.out)||W.s<-2.5){if(DEM&&W.s-W.terrain(W.x,W.z)>0.7)return (W.bz&&W.x>W.bz.x0&&W.x<W.bz.x1&&W.z>W.bz.zN&&W.z<W.bz.zS?'Breezeway':'Outside')+' · on a walkway or stair, '+Math.round((W.s-W.terrain(W.x,W.z))*3.28084)+' ft above the ground';if(W.bz&&W.x>W.bz.x0&&W.x<W.bz.x1&&W.z>W.bz.zN&&W.z<W.bz.zS)return 'Breezeway between the wings · ground level';return DEM?'Outside · ground here is '+Math.round(W.groundAt(W.x,W.z)*3.28084)+' ft above sea level':'Outside';}for(var i=W.rooms.length-1;i>=0;i--){var o=W.rooms[i];if(pip(p,o.P)){var r=o.r;if(r.s){var x=CI.nowIn(r.n,CI.state.day,CI.state.t);return 'Room '+r.n+(x.on.length?' · '+x.on.map(function(m){return m[1];}).join(', ')+' · '+x.n+' of '+x.cap+' seats':' · empty now');}if(r.n)return 'Room '+r.n+' · '+CI.CATN[r.c].toLowerCase();return CI.CATN[r.c];}}return 'Corridor';}

  var goBox=document.getElementById('wgo');
  function go(level,mode){var L0=W.floor&&DEM?DEM.levels[W.floor.level]:0,L1=DEM?DEM.levels[level]:0;W.spawn={mode:mode,x:W.x,z:W.z,s:W.s+L0-L1};var b=document.querySelector('.fl[data-l="'+level+'"]');if(b)b.click();}
  function goOptions(){var p=[W.x,W.z],opts=[],i;if(!W.land||W.h>EYE+0.5)return opts;
    if(pip(p,W.out)&&W.s>-3&&W.s<9){for(i=0;i<W.rooms.length;i++){var o=W.rooms[i];if(!o.c)continue;if(o.r.c==='stair'&&pip(p,o.P)){if(W.upL!==null)opts.push([W.upL,'stair','Stairs up to floor '+W.upL]);if(W.dnL!==null)opts.push([W.dnL,'stair','Stairs down to floor '+W.dnL]);break;}
        if(o.r.c==='elev'&&Math.abs(W.s)<0.5){var near=false;for(var e=0;e<o.P.length&&!near;e++)if(dseg(p,o.P[e],o.P[(e+1)%o.P.length])<1.8)near=true;if(near){W.wingL.forEach(function(l){if(l!==W.floor.level)opts.push([l,'elev','Elevator to floor '+l]);});break;}}}}
    else{(W.gal||[]).forEach(function(g){if(g.level!==W.floor.level&&Math.abs(W.s-g.L)<0.6&&pip(p,g.P))opts.push([g.level,'gallery','Go in at floor '+g.level]);});
      (W.xd||[]).forEach(function(g){if(Math.abs(W.s-g.L)<1.6&&pip(p,g.P)&&!opts.some(function(o){return o[0]===g.level;}))opts.push([g.level,'door','Go in at floor '+g.level]);});}
    return opts;}
  function drawGo(){if(!goBox)return;var opts=goOptions(),key=opts.map(function(o){return o[0]+o[1];}).join('|');if(key===W.goKey)return;W.goKey=key;goBox.innerHTML='';opts.forEach(function(o){var b=document.createElement('button');b.type='button';b.className='act';b.textContent=o[2];b.addEventListener('click',function(){go(o[0],o[1]);});goBox.appendChild(b);});}
  function sync(){if(!W.ready||!W.sched)return;W.sched.forEach(function(o){var x=CI.nowIn(o.r.n,CI.state.day,CI.state.t),fr=x.cap?x.n/x.cap:0;o.mat.color.set(css(fr<=0?'--h0':fr<.3?'--h1':fr<.6?'--h2':fr<.85?'--h3':'--h4'));var n=Math.min(o.n,x.n);o.im.count=Math.round(n*(o.K||1));o.hm.count=n;if(o.tm){o.tm.visible=n>0;o.th.visible=n>0;}});}

  function drawMini(){var c=mini,w=c.width,h=c.height,x=c.getContext('2d'),P=W.out,inside=pip([W.x,W.z],P),bb=[1e9,1e9,-1e9,-1e9],pad=inside?10:0;
    if(inside)P.forEach(function(q){if(q[0]<bb[0])bb[0]=q[0];if(q[1]<bb[1])bb[1]=q[1];if(q[0]>bb[2])bb[2]=q[0];if(q[1]>bb[3])bb[3]=q[1];});else bb=[W.x-150,W.z-103,W.x+150,W.z+103];
    var k=Math.min((w-18)/(bb[2]-bb[0]+2*pad),(h-18)/(bb[3]-bb[1]+2*pad)),X=function(q){return 9+(q[0]-bb[0]+pad)*k;},Y=function(q){return 9+(q[1]-bb[1]+pad)*k;};
    function poly(Q){x.beginPath();Q.forEach(function(q,i){if(i)x.lineTo(X(q),Y(q));else x.moveTo(X(q),Y(q));});x.closePath();}
    x.clearRect(0,0,w,h);x.fillStyle=inside?'rgba(255,255,255,.88)':'rgba(214,226,204,.94)';x.fillRect(0,0,w,h);
    if(!inside){x.save();x.beginPath();x.rect(0,0,w,h);x.clip();x.strokeStyle='#8d8f8c';x.lineWidth=2.2;W.ctxS.forEach(function(Q){x.beginPath();Q.forEach(function(q,i){if(i)x.lineTo(X(q),Y(q));else x.moveTo(X(q),Y(q));});x.stroke();});x.fillStyle='#7fa9c4';(W.ctxW||[]).forEach(function(Q){poly(Q);x.fill();});x.fillStyle='#bdb7a8';W.ctxB.forEach(function(Q){poly(Q);x.fill();});x.strokeStyle='#c4302b';x.lineWidth=2.4;(W.ctxSt||[]).forEach(function(Q){x.beginPath();x.moveTo(X(Q[0]),Y(Q[0]));x.lineTo(X(Q[1]),Y(Q[1]));x.stroke();});if(W.obst[0]&&W.obst[0]!==W.ctxB[0]){poly(W.obst[0]);x.fillStyle='#a37f61';x.fill();}}
    poly(P);x.fillStyle=inside?'#e9e6dc':'#005035';x.fill();x.strokeStyle='#59635d';x.lineWidth=1.2;x.stroke();
    if(inside)W.sched.forEach(function(o){poly(o.r.p.map(M));x.fillStyle='#'+o.mat.color.getHexString();x.fill();x.strokeStyle='#005035';x.lineWidth=.8;x.stroke();});
    var px=X([W.x,W.z]),py=Y([W.x,W.z]),fx=-Math.sin(W.yaw),fz=-Math.cos(W.yaw);x.fillStyle='#c4302b';x.beginPath();x.moveTo(px+fx*9,py+fz*9);x.lineTo(px-fz*4.5-fx*4,py+fx*4.5-fz*4);x.lineTo(px+fz*4.5-fx*4,py-fx*4.5-fz*4);x.closePath();x.fill();if(!inside)x.restore();}

  // drone: the camera flies free of the floor and passes through walls. The tour circles both wings, then flies the length of the breezeway under the canopy.
  var DRONE_HELP='Drone: W and S fly where you look, A and D slide sideways, E or Space climbs, Q or C descends, hold Shift to go faster, drag to look. Tour flies a set route; any key takes over.';
  function tourAt(t){var b=W.bz||{x0:0,x1:68,zN:48,zS:63},cx=(b.x0+b.x1)/2,cz=(b.zN+b.zS)/2,rel=W.rel||0,T1=48,T2=24,u=t%(T1+T2);
    if(u<T1){var a=Math.PI+u/T1*Math.PI*2,x=cx+Math.cos(a)*100,z=cz+Math.sin(a)*92,y=42-rel;return {x:x,z:z,y:y,yaw:Math.atan2(-(cx-x),-(cz-z)),pitch:-Math.atan2(y-(6-rel),Math.hypot(cx-x,cz-z))};}
    var v=(u-T1)/T2,up=v<0.18?(1-v/0.18):v>0.82?(v-0.82)/0.18:0;return {x:b.x0-50+(b.x1-b.x0+100)*v,z:cz-0.05,y:4.4+up*16-rel,yaw:-Math.PI/2,pitch:-0.3*up};}
  function setTour(on){W.tour=!!on;if(on)W.tt=0;var tb=document.getElementById('wtour');if(tb)tb.textContent=on?'Stop tour':'Tour';}
  function setDrone(on){var db=document.getElementById('wdrone'),tb=document.getElementById('wtour'),pd=document.getElementById('wdr');if(on){W.dy=W.s+W.h;W.drone=true;W.land=true;hud.textContent=DRONE_HELP;}
    else{W.drone=false;setTour(false);W.gx=W.x;W.gz=W.z;W.land=true;W.s=W.surf(W.x,W.z,W.dy);W.h=Math.max(EYE,W.dy-W.s);W.pitch=Math.max(-0.4,Math.min(0.4,W.pitch));hud.textContent='Landed. Move with W A S D or the arrow keys, drag to look, hold Shift to run.';}
    if(db)db.textContent=on?'Land':'Drone';if(tb)tb.hidden=!on;if(pd)pd.style.display=on?'grid':'none';}
  function frame(ts){if(!W.on)return;W.raf=requestAnimationFrame(frame);var dt=Math.min(0.06,(ts-W.last)/1000||0.016);W.last=ts;var k=W.keys,sp=(k.shift?2.6:1)*(W.speed||1)*(pip([W.x,W.z],W.out)?3:7)*dt,fx=-Math.sin(W.yaw),fz=-Math.cos(W.yaw),mv=0,st=0;
    if(k.w||k.up)mv+=1;if(k.s||k.down)mv-=1;if(k.a)st-=1;if(k.d)st+=1;if(k.left)W.yaw+=1.9*dt;if(k.right)W.yaw-=1.9*dt;
    if(W.drone){var ds=(k.shift?3:1)*(W.speed||1)*14*dt,cp=Math.cos(W.pitch);
      if(W.tour&&(mv||st||k.rise||k.sink||k.left||k.right))setTour(false);
      if(W.tour){W.tt=(W.tt||0)+dt*(W.speed||1);var tg=tourAt(W.tt),e2=Math.min(1,dt*1.6),dyw=tg.yaw-W.yaw;while(dyw>Math.PI)dyw-=2*Math.PI;while(dyw<-Math.PI)dyw+=2*Math.PI;W.x+=(tg.x-W.x)*e2;W.z+=(tg.z-W.z)*e2;W.dy+=(tg.y-W.dy)*e2;W.yaw+=dyw*e2;W.pitch+=(tg.pitch-W.pitch)*e2;}
      else{if(mv){W.x+=fx*cp*mv*ds;W.z+=fz*cp*mv*ds;W.dy+=Math.sin(W.pitch)*mv*ds;}if(st){W.x+=-fz*st*ds;W.z+=fx*st*ds;}if(k.rise)W.dy+=ds*0.7;if(k.sink)W.dy-=ds*0.7;}
      if(!pip([W.x,W.z],W.out)){var gm=W.terrain(W.x,W.z)+0.5;if(W.dy<gm)W.dy=gm;}
      W.cam.position.set(W.x,W.dy,W.z);W.cam.rotation.set(W.pitch,W.yaw,0,'YXZ');W.renderer.render(W.scene,W.cam);
      if(!(W.tick=(W.tick||0)+1)||W.tick%6===0){where.textContent='Drone · '+Math.max(0,Math.round((W.dy-W.terrain(W.x,W.z))*3.28084))+' ft above the ground'+(W.tour?' · tour':'');drawMini();if(goBox&&W.goKey!==''){goBox.innerHTML='';W.goKey='';}}
      return;}
    if((mv||st)&&!W.land)W.land=true;
    var down=W.land&&W.h>EYE;if(down){var q=Math.min(1,dt*3.2),h0=W.h;W.h=Math.max(EYE,W.h-(W.h-EYE+1.5)*q);var fr=(h0-W.h)/((h0-EYE)||1);W.x+=(W.gx-W.x)*fr;W.z+=(W.gz-W.z)*fr;W.pitch+=(0-W.pitch)*q;}
    if((mv||st)&&!down&&W.land){var n=Math.sqrt(mv*mv+st*st);W.x+=(fx*mv-fz*st)/n*sp;W.z+=(fz*mv+fx*st)/n*sp;if(W.h<3)collide();
      // walking into a closed door that belongs to another floor opens that floor
      if(mv>0&&W.xd&&!W.goBusy)for(var xi=0;xi<W.xd.length;xi++){var xg=W.xd[xi];if(Math.abs(W.s-xg.L)<1.6&&fx*xg.n[0]+fz*xg.n[1]<-0.45&&pip([W.x,W.z],xg.P)){W.goBusy=true;go(xg.level,'door');return;}}}
    var sf=W.surf(W.x,W.z,down?1e9:W.s);W.s+=(sf-W.s)*Math.min(1,dt*9);W.cam.position.set(W.x,W.s+W.h,W.z);W.cam.rotation.set(W.pitch,W.yaw,0,'YXZ');W.renderer.render(W.scene,W.cam);
    if(!(W.tick=(W.tick||0)+1)||W.tick%6===0){where.textContent=whereAmI();drawMini();drawGo();}}

  function size(){if(!W.renderer)return;var w=box.clientWidth,h=Math.round(Math.min(620,Math.max(300,w*0.6)));W.renderer.setSize(w,h,false);W.renderer.domElement.style.width='100%';W.renderer.domElement.style.height=h+'px';W.cam.aspect=w/h;W.cam.updateProjectionMatrix();}

  function init(){var T=window.THREE;W.scene=new T.Scene();W.scene.background=new T.Color(0xcfe3ee);W.scene.fog=new T.Fog(0xcfe3ee,150,700);
    W.cam=new T.PerspectiveCamera(72,1.6,0.08,1200);W.renderer=new T.WebGLRenderer({antialias:true});W.renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));var wv=document.getElementById('wview');wv.insertBefore(W.renderer.domElement,wv.firstChild);
    W.scene.add(new T.HemisphereLight(0xffffff,0x8a8f84,0.95));var dl=new T.DirectionalLight(0xffffff,0.45);dl.position.set(40,80,20);W.scene.add(dl);
    var cv=W.renderer.domElement,drag=null;cv.style.touchAction='none';cv.style.cursor='grab';cv.tabIndex=0;
    cv.addEventListener('pointerdown',function(e){drag={x:e.clientX,y:e.clientY};cv.setPointerCapture(e.pointerId);cv.style.cursor='grabbing';cv.focus();});
    cv.addEventListener('pointermove',function(e){if(!drag)return;W.yaw-=(e.clientX-drag.x)*0.005;W.pitch=Math.max(-1.2,Math.min(1.2,W.pitch-(e.clientY-drag.y)*0.004));drag={x:e.clientX,y:e.clientY};});
    ['pointerup','pointercancel'].forEach(function(n){cv.addEventListener(n,function(){drag=null;cv.style.cursor='grab';});});
    var KM={KeyW:'w',KeyA:'a',KeyS:'s',KeyD:'d',ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',ShiftLeft:'shift',ShiftRight:'shift',KeyE:'rise',Space:'rise',KeyQ:'sink',KeyC:'sink'};
    window.addEventListener('keydown',function(e){if(!W.on||!KM[e.code])return;var t=e.target.tagName;if(t==='INPUT'||t==='SELECT'||t==='TEXTAREA')return;W.keys[KM[e.code]]=true;if(e.code.indexOf('Arrow')===0||e.code==='Space')e.preventDefault();});
    window.addEventListener('keyup',function(e){if(KM[e.code])W.keys[KM[e.code]]=false;});
    window.addEventListener('blur',function(){W.keys={};});
    [].forEach.call(document.querySelectorAll('#wpad button, #wdr button'),function(b){var k=b.getAttribute('data-k');b.addEventListener('pointerdown',function(e){e.preventDefault();W.keys[k]=true;});['pointerup','pointerleave','pointercancel'].forEach(function(n){b.addEventListener(n,function(){W.keys[k]=false;});});});
    document.getElementById('wreset').addEventListener('click',function(){if(W.drone)setDrone(false);start();});
    var dbn=document.getElementById('wdrone'),tbn=document.getElementById('wtour');if(dbn)dbn.addEventListener('click',function(){setDrone(!W.drone);});if(tbn)tbn.addEventListener('click',function(){setTour(!W.tour);});
    cv.addEventListener('pointerdown',function(){if(W.tour)setTour(false);});
    var sb=document.getElementById('wspeed');if(sb)sb.addEventListener('click',function(){W.speed=W.speed===2?4:W.speed===4?1:2;sb.textContent='Speed '+(W.speed||1)+'×';});
    window.addEventListener('resize',size);W.ready=true;}

  function open(){W.on=true;box.style.display='';document.getElementById('plan').style.display='none';btn.textContent='Back to the plan';btn.className='act on';btn.setAttribute('aria-pressed','true');
    if(W.ready){if(!W.floor||W.floor.level!==CI.state.floor)build(CI.state.floor);size();W.last=performance.now();W.raf=requestAnimationFrame(frame);return;}
    if(W.loading)return;W.loading=true;hud.textContent='Loading the 3D engine…';
    loadScript('https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js').then(function(){W.loading=false;init();size();build(CI.state.floor);if(W.on){W.last=performance.now();W.raf=requestAnimationFrame(frame);}}).catch(function(err){W.loading=false;hud.textContent='The 3D engine could not be loaded ('+err.message+'). Check the connection and try again.';});}
  function close(){W.on=false;cancelAnimationFrame(W.raf);box.style.display='none';document.getElementById('plan').style.display='';btn.textContent='Walk in 3D';btn.className='act';btn.setAttribute('aria-pressed','false');W.keys={};}
  btn.addEventListener('click',function(){if(W.on)close();else open();});
  CI.walk={sync:sync,floor:function(){if(W.on&&W.ready)build(CI.state.floor);},state:W};
})();
