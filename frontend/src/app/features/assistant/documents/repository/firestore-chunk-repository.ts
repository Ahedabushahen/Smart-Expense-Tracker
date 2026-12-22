import {
  collection,
  doc,
  getDocs,
  query,
  where,
  writeBatch,
  type Firestore,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { AuthSession } from '../../../../core/auth-session';
import { firestore } from '../../../../core/firebase';
import { ChunkSourceType, DocumentChunk } from '../models/document-chunk';
import { ChunkRepository, ChunkSource, matchesSource } from './chunk-repository';

type ChunkFields = Omit<DocumentChunk, 'id'>;

/** Firestore allows 500 changes in one batch. */
const batchSize = 400;

/**
 * Keeps the person's chunks at users/{uid}/chunks/{chunkId}. The Firestore rules let only that person
 * read or write them. Search reads all of a person's chunks and ranks them in the browser, which is
 * fine for a person's own notes and files. A very large number of chunks would need a server-side
 * vector index, and that is out of scope here.
 */
export class FirestoreChunkRepository implements ChunkRepository {
  constructor(
    private readonly session: AuthSession,
    private readonly db: Firestore = firestore,
  ) {}

  async add(chunks: DocumentChunk[]): Promise<void> {
    for (let start = 0; start < chunks.length; start += batchSize) {
      const batch = writeBatch(this.db);
      for (const chunk of chunks.slice(start, start + batchSize)) {
        batch.set(this.reference(chunk.id), toFields(chunk));
      }

      await batch.commit();
    }
  }

  async list(): Promise<DocumentChunk[]> {
    const snapshot = await getDocs(this.collection());
    return snapshot.docs.map(toChunk);
  }

  async removeBySource(source: ChunkSource): Promise<void> {
    const matching =
      'sourceLabel' in source
        ? where('sourceLabel', '==', source.sourceLabel)
        : where('expenseId', '==', source.expenseId);

    const found = (await getDocs(query(this.collection(), matching))).docs;
    await this.deleteAll(found.filter((document) => matchesSource(toChunk(document), source)));
  }

  async removeAll(): Promise<void> {
    await this.deleteAll((await getDocs(this.collection())).docs);
  }

  private async deleteAll(documents: QueryDocumentSnapshot[]): Promise<void> {
    for (let start = 0; start < documents.length; start += batchSize) {
      const batch = writeBatch(this.db);
      for (const document of documents.slice(start, start + batchSize)) {
        batch.delete(document.ref);
      }

      await batch.commit();
    }
  }

  private collection() {
    return collection(this.db, 'users', this.requireUid(), 'chunks');
  }

  private reference(id: string) {
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) {
      throw new Error('That document id is not valid.');
    }

    return doc(this.db, 'users', this.requireUid(), 'chunks', id);
  }

  private requireUid(): string {
    const uid = this.session.userId();
    if (!uid) {
      throw new Error('You must be signed in to use your documents.');
    }
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) {
      throw new Error('That account id is not valid.');
    }
    return uid;
  }
}

function toFields(chunk: DocumentChunk): ChunkFields {
  return {
    text: chunk.text,
    sourceType: chunk.sourceType,
    sourceLabel: chunk.sourceLabel,
    expenseId: chunk.expenseId,
    embedding: chunk.embedding,
    createdAt: chunk.createdAt,
  };
}

function toChunk(document: QueryDocumentSnapshot): DocumentChunk {
  const data = document.data() as ChunkFields;

  return {
    id: document.id,
    text: data.text,
    sourceType: data.sourceType as ChunkSourceType,
    sourceLabel: data.sourceLabel,
    expenseId: data.expenseId ?? '',
    embedding: data.embedding,
    createdAt: data.createdAt,
  };
}
