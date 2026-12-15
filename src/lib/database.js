import { supabase } from './supabase';

export function normalize(value) {
  if (Array.isArray(value)) return value.map(normalize);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) =>
    [key.replace(/_([a-z])/g, (_, char) => char.toUpperCase()), normalize(item)]));
}

export async function query(operation) {
  const { data, error } = await operation;
  if (error) {
    if (error.code === '42501') throw new Error('Access denied. Check account status or membership.');
    if (error.code === '23505') throw new Error('This record already exists.');
    throw new Error('Database operation failed. Check your connection and retry.');
  }
  return normalize(data);
}

export function rpc(name, args = {}) {
  return query(supabase.rpc(name, args));
}

export async function creatorView(handle) {
  const [creator] = await rpc('crow_creators', { lookup: handle });
  if (!creator) return null;
  const preparationVisible = creator.preparationMode === 'public';
  const tasks = preparationVisible ? await rpc('crow_shared_tasks', { handle }) : [];
  return { creator, isOwner: creator.isOwner, preparationVisible,
    tasks: tasks.map(task => ({ ...task, isPublic: true })) };
}
