import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
const exec=promisify(execFile);
// Child tools need no application credentials or Node runtime options.
export function mediaChildEnv(source=process.env) {
  const result={};
  for(const name of ['PATH','Path','SystemRoot','WINDIR','TEMP','TMP','TMPDIR']) {
    if(source[name]!==undefined) result[name]=source[name];
  }
  return result;
}
export async function transcodeBriefing(input,dir,{signal}={}) {
  const video=join(dir,'video.mp4'),poster=join(dir,'poster.jpg');
  const env=mediaChildEnv();
  const {stdout}=await exec('ffprobe',['-v','error','-max_alloc','268435456','-threads','2','-protocol_whitelist','file,pipe',
    '-format_whitelist','mov,matroska,webm','-show_streams','-show_format','-of','json',input],
    {timeout:30000,maxBuffer:1024*1024,signal,env});
  const probe=JSON.parse(stdout),stream=probe.streams.find(s=>s.codec_type==='video'&&!s.disposition?.attached_pic);
  const duration=Number(probe.format.duration);
  const rotation=Number(stream?.side_data_list?.find(x=>Number.isFinite(x.rotation))?.rotation||0);
  const rotated=Math.abs(rotation)%180===90;
  const width=rotated?stream?.height:stream?.width,height=rotated?stream?.width:stream?.height;
  if(!stream||!Number.isFinite(duration)||duration<1||duration>120||!width||!height||
    width>2160||height>3840||Math.abs(width/height-9/16)>0.025||width<180) throw new Error('Invalid video');
  await exec('ffmpeg',['-nostdin','-v','error','-max_alloc','268435456','-filter_threads','2','-threads','2','-protocol_whitelist','file,pipe',
    '-format_whitelist','mov,matroska,webm','-i',input,'-map','0:'+stream.index,'-map','0:a:0?',
    '-vf','scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2',
    '-c:v','libx264','-preset','fast','-crf','25','-pix_fmt','yuv420p','-c:a','aac','-b:a','96k',
    '-threads','2','-movflags','+faststart','-t','120','-fs','41943041','-y',video],
    {timeout:360000,maxBuffer:1024*1024,signal,env});
  await exec('ffmpeg',['-nostdin','-v','error','-max_alloc','268435456','-threads','2','-i',video,'-frames:v','1','-vf','scale=360:640','-y',poster],{timeout:30000,signal,env});
  if((await stat(video)).size>=40*1024*1024 || (await stat(poster)).size>4*1024*1024)
    throw new Error('Output size limit');
  const output=await exec('ffprobe',['-v','error','-max_alloc','268435456','-threads','2',
    '-protocol_whitelist','file,pipe','-show_entries','format=duration:stream=codec_type,codec_name,width,height',
    '-of','json',video],{timeout:30000,maxBuffer:1024*1024,signal,env});
  const verified=JSON.parse(output.stdout),v=verified.streams.find(s=>s.codec_type==='video');
  const outDuration=Number(verified.format.duration);
  if(!v||v.codec_name!=='h264'||v.width!==720||v.height!==1280||
    verified.streams.some(s=>s.codec_type==='audio'&&s.codec_name!=='aac')||
    !Number.isFinite(outDuration)||outDuration>120.5||Math.abs(outDuration-duration)>1)
    throw new Error('Invalid output');
  return {video,poster,duration:Math.ceil(duration)};
}
