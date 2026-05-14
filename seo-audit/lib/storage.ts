import { PageAuditResult } from './audit';
import { supabase } from './supabase';

export interface AuditSession {
  id: string;
  url: string;
  status: 'running' | 'paused' | 'stopped' | 'completed' | 'failed';
  results: PageAuditResult[];
  queue: { url: string; depth: number }[];
  visited: string[];
  robotsTxtFound: boolean;
  sitemapXmlFound: boolean;
  userId?: string;
  createdAt: number;
  updatedAt: number;
}

const DB_NAME = 'seo_audit_db';
const STORE_NAME = 'sessions';
const DB_VERSION = 1;

function getDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB is not supported in this environment.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = (e: any) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
  });
}

export async function saveSession(session: AuditSession): Promise<void> {
  // 1. Save to Local IndexedDB (for immediate performance)
  try {
    const db = await getDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(session);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.error('Failed to save session to IndexedDB:', err);
  }

  // 2. Sync to Supabase if logged in
  if (session.userId) {
    try {
      const { error } = await supabase
        .from('audit_sessions')
        .upsert({
          id: session.id,
          user_id: session.userId,
          url: session.url,
          status: session.status,
          data: {
            results: session.results,
            queue: session.queue,
            visited: session.visited,
            robotsTxtFound: session.robotsTxtFound,
            sitemapXmlFound: session.sitemapXmlFound,
            createdAt: session.createdAt,
          }
        });
      if (error) throw error;
    } catch (err) {
      console.error('Failed to sync session to Supabase:', err);
    }
  }
}

export async function getSession(id: string): Promise<AuditSession | null> {
  // Try local first
  try {
    const db = await getDB();
    const local = await new Promise<AuditSession | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    if (local) return local;
  } catch (err) {
    console.error('Local get failed:', err);
  }

  // Fallback to Supabase if not found locally (maybe user switched devices)
  try {
    const { data, error } = await supabase
      .from('audit_sessions')
      .select('*')
      .eq('id', id)
      .single();
    
    if (data && !error) {
      return {
        id: data.id,
        url: data.url,
        status: data.status as any,
        userId: data.user_id,
        results: data.data.results,
        queue: data.data.queue,
        visited: data.data.visited,
        robotsTxtFound: data.data.robotsTxtFound,
        sitemapXmlFound: data.data.sitemapXmlFound,
        createdAt: data.data.createdAt || new Date(data.created_at).getTime(),
        updatedAt: new Date(data.updated_at).getTime(),
      };
    }
  } catch (err) {
    console.error('Cloud get failed:', err);
  }

  return null;
}

export async function getAllSessions(): Promise<AuditSession[]> {
  const sessions: Map<string, AuditSession> = new Map();

  // 1. Get from Local IndexedDB
  try {
    const db = await getDB();
    const local = await new Promise<AuditSession[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    local.forEach(s => sessions.set(s.id, s));
  } catch (err) {
    console.error('Local list failed:', err);
  }

  // 2. Get from Supabase (for cloud sync)
  try {
    const { data, error } = await supabase
      .from('audit_sessions')
      .select('*')
      .order('updated_at', { ascending: false });
    
    if (data && !error) {
      data.forEach(d => {
        sessions.set(d.id, {
          id: d.id,
          url: d.url,
          status: d.status as any,
          userId: d.user_id,
          results: d.data.results,
          queue: d.data.queue,
          visited: d.data.visited,
          robotsTxtFound: d.data.robotsTxtFound,
          sitemapXmlFound: d.data.sitemapXmlFound,
          createdAt: d.data.createdAt || new Date(d.created_at).getTime(),
          updatedAt: new Date(d.updated_at).getTime(),
        });
      });
    }
  } catch (err) {
    console.error('Cloud list failed:', err);
  }

  return Array.from(sessions.values());
}

export async function deleteSession(id: string): Promise<void> {
  // Delete local
  try {
    const db = await getDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.error('Local delete failed:', err);
  }

  // Delete from Supabase
  try {
    await supabase.from('audit_sessions').delete().eq('id', id);
  } catch (err) {
    console.error('Cloud delete failed:', err);
  }
}
