// Shared by the live broadcaster and future classroom presentation controls.
export function fitRect(sw,sh,x,y,w,h) {
  if(!sw||!sh) return {x,y,width:w,height:h};
  const scale=Math.min(w/sw,h/sh), width=sw*scale,height=sh*scale;
  return {x:x+(w-width)/2,y:y+(h-height)/2,width,height};
}
function drawFit(ctx,video,x,y,w,h) {
  const r=fitRect(video.videoWidth,video.videoHeight,x,y,w,h);
  if(video.readyState>=2) ctx.drawImage(video,r.x,r.y,r.width,r.height);
}
export class ScreenShareController {
  constructor(participant,onEnded) { this.participant=participant;this.onEnded=onEnded;this.pubs=[]; }
  async capture(deviceId,systemAudio=true) {
    this.display=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:15},audio:systemAudio});
    this.display.getVideoTracks()[0].addEventListener('ended',()=>this.onEnded(),{once:true});
    this.deviceId=deviceId;
  }
  async clearPublications() {
    for(const track of this.pubs.splice(0)) { try {await this.participant.unpublishTrack(track,false);} catch { /* already gone */ } }
    if(this.canvasTrack) {this.canvasTrack.stop();this.canvasTrack=null;}
    if(this.frame) {clearInterval(this.frame);this.frame=null;}
  }
  async layout(mode) {
    if(!this.display?.active) throw Error('Start screen sharing first.');
    await this.clearPublications();
    let video=this.display.getVideoTracks()[0];
    if(mode!=='screen') {
      if(!this.camera) this.camera=await navigator.mediaDevices.getUserMedia({video:this.deviceId?{deviceId:{exact:this.deviceId}}:true,audio:false});
      const screen=document.createElement('video'), camera=document.createElement('video');
      screen.muted=camera.muted=true;screen.srcObject=this.display;camera.srcObject=this.camera;
      await Promise.all([screen.play(),camera.play()]);
      const canvas=document.createElement('canvas');canvas.width=1920;canvas.height=1080;
      const ctx=canvas.getContext('2d');
      const draw=()=>{
        ctx.fillStyle='#10131e';ctx.fillRect(0,0,1920,1080);
        if(mode==='side') {drawFit(ctx,screen,0,0,1440,1080);drawFit(ctx,camera,1450,0,470,1080);}
        else {drawFit(ctx,screen,0,0,1920,1080);ctx.fillStyle='#10131e';ctx.fillRect(1510,800,400,270);drawFit(ctx,camera,1515,805,390,260);}
      };draw();
      // Animation frames stop in background tabs while a shared window is foregrounded.
      this.frame=setInterval(draw,1000/15);
      video=this.canvasTrack=canvas.captureStream(15).getVideoTracks()[0];
    }
    await this.participant.publishTrack(video,{source:'screen_share',videoEncoding:{maxBitrate:3500000,maxFramerate:15}});this.pubs.push(video);
    const audio=this.display.getAudioTracks()[0];
    if(audio) {await this.participant.publishTrack(audio,{source:'screen_share_audio'});this.pubs.push(audio);}
  }
  async stop() {
    await this.clearPublications();
    this.display?.getTracks().forEach(t=>t.stop());this.camera?.getTracks().forEach(t=>t.stop());
    this.display=this.camera=null;
  }
}
