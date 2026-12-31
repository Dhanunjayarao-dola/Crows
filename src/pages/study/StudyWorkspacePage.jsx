import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useStudyTimer } from '../../context/StudyTimerContext';
import { uploadStudyDocument, removeStudyDocument } from '../../lib/study/service';
import { Alert, Button, Card, Input } from '../../components/ui/Primitives';
import { formatDuration } from '../../lib/study/analytics';

export function StudyWorkspacePage() {
  const { user } = useAuth();
  const { snapshot, session, elapsed, openTimer, refresh, error:studyError } = useStudyTimer();
  const [file,setFile] = useState(null), [title,setTitle] = useState(''), [folder,setFolder] = useState('');
  const [filter,setFilter] = useState(''), [error,setError] = useState(''), [busy,setBusy] = useState(false);
  const navigate = useNavigate();
  async function upload(e) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const id = await uploadStudyDocument(user.id,file,title,folder);
      await refresh(); setFile(null); setTitle(''); setFolder('');
      navigate('/study/documents/' + id);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  async function remove(doc) {
    if (!window.confirm('Permanently remove this private PDF and its annotations?')) return;
    setBusy(true); setError('');
    try { await removeStudyDocument(user.id,doc); await refresh(); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  const docs = (snapshot?.documents || []).filter(d => !filter || d.folder === filter);
  const folders = [...new Set((snapshot?.documents || []).map(d => d.folder).filter(Boolean))];
  return <div className="space-y-5">
    <div><h1 className="text-2xl font-bold">Study Workspace</h1>
      <p className="text-sm text-[var(--crow-text-secondary)]">Private reading and active study sessions.</p></div>
    <nav className="flex gap-4 text-sm underline"><Link to="/assessments">Practice assessments</Link>
      <Link to="/hourly-learning">Hourly Learning</Link><Link to="/market/library">My purchases</Link></nav>
    {(error || studyError) && <Alert tone="error">{error || studyError}</Alert>}
    <Card className="flex flex-wrap justify-between items-center gap-3">
      <div><h2 className="font-semibold">Study timer</h2>
        <p className="text-sm">{session ? session.state + ' · ' + formatDuration(elapsed) : 'No active session'}</p></div>
      <Button onClick={() => openTimer()}>Open timer</Button>
    </Card>
    <Card className="space-y-4"><h2 className="text-lg font-semibold">Private PDF library</h2>
      <p className="text-xs text-[var(--crow-text-muted)]">PDF only, up to 20 MB. Files and annotations stay private.</p>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={upload}>
        <label className="text-sm">PDF file<input className="block mt-1" type="file" accept="application/pdf,.pdf" required
          onChange={e => { const f=e.target.files?.[0]; setFile(f); if (f && !title) setTitle(f.name.replace(/\.pdf$/i,'')); }}/></label>
        <Input id="pdf-title" label="Document title" value={title} onChange={e => setTitle(e.target.value)} maxLength={200} required/>
        <Input id="pdf-folder" label="Folder (optional)" value={folder} onChange={e => setFolder(e.target.value)} maxLength={100}/>
        <div className="self-end"><Button type="submit" disabled={busy || !file || !snapshot}>Upload privately</Button></div>
      </form>
      {folders.length > 0 && <label className="text-sm">Folder <select className="ml-2 p-1 border rounded bg-[var(--crow-bg-main)]"
        value={filter} onChange={e => setFilter(e.target.value)}><option value="">All folders</option>
        {folders.map(f => <option key={f}>{f}</option>)}</select></label>}
      {docs.length === 0 && <p className="text-sm">No PDFs in this view.</p>}
      {docs.map(d => <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--crow-border)] pt-3">
        <div><Link className="font-medium underline" to={'/study/documents/' + d.id}>{d.title}</Link>
          <p className="text-xs text-[var(--crow-text-muted)]">{d.folder || 'Unfiled'} · {(d.byteSize/1024/1024).toFixed(1)} MB</p></div>
        <Button size="sm" variant="danger" disabled={busy} onClick={() => remove(d)}>Remove</Button>
      </div>)}
    </Card>
  </div>;
}
