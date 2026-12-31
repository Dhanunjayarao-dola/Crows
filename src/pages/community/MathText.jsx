// A small, safe MathML renderer for common inline notation. Unknown commands stay visible.
const symbols = { alpha:'α', beta:'β', gamma:'γ', delta:'δ', theta:'θ', pi:'π', sigma:'σ',
  lambda:'λ', mu:'μ', times:'×', cdot:'·', le:'≤', ge:'≥', neq:'≠', infty:'∞', pm:'±' };
export function mathNodes(source) {
  let pos=0, serial=0;
  const key=()=>++serial;
  function atom() {
    const ch=source[pos++];
    if(ch==='{') return <mrow key={key()}>{sequence('}')}</mrow>;
    if(ch==='\\') {
      const command=source.slice(pos).match(/^[a-zA-Z]+/)?.[0]||'';
      pos+=command.length;
      if(command==='frac') return <mfrac key={key()}>{pos<source.length?atom():<mtext/>}{pos<source.length?atom():<mtext/>}</mfrac>;
      if(command==='sqrt') return <msqrt key={key()}>{pos<source.length?atom():<mtext/>}</msqrt>;
      return <mo key={key()}>{symbols[command]||'\\'+command}</mo>;
    }
    return /[0-9]/.test(ch)?<mn key={key()}>{ch}</mn>:/[a-zA-Z]/.test(ch)?<mi key={key()}>{ch}</mi>:<mo key={key()}>{ch}</mo>;
  }
  function sequence(end) {
    const out=[];
    while(pos<source.length) {
      if(source[pos]===end) {pos++;break;}
      if(/\s/.test(source[pos])) {pos++;continue;}
      let node=atom();
      while(pos<source.length && (source[pos]==='^'||source[pos]==='_')) {
        const op=source[pos++], script=pos<source.length?atom():<mtext key={key()}/>;
        node=op==='^'?<msup key={key()}>{node}{script}</msup>:<msub key={key()}>{node}{script}</msub>;
      }
      out.push(node);
    }
    return out;
  }
  return sequence(null);
}
export function MathText({ text='' }) {
  return <div className="community-text">{text.split(/(\$[^$\n]+\$)/g).map((part,i)=>
    part.length<=258 && part.startsWith('$') && part.endsWith('$') ?
      <math key={i} aria-label={part.slice(1,-1)}><mrow>{mathNodes(part.slice(1,-1))}</mrow></math> : part)}</div>;
}
