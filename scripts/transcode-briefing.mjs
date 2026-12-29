import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
const exec=promisify(execFile);
export async function transcodeBriefing(input,dir) {
  const video=join(dir,'video.mp4'),poster=join(dir,'poster.jpg');
  const {stdout}=await exec('ffprobe',['-v','error','-protocol_whitelist','file,pipe',
    '-format_whitelist','mov,matroska,webm','-show_streams','-show_format','-of','json',input],
    {timeout:30000,maxBuffer:1024*1024});
  const probe=JSON.parse(stdout),stream=probe.streams.find(s=>s.codec_type==='video'&&!s.disposition?.attached_pic);
  const duration=Number(probe.format.duration);
  const rotation=Number(stream?.side_data_list?.find(x=>Number.isFinite(x.rotation))?.rotation||0);
  const rotated=Math.abs(rotation)%180===90;
  const width=rotated?stream?.height:stream?.width,height=rotated?stream?.width:stream?.height;
  if(!stream||!Number.isFinite(duration)||duration<1||duration>120||!width||!height||
    width>2160||height>3840||Math.abs(width/height-9/16)>0.025||width<180) throw new Error('Invalid video');
  await exec('ffmpeg',['-nostdin','-v','error','-protocol_whitelist','file,pipe',
    '-format_whitelist','mov,matroska,webm','-i',input,'-map','0:'+stream.index,'-map','0:a:0?',
    '-vf','scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2',
    '-c:v','libx264','-preset','fast','-crf','25','-pix_fmt','yuv420p','-c:a','aac','-b:a','96k',
    '-movflags','+faststart','-t','120','-y',video],{timeout:480000,maxBuffer:1024*1024});
  await exec('ffmpeg',['-nostdin','-v','error','-i',video,'-frames:v','1','-vf','scale=360:640','-y',poster],{timeout:30000});
  if((await stat(video)).size>40*1024*1024 || (await stat(poster)).size>4*1024*1024)
    throw new Error('Output size limit');
  return {video,poster,duration:Math.ceil(duration)};
}
