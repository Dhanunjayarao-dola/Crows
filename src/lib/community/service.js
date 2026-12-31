import { rpc } from '../database';
import { isSupabaseConfigured, supabase } from '../supabase';

function requireBackend() {
  if (!isSupabaseConfigured) throw new Error('Community services require the configured CROW backend.');
}
export function community(action, payload = {}) {
  requireBackend();
  return rpc('crow_community', { action, p: payload });
}
export function searchCommunity(q, filters = {}) {
  requireBackend();
  return rpc('crow_search', { q, f: filters });
}
export async function uploadCommunityPdf(file, userId) {
  requireBackend();
  if (!file || file.type !== 'application/pdf' || file.size > 5 * 1024 * 1024 || !file.size)
    throw new Error('Choose a PDF up to 5 MB.');
  const signature = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  if (String.fromCharCode(...signature) !== '%PDF-') throw new Error('Invalid PDF file.');
  const path = userId + '/' + crypto.randomUUID() + '.pdf';
  const { error } = await supabase.storage.from('crow-community-pdfs').upload(path, file, { contentType: 'application/pdf' });
  if (error) throw new Error('Attachment upload failed.');
  return path;
}
export async function removeUnlinkedPdf(path) {
  const { error } = await supabase.storage.from('crow-community-pdfs').remove([path]);
  if (error) throw new Error('Temporary attachment cleanup failed.');
}
export async function communityPdf(thread) {
  const path = await community('attachment', { thread });
  const { data, error } = await supabase.storage.from('crow-community-pdfs').createSignedUrl(path, 60);
  if (error || !data?.signedUrl) throw new Error('Attachment unavailable.');
  return data.signedUrl;
}
export async function reviewDocument(id, documentId) {
  const { data, error } = await supabase.functions.invoke('academy-material', {
    body: { id, documentId, verification: true, staffReview: true },
  });
  if (error || !data?.url) throw new Error('Verification document unavailable.');
  return data.url;
}
export const SEARCH_CATEGORIES = [
  ['briefings','Daily Briefings'], ['rooms','Study Rooms'], ['hourly','Hourly Learning'],
  ['mentorship','Mentorship'], ['academies','Academies'], ['courses','Courses'],
  ['resources','Resources and roadmaps'], ['assessments','Assessments'],
  ['creators','Creators'], ['community','Discussions'], ['jobs','Recruitment'],
];
