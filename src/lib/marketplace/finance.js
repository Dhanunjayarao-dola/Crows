export function rupees(paise) {
  return '₹'+(Number(paise||0)/100).toLocaleString('en-IN',{maximumFractionDigits:2});
}
export function toPaise(value) {
  const text=String(value).trim();
  if(!/^\d{1,7}(\.\d{1,2})?$/.test(text)) throw Error('Enter a valid INR amount with at most two decimals.');
  const [whole,fraction='']=text.split('.');
  return Number(whole)*100+Number(fraction.padEnd(2,'0'));
}
export function commissionSplit(amount,bps) {
  if(!Number.isSafeInteger(amount)||amount<0||!Number.isInteger(bps)||bps<0||bps>10000) throw Error('Invalid amount.');
  const commission=Number((BigInt(amount)*BigInt(bps)+5000n)/10000n);
  return {gross:amount,commission,seller:amount-commission};
}
// Test provider only. The database remains authoritative for actual order transitions.
export class SimulatedPaymentProvider {
  orders=new Map();
  events=new Map();
  create(id,amount,currency='INR') {
    if(!id||!Number.isSafeInteger(amount)||amount<=0||currency!=='INR') throw Error('Invalid test order.');
    const prior=this.orders.get(id);
    if(prior&&(prior.amount!==amount||prior.currency!==currency)) throw Error('Order conflict.');
    if(!prior)this.orders.set(id,{id,amount,currency,status:'pending'});
    return {...this.orders.get(id)};
  }
  event(id,eventId,outcome) {
    const order=this.orders.get(id), prior=this.events.get(eventId);
    if(!order||!eventId||!['captured','failed'].includes(outcome)) throw Error('Invalid event.');
    if(prior) {
      if(prior.id!==id||prior.outcome!==outcome) throw Error('Event conflict.');
      return {...order};
    }
    if(order.status!=='pending')throw Error('Order already completed.');
    this.events.set(eventId,{id,outcome});order.status=outcome;return {...order};
  }
}
