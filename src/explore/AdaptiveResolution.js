// Changes only framebuffer density. CSS/UI, models, materials and texture data stay intact.
export class AdaptiveResolution{
 constructor(renderer,{maximum=1.5,minimum=1}={}){this.renderer=renderer;this.maximum=maximum;this.minimum=Math.min(minimum,maximum);this.reset();}
 reset(){this.age=0;this.frames=0;this.duration=0;this.cooldown=0;}
 update(elapsed,{active=true}={}){
  if(!active||elapsed<=0||elapsed>.2)return;
  this.cooldown=Math.max(0,this.cooldown-elapsed);this.age+=elapsed;this.duration+=elapsed;this.frames++;
  if(this.age<2||this.frames<20)return;
  const ms=1000*this.duration/this.frames;this.age=this.duration=this.frames=0;
  if(this.cooldown)return;
  const old=this.renderer.getPixelRatio(),next=ms>22?Math.max(this.minimum,old-.25):ms<15?Math.min(this.maximum,old+.25):old;
  if(next!==old){this.renderer.setPixelRatio(next);this.cooldown=next<old?3:20;}
 }
}
