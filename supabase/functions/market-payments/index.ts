import {createClient} from 'npm:@supabase/supabase-js@2.120.0';
import {verifyHmac} from '../_shared/market-crypto.js';
import {sandboxPaymentsAllowed} from '../_shared/market-mode.js';

// Test-only broker. No live key, transfer, settlement or withdrawal endpoint exists.
const env=(name:string)=>Deno.env.get(name)||'';
const id=/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
const pay=/^pay_[A-Za-z0-9]+$/;
const order=/^order_[A-Za-z0-9]+$/;
const fail=(status=400)=>Response.json({error:'Payment operation unavailable'},{status,headers:{'Cache-Control':'no-store'}});
Deno.serve(async req=>{
  const key=env('RAZORPAY_TEST_KEY_ID'),secret=env('RAZORPAY_TEST_KEY_SECRET');
  if(!sandboxPaymentsAllowed(env('CROW_DEPLOYMENT_ENV'),env('CROW_RAZORPAY_TEST_ENABLED'),key,secret)) return fail(503);
  const origin=env('CROW_APP_ORIGIN');
  const webhook=!!req.headers.get('x-razorpay-signature');
  const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST,OPTIONS',
    'Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info,x-supabase-api-version',
    'Cache-Control':'no-store','Vary':'Origin'};
  const reply=(value:unknown,status=200)=>Response.json(value,{status,headers});
  if(!webhook && (!origin||req.headers.get('origin')!==origin)) return fail(403);
  if(req.method==='OPTIONS') return new Response(null,{status:204,headers});
  if(req.method!=='POST'||Number(req.headers.get('content-length')||0)>1048576) return fail(405);
  const admin=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
  async function rpc(name:string,args:Record<string,unknown>) {
    const {data,error}=await admin.rpc(name,args); if(error) throw Error(); return data;
  }
  async function provider(path:string,body?:unknown,idempotency?:string) {
    const response=await fetch('https://api.razorpay.com/v1/'+path,{
      method:body?'POST':'GET',headers:{Authorization:'Basic '+btoa(key+':'+secret),'Content-Type':'application/json',
        ...(idempotency?{'X-Refund-Idempotency':idempotency}:{})},
      body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
    if(!response.ok) throw Error(); return response.json();
  }
  async function capture(paymentId:string,expectedOrder:string) {
    if(!pay.test(paymentId)||!order.test(expectedOrder)) throw Error();
    const payment=await provider('payments/'+paymentId);
    if(payment.id!==paymentId||payment.order_id!==expectedOrder||payment.status!=='captured'||
      !Number.isSafeInteger(payment.amount)||payment.currency!=='INR') throw Error();
    return rpc('crow_market_gateway_capture',{provider_order:expectedOrder,payment:paymentId,amount:payment.amount,currency:payment.currency});
  }
  async function confirmRefund(refundId:string,paymentId:string) {
    if(!/^rfnd_[A-Za-z0-9]+$/.test(refundId)||!pay.test(paymentId)) throw Error();
    const refund=await provider('payments/'+paymentId+'/refunds/'+refundId);
    if(refund.id!==refundId||refund.payment_id!==paymentId||refund.currency!=='INR'||!Number.isSafeInteger(refund.amount)) throw Error();
    if(refund.status!=='processed') return 'processing';
    await rpc('crow_market_gateway_refund_confirm',{provider_refund:refundId,payment:paymentId,amount:refund.amount,currency:refund.currency});
    return 'confirmed';
  }
  try {
    if(webhook) {
      const raw=new Uint8Array(await req.arrayBuffer());
      if(raw.byteLength>1048576||!await verifyHmac(env('RAZORPAY_TEST_WEBHOOK_SECRET'),raw,
        req.headers.get('x-razorpay-signature')||'')) return fail(403);
      const event=JSON.parse(new TextDecoder().decode(raw));
      if(event.event==='refund.processed') {
        const r=event.payload?.refund?.entity;
        if(!r) return fail(400);
        await confirmRefund(r.id,r.payment_id);
        return Response.json({ok:true});
      }
      if(!['payment.captured','order.paid'].includes(event.event)) return Response.json({ignored:true});
      const p=event.payload?.payment?.entity;
      if(!p||!pay.test(p.id)||!order.test(p.order_id)) return fail(400);
      await capture(p.id,p.order_id);
      return Response.json({ok:true});
    }
    const token=(req.headers.get('authorization')||'').replace(/^Bearer /,'');
    if(!token) return reply({error:'Authentication required'},401);
    const {data:{user},error}=await admin.auth.getUser(token);
    if(error||!user) return reply({error:'Authentication required'},401);
    const body=await req.json();
    if(!id.test(body.id||'')) return reply({error:'Invalid order'},400);
    if(body.action==='refund') {
      const info=await rpc('crow_market_gateway_refund_info',{u:user.id,fid:body.id});
      if(!pay.test(info.payment)) throw Error();
      let refundId=info.providerRefund;
      if(!refundId) {
        const created=await provider('payments/'+info.payment+'/refund',{amount:info.amount,receipt:body.id},body.id);
        if(!/^rfnd_[A-Za-z0-9]+$/.test(created.id)||created.payment_id!==info.payment||created.amount!==info.amount) throw Error();
        await rpc('crow_market_gateway_refund_bind',{fid:body.id,provider_refund:created.id});
        refundId=created.id;
      }
      return reply({status:await confirmRefund(refundId,info.payment)});
    }
    const info=await rpc('crow_market_gateway_info',{u:user.id,rid:body.id});
    if(body.action==='create') {
      if(info.status!=='payment_pending') return reply({error:'Order unavailable'},409);
      let providerOrder=info.providerOrder;
      if(!providerOrder) {
        const created=await provider('orders',{amount:info.amount,currency:'INR',receipt:info.id});
        if(!order.test(created.id)||created.amount!==info.amount||created.currency!=='INR') throw Error();
        providerOrder=await rpc('crow_market_gateway_bind',{u:user.id,rid:body.id,provider_order:created.id});
      }
      return reply({keyId:key,orderId:providerOrder,amount:info.amount,currency:'INR'});
    }
    if(body.action==='verify') {
      if(!info.providerOrder||body.orderId!==info.providerOrder||!pay.test(body.paymentId||'')||
        !await verifyHmac(secret,info.providerOrder+'|'+body.paymentId,body.signature||'')) return reply({error:'Invalid signature'},403);
      return reply({status:await capture(body.paymentId,info.providerOrder)});
    }
    return reply({error:'Unknown operation'},400);
  } catch { return fail(403); }
});
