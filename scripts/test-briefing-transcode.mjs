// Optional integration test; requires FFmpeg and ffprobe on PATH.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import assert from 'node:assert/strict';
import { transcodeBriefing } from './transcode-briefing.mjs';
const exec=promisify(execFile);
const dir=await mkdtemp(join(tmpdir(),'crow-transcode-test-'));
try {
  const make=async(name,size)=>exec('ffmpeg',['-nostdin','-v','error','-f','lavfi','-i',
    'testsrc2=size='+size+':rate=24','-t','2','-c:v','libx264','-pix_fmt','yuv420p','-y',join(dir,name)],{timeout:60000});
  await make('portrait.mp4','360x640');
  const result=await transcodeBriefing(join(dir,'portrait.mp4'),dir);
  assert.equal(result.duration,2);
  const {stdout}=await exec('ffprobe',['-v','error','-show_streams','-of','json',result.video]);
  const stream=JSON.parse(stdout).streams[0];
  assert.equal(stream.codec_name,'h264');assert.equal(stream.width,720);assert.equal(stream.height,1280);
  await make('landscape.mp4','640x360');
  await assert.rejects(()=>transcodeBriefing(join(dir,'landscape.mp4'),dir),/Invalid video/);
  console.log('Portrait transcode and landscape rejection passed.');
} finally { await rm(dir,{recursive:true,force:true}); }
