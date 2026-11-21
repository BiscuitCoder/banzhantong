export type Child = { id: string; name: string; aliases: string; active: boolean };
export type Album = { id: string; name: string; count: number; createdAt: string };
export type Photo = {
  id: string; name: string; width: number; height: number;
  children: string[]; checkedEmpty: boolean; trashed: boolean;
};
export type Stats = {
  totalChildren: number; coveredChildren: number; totalPhotos: number;
  boundPhotos: number; emptyPhotos: number; unmarkedPhotos: number; trashPhotos: number;
  children: (Child & { count: number })[];
};
export type PhotoPage = { photos: Photo[]; total: number; page: number; pages: number };
export type Filter = 'all' | 'unmarked' | 'bound' | 'empty' | 'trash';
export type ExportJob = {
  id: string; albumId: string; status: 'running' | 'done' | 'failed';
  path: string; photos: number; copies: number; completed: number;
  failures: { file: string; error: string }[]; createdAt: string;
};
export type ImportResult = { albumId: string; added: number; existing: number; failures: { file: string; error: string }[] };
