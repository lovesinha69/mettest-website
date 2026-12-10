const done=arguments[arguments.length-1];
(async()=>{
  await document.fonts.ready;
  const views={};
  const nextFrame=()=>new Promise(requestAnimationFrame);
  const rect=r=>[r.width,r.height].map(v=>+v.toFixed(3));
  async function measure(key,img,box=img){
    if(img.tagName==='IMG'){
      img.loading='eager';
      await img.decode();
    }
    const i=img.getBoundingClientRect(),b=box.getBoundingClientRect();
    if(!b.width)return views[key]={hidden:true};
    const cs=getComputedStyle(img),bs=getComputedStyle(box);
    const isVideo=img.tagName==='VIDEO';
    if(!isVideo && (!i.width||!i.height||!img.naturalWidth))throw Error('empty image '+key);
    views[key]={source:new URL(img.currentSrc||img.querySelector('source')?.src,location.href).pathname.split('/').pop(),
      frame:rect(b),image:rect(i),offset:[i.left-b.left,i.top-b.top].map(v=>+v.toFixed(3)),
      fit:cs.objectFit,position:cs.objectPosition,transform:cs.transform,origin:cs.transformOrigin,
      overflow:[bs.overflowX,bs.overflowY],radius:bs.borderRadius};
  }
  for(const [idx,img] of [...document.images].entries()){
    if(img.id==='lightboxImg'||img.closest('.sector'))continue;
    if(img.closest('.sector-tab') && !img.offsetWidth){views['img-'+idx]={hidden:true};continue}
    await measure('img-'+idx,img,img.closest('.leader-photo,.about-photo-thumb,[data-yt-id],.opening figure')||img);
  }
  const video=document.querySelector('#heroVideo');
  if(video)await measure('hero-video',video,video.closest('.hero'));
  const sectors=[...document.querySelectorAll('.sector')];
  for(const [idx,p] of sectors.entries()){
    const select=document.querySelector('#sector-choice');
    select.selectedIndex=idx;select.dispatchEvent(new Event('change'));
    const img=p.querySelector('.viewport img');
    img.loading='eager';await img.decode();await nextFrame();
    for(const [j,b] of [...p.querySelectorAll('.detail-controls button')].entries()){
      b.click();await nextFrame();
      p.getAnimations({subtree:true}).forEach(a=>{if(Number.isFinite(a.effect.getTiming().iterations))a.finish()});
      await nextFrame();await measure(p.id+'-'+j,img,p.querySelector('.viewport'));
    }
  }
  if(document.querySelector('#aboutGallery')){
    for(let i=0;i<10;i++){
      openLightbox(i);await measure('enlarged-'+i,document.querySelector('#lightboxImg'));closeLightbox();
    }
  }
  const result={views,window:[innerWidth,innerHeight,devicePixelRatio],ua:navigator.userAgent};
  // Timing is diagnostic. Hosted machines can slow down under load.
  if(video){
    const originalY=scrollY;
    const gaps=[];
    let previous;
    for(let i=0;i<60;i++){
      const now=await nextFrame();
      if(previous!==undefined)gaps.push(now-previous);
      previous=now;
      scrollTo({top:i*8,behavior:'instant'});
    }
    scrollTo({top:originalY,behavior:'instant'});
    gaps.sort((a,b)=>a-b);
    result.heroScrollMs={median:gaps[Math.floor(gaps.length/2)],p95:gaps[Math.floor(gaps.length*.95)]};
  }
  return result;
})().then(done,e=>done({error:String(e)}));
