export type Child = { id: string; name: string; aliases: string; active: boolean; original?: string; group?: string; classId?: string; links?: number };
export type SchoolClass = { id: string; name: string; kids: Child[] };
export type Album = { groups?: Pick<SchoolClass, "id" | "name">[]; id: string; name: string; count: number; createdAt: string };
export type Photo = {
  id: string; name: string; width: number; height: number;
  children: string[]; checkedEmpty: boolean; trashed: boolean; version?: string; replacementId?: string | null;
};
export type Stats = {
  totalChildren: number; coveredChildren: number; totalPhotos: number;
  boundPhotos: number; emptyPhotos: number; unmarkedPhotos: number; trashPhotos: number;
  children: (Child & { count: number })[];
};
export type PhotoList = { photos: Photo[]; total: number };
export type Filter = 'all' | 'unmarked' | 'bound' | 'empty' | 'trash';
export type ExportJob = {
  id: string; albumId: string; status: 'running' | 'done' | 'failed';
  path: string; photos: number; copies: number; completed: number;
  failures: { file: string; error: string }[]; createdAt: string;
};
export type ImportResult = { albumId: string; added: number; existing: number; failures: { file: string; error: string }[] };

export type Delivery = { to: string; sent: number; status: 'sending' | 'sent' | 'failed'; error?: string };
export type ExportRecord = ExportJob & { name?: string; folderName?: string; bytes: number; missing: number; parts: number; issue?: string; delivery?: Delivery };
