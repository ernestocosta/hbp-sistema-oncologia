export type AppRole = 'admin' | 'editor' | 'visualizador';

export const ALL_ROLES: AppRole[] = ['admin', 'editor', 'visualizador'];

export type TreatmentStatus =
  | 'inicio_tratamento'
  | 'continuacao_tratamento'
  | 'tratamento_finalizado'
  | 'tratamento_suspenso'
  | 'obito'
  | 'aguardando_retorno'
  | 'atrasado';

export interface AuthUserPayload {
  sub: string; // user id
  email: string;
  fullName: string;
  roles: AppRole[];
  pending?: boolean; // true => sem perfil ativo, aguardando admin
}

export interface UserRecord {
  id: string;
  email: string;
  full_name: string;
  password_hash: string | null;
  soulmv_user: string | null;
  auth_source: 'local' | 'soulmv';
  active: boolean;
  last_login_at: Date | null;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
}
