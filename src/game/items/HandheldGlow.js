const centers = new WeakMap();

function gemCenter(frame, colors) {
    let cache = centers.get(frame);
    if (!cache) { cache = new Map(); centers.set(frame,cache); }
    const key = colors.join(',');
    if (cache.has(key)) return cache.get(key);
    const canvas = document.createElement('canvas');canvas.width = frame.cutWidth;canvas.height = frame.cutHeight;
    const context = canvas.getContext('2d',{willReadFrequently:true});
    context.drawImage(frame.source.image,frame.cutX,frame.cutY,canvas.width,canvas.height,0,0,canvas.width,canvas.height);
    const { data } = context.getImageData(0,0,canvas.width,canvas.height);
    const selected = new Set(colors);let x = 0,y = 0,count = 0;
    for (let py=0;py<canvas.height;py++) for (let px=0;px<canvas.width;px++) {
        const i=(py*canvas.width+px)*4;
        if (data[i+3]>128 && selected.has((data[i]<<16)|(data[i+1]<<8)|data[i+2])) {
            x+=px+0.5;y+=py+0.5;count++;
        }
    }
    const center=count ? {x:x/count,y:y/count} : null;cache.set(key,center);return center;
}

export function createHandheldGlow(scene,container,sprite,getItem) {
    const glow=scene.add.graphics();container.add(glow);
    const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const draw=()=>{
        const settings=getItem()?.handEffect;
        const center=settings && gemCenter(sprite.frame,settings.colors);
        glow.setVisible(Boolean(sprite.visible && center));
        if (!glow.visible) return;
        const time=reduced ? 0 : scene.time.now;
        const pulse=(Math.sin(time/620)+1)/2;
        const x=sprite.flipX ? sprite.width-center.x : center.x;
        glow.setPosition(sprite.x+(x-sprite.displayOriginX)*sprite.scaleX,
            sprite.y+(center.y-sprite.displayOriginY)*sprite.scaleY);
        glow.setScale(Math.abs(sprite.scaleX),Math.abs(sprite.scaleY));
        glow.setData('handEffectColor',settings.color);
        const spriteIndex=container.getIndex(sprite),glowIndex=container.getIndex(glow);
        const targetIndex=spriteIndex+(glowIndex>spriteIndex ? 1 : 0);
        if (targetIndex!==glowIndex) container.moveTo(glow,targetIndex);
        glow.clear();
        for (const [radius,alpha] of [[12,0.07],[8,0.13],[5,0.18]]) {
            const size=radius+Math.round(pulse);
            glow.fillStyle(settings.color,alpha);
            glow.fillRect(-size+3,-size,size*2-6,size*2);
            glow.fillRect(-size,-size+3,3,size*2-6);
            glow.fillRect(size-3,-size+3,3,size*2-6);
        }
        for(let i=0;i<4;i++) {
            const angle=time/1600+i*Math.PI/2;
            const px=Math.round(Math.cos(angle)*(10+i%2*3)),py=Math.round(Math.sin(angle)*10);
            const alpha=reduced ? 0.6 : 0.3+0.7*Math.max(0,Math.sin(time/420+i*1.8));
            glow.fillStyle(i%2 ? 0xffffff : settings.color,alpha);
            glow.fillRect(px-2,py,5,1).fillRect(px,py-2,1,5);
        }
        const glint=reduced ? 0.4 : Math.max(0,Math.sin(time/330));
        glow.fillStyle(0xffffff,glint*0.75).fillRect(-1,-2,2,3);
    };
    scene.events.on('prerender',draw);
    glow.once('destroy',()=>scene.events.off('prerender',draw));
    sprite.once('destroy',()=>glow.destroy());
    draw();return glow;
}
