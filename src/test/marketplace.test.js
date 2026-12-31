import {describe,expect,it} from 'vitest';
import {toPaise,rupees,commissionSplit,SimulatedPaymentProvider} from '../lib/marketplace/finance';
import {verifyHmac} from '../../supabase/functions/_shared/market-crypto.js';
import {sandboxPaymentsAllowed} from '../../supabase/functions/_shared/market-mode.js';

it('denies the test payment broker unless explicitly enabled in development',()=>{
  expect(sandboxPaymentsAllowed('production','true','rzp_test_example','example')).toBe(false);
  expect(sandboxPaymentsAllowed(undefined,'true','rzp_test_example','example')).toBe(false);
  expect(sandboxPaymentsAllowed('development','false','rzp_test_example','example')).toBe(false);
  expect(sandboxPaymentsAllowed('development','true','rzp_live_example','example')).toBe(false);
  expect(sandboxPaymentsAllowed('development','true','rzp_test_example',' ')).toBe(false);
  expect(sandboxPaymentsAllowed('development','true','rzp_test_example','example')).toBe(true);
});

describe('market monetary amounts',()=>{
  it.each([['0',0],['5',500],['10.5',1050],['0.01',1],['199.99',19999]])('converts %s INR to integer paise',(v,n)=>{
    expect(toPaise(v)).toBe(n);
  });
  it.each(['-1','1.001','NaN','1e3','', '0x10','1,000'])('rejects invalid amount %s',v=>expect(()=>toPaise(v)).toThrow());
  it('formats Indian rupees',()=>expect(rupees(123450)).toBe('₹1,234.5'));
  it.each([[1000,1500,150,850],[101,1500,15,86],[10,500,1,9],[9999,1000,1000,8999],
    [100,0,0,100],[100,10000,100,0]])('splits %i paise at %i basis points',(a,b,c,s)=>{
    expect(commissionSplit(a,b)).toEqual({gross:a,commission:c,seller:s});
  });
  it.each([[-1,1500],[1,-1],[1,10001],[1.1,1500],[1,1.5]])('rejects invalid split',(a,b)=>
    expect(()=>commissionSplit(a,b)).toThrow());
});
describe('deterministic simulated provider',()=>{
  it('creates idempotently and rejects changed amounts',()=>{
    const p=new SimulatedPaymentProvider();expect(p.create('a',500)).toEqual(p.create('a',500));
    expect(()=>p.create('a',501)).toThrow();expect(()=>p.create('b',10,'USD')).toThrow();
  });
  it('deduplicates capture events and rejects conflicting replays',()=>{
    const p=new SimulatedPaymentProvider();p.create('a',500);p.create('b',500);
    expect(p.event('a','e','captured').status).toBe('captured');
    expect(p.event('a','e','captured').status).toBe('captured');
    expect(()=>p.event('b','e','captured')).toThrow();
    expect(()=>p.event('a','e','failed')).toThrow();
    expect(()=>p.event('a','other','captured')).toThrow();
  });
  it('keeps failed payments distinct from captures',()=>{
    const p=new SimulatedPaymentProvider();p.create('a',500);
    expect(p.event('a','fail','failed').status).toBe('failed');
    expect(()=>p.event('a','success','captured')).toThrow();
  });
});
describe('gateway signature verification',()=>{
  async function sign(secret,body) {
    const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
    return [...new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(body)))]
      .map(x=>x.toString(16).padStart(2,'0')).join('');
  }
  it('verifies checkout signatures and rejects changed order IDs',async()=>{
    const sig=await sign('test-secret','order_A|pay_B');
    expect(await verifyHmac('test-secret','order_A|pay_B',sig)).toBe(true);
    expect(await verifyHmac('test-secret','order_C|pay_B',sig)).toBe(false);
  });
  it('verifies original webhook bytes and rejects reserialized bodies',async()=>{
    const raw='{ "event": "payment.captured" }',sig=await sign('webhook-secret',raw);
    expect(await verifyHmac('webhook-secret',new TextEncoder().encode(raw),sig)).toBe(true);
    expect(await verifyHmac('webhook-secret',JSON.stringify(JSON.parse(raw)),sig)).toBe(false);
    expect(await verifyHmac('wrong',raw,sig)).toBe(false);
    expect(await verifyHmac('',raw,sig)).toBe(false);
    expect(await verifyHmac('webhook-secret',raw,'not-hex')).toBe(false);
  });
});
