import { describe, it, expect } from 'vitest';
import { briefingUploadLimit } from '../../supabase/functions/_shared/upload-limits.js';

describe('briefing upload admission',()=>{
  it('defaults to the free-plan file limit for missing or invalid configuration',()=>{
    for(const value of [undefined,'','invalid','-1','0']) expect(briefingUploadLimit(value)).toBe(50*1024*1024);
  });
  it('accepts a smaller configured limit and never exceeds the bucket maximum',()=>{
    expect(briefingUploadLimit('1024')).toBe(1024);
    expect(briefingUploadLimit('999999999')).toBe(100*1024*1024);
  });
});
