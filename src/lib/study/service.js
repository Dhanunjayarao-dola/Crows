import { supabase, isDevelopment, isSupabaseConfigured } from '../supabase';
import { rpc } from '../database';
import { studyAnalytics, MAX_INTERVAL_MS } from './analytics';
import { studyDate } from '../studyDate';
import { SUBJECTS } from '../../config/taxonomy';

const storageKey = 'crow_study_v1';
const blank = () => ({ sessions: [], intervals: [], manual: [], diary: [], documents: [], reading: [], marks: [],
  share: {}, shareDays: [], shareTasks: [], shareTopics: [] });
const id = () => crypto.randomUUID();
function readLocal(uid) {
  if (!isDevelopment || !uid) throw new Error('Study access unavailable.');
  const db = JSON.parse(localStorage.getItem(storageKey) || '{}');
  return { db, data: db[uid] || blank() };
}
function notify() { window.dispatchEvent(new Event('crow-study-change')); }
async function localWrite(uid, operation) {
  const work = () => {
    const { db, data } = readLocal(uid);
    const result = operation(data);
    db[uid] = data;
    localStorage.setItem(storageKey, JSON.stringify(db));
    notify();
    return result;
  };
  return navigator.locks ? navigator.locks.request(storageKey, work) : work();
}
const devDb = () => JSON.parse(localStorage.getItem('crow_dev_db_v1') || '{}');
function ownAccount(uid) {
  if (!devDb().users?.some(u => u.id === uid && (!u.accountStatus || u.accountStatus === 'active')))
    throw new Error('Account access unavailable.');
}
export async function getStudySnapshot(uid) {
  if (!uid) throw new Error('Authentication required.');
  if (isSupabaseConfigured) return rpc('crow_study_snapshot');
  ownAccount(uid);
  return { ...readLocal(uid).data, serverTime: new Date().toISOString() };
}
export async function transitionStudy(uid, action, payload = {}) {
  if (!uid) throw new Error('Authentication required.');
  if(action==='start') payload={...payload,topicId:payload.topicId||null,taskId:payload.taskId||null,documentId:payload.documentId||null};
  if (isSupabaseConfigured) {
    const result = action==='start' && payload.roomId
      ? await rpc('crow_live_study_start',{room_id:payload.roomId,payload})
      : await rpc('crow_study_transition', { action, payload });
    notify(); return result;
  }
  ownAccount(uid);
  return localWrite(uid, data => {
    const now = new Date().toISOString();
    let session = data.sessions.find(s => s.id === payload.sessionId);
    if (action === 'start') {
      if (data.sessions.some(s => s.state !== 'saved')) throw new Error('A study session is already open.');
      if (!payload.subjectId) throw new Error('Choose a subject.');
      session = { id: id(), userId: uid, subjectId: payload.subjectId, roomId:payload.roomId || null, topicId: payload.topicId || null,
        taskId: payload.taskId || null, documentId: payload.documentId || null, state: 'running', version: 1, createdAt: now };
      data.sessions.push(session);
      data.intervals.push({ id: id(), sessionId: session.id, sequence: 1, startedAt: now, endedAt: null });
    } else {
      if (!session || session.version !== payload.version) throw new Error('Session changed. Refresh and retry.');
      if ((action === 'pause' && session.state === 'running') ||
        (action === 'save' && ['running','paused'].includes(session.state))) {
        const open = data.intervals.find(i => i.sessionId === session.id && !i.endedAt);
        if (open) open.endedAt = new Date(Math.max(Date.parse(open.startedAt),
          Math.min(Date.parse(now), Date.parse(open.startedAt) + MAX_INTERVAL_MS))).toISOString();
        session.state = action === 'save' ? 'saved' : 'paused';
        if (action === 'save') session.savedAt = now;
      } else if (action === 'resume' && session.state === 'paused') {
        session.state = 'running';
        data.intervals.push({ id: id(), sessionId: session.id,
          sequence: data.intervals.filter(i => i.sessionId === session.id).length + 1, startedAt: now, endedAt: null });
      } else throw new Error('Invalid session transition.');
      session.version++;
    }
    return { id: session.id, serverTime: now };
  });
}
export async function changeStudy(uid, action, payload) {
  if (!uid) throw new Error('Authentication required.');
  if (isSupabaseConfigured) { await rpc('crow_study_change', { action, payload }); notify(); return; }
  ownAccount(uid);
  return localWrite(uid, data => {
    if (action === 'manual') {
      data.manual ??= [];
      if (!payload.subjectId || !Number.isInteger(payload.minutes) || payload.minutes < 1 || payload.minutes > 1440)
        throw new Error('Invalid manual study entry.');
      if (!data.manual.some(m => m.id === payload.id)) data.manual.push({ ...payload, userId:uid });
    } else if (action === 'remove_manual') {
      data.manual = (data.manual || []).filter(m => m.id !== payload.id);
    } else if (action === 'diary') {
      const row = { userId: uid, day: payload.day, note: String(payload.note || '').slice(0,10000) };
      data.diary = [...data.diary.filter(d => d.day !== row.day), row];
    } else if (action === 'document') {
      data.documents.push({ id: payload.documentId, userId: uid, title: payload.title,
        byteSize: payload.byteSize, folder: payload.folder || '', objectKey: uid + '/' + payload.documentId + '.pdf' });
    } else if (action === 'reading' || action === 'mark' || action === 'remove_mark') {
      if (action === 'remove_mark') { data.marks = data.marks.filter(m => m.id !== payload.id); return; }
      if (!data.documents.some(d => d.id === payload.documentId)) throw new Error('Document unavailable.');
      if (action === 'reading') data.reading = [...data.reading.filter(r => r.documentId !== payload.documentId),
        { userId: uid, documentId: payload.documentId, page: payload.page }];
      else data.marks.push({ id: id(), userId: uid, ...payload });
    } else if (action === 'remove_document') {
      if (data.sessions.some(s => s.documentId === payload.documentId)) throw new Error('Document is linked to a study session.');
      data.documents = data.documents.filter(d => d.id !== payload.documentId);
      data.reading = data.reading.filter(d => d.documentId !== payload.documentId);
      data.marks = data.marks.filter(d => d.documentId !== payload.documentId);
    } else if (action === 'share') {
      const creator = devDb().creators?.find(c => c.userId === uid);
      if (!creator) throw new Error('Creator required.');
      const tasks = devDb().tasks || [], topics = devDb().preparationFoundation?.topics || [];
      if ((payload.tasks || []).some(t => !tasks.some(r => r.id === t && r.userId === uid)) ||
        (payload.topics || []).some(t => !topics.some(r => r.id === t && r.ownerId === uid)))
        throw new Error('Shared record unavailable.');
      data.share = { enabled: !!payload.enabled, showDuration: !!payload.duration,
        showProgress: !!payload.progress, showStreaks: !!payload.streaks };
      data.shareDays = payload.days || []; data.shareTasks = payload.tasks || []; data.shareTopics = payload.topics || [];
    } else throw new Error('Unknown study operation.');
  });
}
export async function getSharedStudy(handle, viewerId) {
  if (!viewerId) return null;
  if (isSupabaseConfigured) return rpc('crow_shared_preparation', { handle });
  ownAccount(viewerId);
  const db = devDb(), creator = db.creators?.find(c => c.displayHandle === handle && c.preparationMode === 'public');
  if (!creator || !db.users.some(u => u.id === creator.userId && u.accountStatus === 'active')) return null;
  const data = readLocal(creator.userId).data, cfg = data.share;
  if (!cfg.enabled) return null;
  const analytics = studyAnalytics(data, (db.tasks || []).filter(t => t.userId === creator.userId));
  const foundation = db.preparationFoundation || {};
  return { days: data.shareDays, durationEnabled: cfg.showDuration, progressEnabled: cfg.showProgress,
    streaksEnabled: cfg.showStreaks,
    tasks: (db.tasks || []).filter(t => t.userId === creator.userId && data.shareTasks.includes(t.id))
      .map(t => ({ id: t.id, title: t.title, date: t.taskDate, status: t.status, subject: t.subjectSlug })),
    topics: (foundation.topics || []).filter(t => t.ownerId === creator.userId && data.shareTopics.includes(t.id))
      .flatMap(t => (foundation.topicProgress || []).filter(p => p.userId === creator.userId && p.topicId === t.id)
        .map(p => ({ title: t.title, state: p.state, date: p.updatedAt ? studyDate(new Date(p.updatedAt)) : null }))),
    metrics: { duration: cfg.showDuration ? { seconds: analytics.total / 1000,
      byDay: [...analytics.byDay].map(([day,ms]) => ({ day, seconds: ms / 1000 })),
      bySubject: [...analytics.bySubject].map(([subjectId,ms]) => ({ subjectId,
        name: SUBJECTS.find(s => s.slug === subjectId)?.name, seconds: ms / 1000 })) } : null,
      streaks: cfg.showStreaks ? { current: analytics.current, longest: analytics.longest, days: analytics.days } : null,
      progress: cfg.showProgress ? {
        foundations: (foundation.topicProgress || []).filter(p => p.userId === creator.userId && ['studied','practiced','revised'].includes(p.state)).length,
        practiced: (foundation.itemProgress || []).filter(p => p.userId === creator.userId && ['practiced','revised'].includes(p.state)).length,
        revised: (foundation.itemProgress || []).filter(p => p.userId === creator.userId && p.state === 'revised').length,
      } : null } };
}

function openFiles() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('crow_study_files_v1', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('files');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Local document storage unavailable.'));
  });
}
async function fileOp(mode, key, file) {
  const db = await openFiles();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('files', mode === 'get' ? 'readonly' : 'readwrite'), store = tx.objectStore('files');
    const req = mode === 'get' ? store.get(key) : mode === 'put' ? store.put(file, key) : store.delete(key);
    tx.oncomplete = () => { db.close(); resolve(req.result); };
    tx.onerror = () => { db.close(); reject(new Error('Local document operation failed.')); };
  });
}
export async function uploadStudyDocument(uid, file, title, folder = '') {
  if (!uid || !file || file.size < 1 || file.size > 20 * 1024 * 1024 || !title.trim()) throw new Error('Choose a PDF up to 20 MB and a title.');
  const header = new TextDecoder().decode(await file.slice(0,5).arrayBuffer());
  if (header !== '%PDF-') throw new Error('The selected file is not a PDF.');
  const documentId = id(), path = uid + '/' + documentId + '.pdf';
  if (isSupabaseConfigured) {
    const { error } = await supabase.storage.from('crow-study-pdfs').upload(path, file, { contentType: 'application/pdf', upsert: false });
    if (error) throw new Error('Private PDF upload failed.');
  } else { ownAccount(uid); await fileOp('put', path, file); }
  try { await changeStudy(uid, 'document', { documentId, title: title.trim(), folder, byteSize: file.size }); }
  catch (error) {
    if (isSupabaseConfigured) await supabase.storage.from('crow-study-pdfs').remove([path]);
    else await fileOp('delete', path);
    throw error;
  }
  return documentId;
}
export async function readStudyDocument(uid, document) {
  const path = uid + '/' + document.id + '.pdf';
  if (document.userId !== uid) throw new Error('Document unavailable.');
  if (isSupabaseConfigured) {
    const { data, error } = await supabase.storage.from('crow-study-pdfs').download(path);
    if (error || !data) throw new Error('Private PDF unavailable.');
    return data;
  }
  ownAccount(uid);
  const file = await fileOp('get', path);
  if (!file) throw new Error('Local PDF unavailable.');
  return file;
}
export async function removeStudyDocument(uid, document) {
  await changeStudy(uid, 'remove_document', { documentId: document.id });
  const path = uid + '/' + document.id + '.pdf';
  if (isSupabaseConfigured) {
    const { error } = await supabase.storage.from('crow-study-pdfs').remove([path]);
    if (error) throw new Error('Metadata removed, but private file cleanup failed. Contact an administrator.');
  } else await fileOp('delete', path);
}
