import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { useAuth } from '../../context/AuthContext';
import { useStudyTimer } from '../../context/StudyTimerContext';
import { changeStudy, readStudyDocument } from '../../lib/study/service';
import { Alert, Button, Card, Input, Select, Textarea } from '../../components/ui/Primitives';

GlobalWorkerOptions.workerSrc = workerUrl;
export function PdfReaderPage() {
  const { id } = useParams(), { user } = useAuth();
  const { snapshot, refresh, openTimer } = useStudyTimer();
  const doc = snapshot?.documents.find(d => d.id === id);
  const [pdf,setPdf] = useState(null), [page,setPage] = useState(1), [width,setWidth] = useState(700);
  const [error,setError] = useState(''), [kind,setKind] = useState('bookmark'), [text,setText] = useState('');
  const [rect,setRect] = useState(null), [busy,setBusy] = useState(false);
  const canvas = useRef(null), container = useRef(null), drag = useRef(null);
  useEffect(() => {
    if (!doc) return;
    let active = true, loading;
    setPdf(null); setError('');
    readStudyDocument(user.id,doc).then(async blob => {
      const data = new Uint8Array(await blob.arrayBuffer());
      if (!active) return;
      loading = getDocument({ data, enableXfa:false });
      const document = await loading.promise;
      if (!active) { await document.destroy(); return; }
      setPdf(document);
      setPage(Math.max(1, Math.min(document.numPages, snapshot.reading.find(r => r.documentId === id)?.page || 1)));
    }).catch(() => { if (active) setError('Unable to open this private PDF.'); });
    return () => { active = false; if (loading) loading.destroy(); };
  // Reload only when the document identity changes, not on every annotation refresh.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, doc?.id, user.id]);
  useEffect(() => {
    if (!container.current) return;
    const observer = new ResizeObserver(entries => setWidth(Math.max(240,entries[0].contentRect.width)));
    observer.observe(container.current);
    return () => observer.disconnect();
  }, [pdf]);
  useEffect(() => {
    if (!pdf || !canvas.current) return;
    let active = true, render;
    pdf.getPage(Math.min(page,pdf.numPages)).then(p => {
      if (!active || !canvas.current) return;
      const base = p.getViewport({ scale:1 });
      const viewport = p.getViewport({ scale: Math.min(width,1100) / base.width });
      const ratio = Math.min(window.devicePixelRatio || 1,2);
      const c = canvas.current;
      c.width = Math.floor(viewport.width * ratio); c.height = Math.floor(viewport.height * ratio);
      c.style.width = viewport.width + 'px'; c.style.height = viewport.height + 'px';
      render = p.render({ canvas:c, canvasContext:c.getContext('2d'), viewport,
        transform: ratio === 1 ? null : [ratio,0,0,ratio,0,0] });
      return render.promise;
    }).catch(e => { if (active && e.name !== 'RenderingCancelledException') setError('Page rendering failed.'); });
    return () => { active = false; render?.cancel(); };
  }, [pdf,page,width]);
  async function go(next) {
    if (!pdf || next < 1 || next > pdf.numPages) return;
    setPage(next); setRect(null); setError('');
    try { await changeStudy(user.id,'reading',{ documentId:id,page:next }); await refresh(); }
    catch (e) { setError(e.message); }
  }
  function point(e) {
    const r = e.currentTarget.getBoundingClientRect();
    return [Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)),Math.min(1,Math.max(0,(e.clientY-r.top)/r.height))];
  }
  function start(e) {
    if (kind !== 'highlight') return;
    drag.current = point(e); e.currentTarget.setPointerCapture(e.pointerId); setRect(null);
  }
  function move(e) {
    if (!drag.current) return;
    const [x,y] = drag.current, [a,b] = point(e);
    setRect({ x:Math.min(x,a), y:Math.min(y,b), width:Math.abs(x-a), height:Math.abs(y-b) });
  }
  async function saveMark(e) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      await changeStudy(user.id,'mark',{ documentId:id,page,kind,text,rect:kind === 'highlight' ? rect : null });
      setText(''); setRect(null); await refresh();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  async function removeMark(markId) {
    try { await changeStudy(user.id,'remove_mark',{ id:markId }); await refresh(); }
    catch (e) { setError(e.message); }
  }
  if (!snapshot) return <p>Loading private library…</p>;
  if (!doc) return <Alert tone="error">Document unavailable.</Alert>;
  const marks = snapshot.marks.filter(m => m.documentId === id);
  const current = marks.filter(m => m.page === page);
  const box = r => ({ left:r.x*100+'%', top:r.y*100+'%', width:r.width*100+'%', height:r.height*100+'%' });
  return <div className="space-y-4">
    <div className="flex flex-wrap justify-between items-center gap-2"><div><Link to="/study" className="text-sm underline">Private library</Link>
      <h1 className="text-2xl font-bold">{doc.title}</h1></div>
      <Button variant="secondary" onClick={() => openTimer({ documentId:id })}>Study with timer</Button></div>
    {error && <Alert tone="error">{error}</Alert>}
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
      <Card className="space-y-3 min-w-0">
        <div className="flex justify-between items-center gap-2">
          <Button size="sm" variant="secondary" disabled={!pdf || page<=1} onClick={() => go(page-1)}>Previous</Button>
          <span className="text-sm">Page {page} / {pdf?.numPages || '…'}</span>
          <Button size="sm" variant="secondary" disabled={!pdf || page>=pdf.numPages} onClick={() => go(page+1)}>Next</Button>
        </div>
        <div ref={container} className="overflow-hidden">
          {pdf ? <div className="relative mx-auto w-fit"><canvas ref={canvas}/>
            <div className="absolute inset-0" style={{ touchAction:kind === 'highlight' ? 'none' : 'auto' }}
              onPointerDown={start} onPointerMove={move} onPointerUp={() => { drag.current=null; }}
              onPointerCancel={() => { drag.current=null; }}>
              {current.filter(m => m.kind === 'highlight' && m.rect).map(m => <span key={m.id}
                className="pointer-events-none absolute bg-yellow-400/40" style={box(m.rect)}/>)}
              {rect && <span className="pointer-events-none absolute bg-yellow-400/40" style={box(rect)}/>}
            </div>
          </div> : <p>Opening PDF…</p>}
        </div>
      </Card>
      <Card className="space-y-3 self-start"><h2 className="font-semibold">Private marks</h2>
        <form onSubmit={saveMark} className="space-y-2">
          <Select id="mark-kind" label="Mark type" value={kind} onChange={e => { setKind(e.target.value); setRect(null); }}
            options={['bookmark','highlight','annotation'].map(v => ({ value:v,label:v }))}/>
          {kind === 'highlight' && <p className="text-xs">Drag over the page to select a highlight area.</p>}
          <Textarea id="mark-text" label="Note (optional)" value={text} onChange={e => setText(e.target.value)} maxLength={4000}/>
          <Button type="submit" disabled={!pdf || busy || (kind === 'highlight' && !rect)}>Save mark</Button>
        </form>
        {marks.map(m => <div key={m.id} className="border-t border-[var(--crow-border)] py-2 text-sm">
          <button className="underline" onClick={() => go(m.page)}>Page {m.page} · {m.kind}</button>
          <p className="break-words">{m.text}</p>
          <button className="text-xs text-[var(--crow-text-muted)]" onClick={() => removeMark(m.id)}>Remove</button>
        </div>)}
      </Card>
    </div>
  </div>;
}
