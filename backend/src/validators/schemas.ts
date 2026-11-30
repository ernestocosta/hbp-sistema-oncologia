import { z } from 'zod';
import { isSafeText } from './text-safety';

export const ROLE_VALUES = ['admin', 'editor', 'visualizador'] as const;
export const STATUS_VALUES = [
  'inicio_tratamento',
  'continuacao_tratamento',
  'tratamento_finalizado',
  'tratamento_suspenso',
  'obito',
  'aguardando_retorno',
  'atrasado',
] as const;

export const uuidSchema = z.string().uuid('ID inválido');
export const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve estar no formato AAAA-MM-DD');
export const nullableDate = z.union([dateSchema, z.null(), z.literal('')]).optional();

// Áreas usadas para separar os relatórios (ver migration diagnoses_specialty).
export const SPECIALTY_VALUES = ['oncologia', 'hematologia', 'outras'] as const;

// Lista vinda da query string: aceita "a,b,c" ou ?x=a&x=b.
export function csvList<T extends z.ZodTypeAny>(item: T) {
  return z.preprocess((v) => {
    if (v === undefined || v === null || v === '') return undefined;
    const raw = Array.isArray(v) ? v : String(v).split(',');
    const out = raw.map((s) => String(s).trim()).filter(Boolean);
    return out.length > 0 ? out : undefined;
  }, z.array(item).max(300).optional());
}

// Mensagem usada por todos os campos de texto livre para bloquear mojibake
// (CP437 box-drawing, Latin-1 remojibaked, setas mal codificadas).
const MOJIBAKE_MSG = 'Texto contém caracteres com codificação inválida. Digite manualmente sem copiar/colar de fontes externas.';

// Helper: string com validação de tamanho E de encoding seguro
const safeString = (min = 2, max?: number) => {
  let s = z.string().min(min, `Mínimo ${min} caracteres`);
  if (max) s = s.max(max);
  return s.refine(isSafeText, { message: MOJIBAKE_MSG });
};

// ===== Auth =====
export const loginSchema = z
  .object({
    identifier: z.string().trim().min(1).optional(),
    email: z.string().trim().min(1).optional(),
    usuario: z.string().trim().min(1).optional(),
    password: z.string().min(1, 'Senha obrigatória').optional(),
    senha: z.string().min(1).optional(),
  })
  .refine(
    (v) => Boolean(v.identifier || v.email || v.usuario),
    { message: 'Informe o usuário ou e-mail', path: ['identifier'] },
  )
  .refine((v) => Boolean(v.password || v.senha), {
    message: 'Senha obrigatória',
    path: ['password'],
  })
  .transform((v) => ({
    identifier: (v.identifier || v.email || v.usuario)!.trim(),
    password: (v.password || v.senha)!,
  }));

export const refreshSchema = z.object({
  refreshToken: z.string().min(10),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, 'Mínimo 8 caracteres'),
});

export const requestPasswordResetSchema = z.object({
  email: z.string().email(),
});

export const performPasswordResetSchema = z.object({
  token: z.string().min(10),
  newPassword: z.string().min(8),
});

// ===== Users =====
export const createUserSchema = z.object({
  email: z.string().email(),
  fullName: safeString(3),
  password: z.string().min(8),
  roles: z.array(z.enum(ROLE_VALUES)).min(1, 'Informe ao menos um perfil'),
  active: z.boolean().optional(),
});

export const updateUserSchema = z.object({
  fullName: safeString(3).optional(),
  active: z.boolean().optional(),
  roles: z.array(z.enum(ROLE_VALUES)).min(1).optional(),
  password: z.string().min(8).optional(),
});

// ===== Doctors / Diagnoses / Protocols (catálogos) =====
export const doctorSchema = z.object({
  name: safeString(2),
  crm: z.string().max(50).optional().nullable(),
  specialty: safeString(2, 100).optional().nullable(),
  active: z.boolean().optional(),
});

export const diagnosisSchema = z.object({
  name: safeString(2),
  cid: z.string().max(20).optional().nullable(),
  description: z
    .string()
    .refine(isSafeText, { message: MOJIBAKE_MSG })
    .optional()
    .nullable(),
  specialty: z.enum(SPECIALTY_VALUES).optional(),
  active: z.boolean().optional(),
});

export const protocolSchema = z.object({
  name: safeString(2),
  description: z
    .string()
    .refine(isSafeText, { message: MOJIBAKE_MSG })
    .optional()
    .nullable(),
  totalCycles: z.number().int().positive().optional().nullable(),
  active: z.boolean().optional(),
});

// ===== Patient =====
export const patientSchema = z.object({
  name: safeString(2),
  birthDate: nullableDate,
  soulmvAttendance: z.string().max(100).optional().nullable(),
  medicalRecord: z.string().max(100).optional().nullable(),
  // Telefone e plano de saúde: colunas adicionadas direto em produção fora
  // do fluxo de migration (ver backend/src/db/migrations/20260813000000_patient_contact_fields.ts).
  // Ficam opcionais aqui e a rota só persiste se a coluna realmente existir.
  phone: z.string().max(30).optional().nullable(),
  healthPlan: z.string().max(150).optional().nullable(),
});

// ===== Treatment =====
export const treatmentSchema = z.object({
  patientId: uuidSchema,
  diagnosisId: uuidSchema.nullable().optional(),
  protocolId: uuidSchema.nullable().optional(),
  doctorId: uuidSchema.nullable().optional(),
  cycle: z.string().max(50).optional().nullable(),
  startDate: nullableDate,
  lastTreatmentDate: nullableDate,
  nextTreatmentDate: nullableDate,
  observation: z
    .string()
    .refine(isSafeText, { message: MOJIBAKE_MSG })
    .optional()
    .nullable(),
  status: z.enum(STATUS_VALUES),
  referenceMonth: z.number().int().min(1).max(12),
  referenceYear: z.number().int().min(2000).max(2100),
});

export const treatmentUpdateSchema = treatmentSchema.partial().extend({
  patientId: uuidSchema.optional(),
});

export const treatmentWithPatientSchema = z.object({
  patient: patientSchema.extend({ id: uuidSchema.optional() }),
  treatment: treatmentSchema.omit({ patientId: true }).partial({ status: true, referenceMonth: true, referenceYear: true }),
});

// ===== Observations =====
export const observationSchema = z.object({
  patientId: uuidSchema,
  treatmentId: uuidSchema.optional().nullable(),
  content: z
    .string()
    .min(1)
    .max(5000)
    .refine(isSafeText, { message: MOJIBAKE_MSG }),
});

// ===== Filtros listagem de tratamentos =====
export const treatmentListQuery = z.object({
  search: z.string().optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
  year: z.coerce.number().int().optional(),
  doctorId: uuidSchema.optional(),
  diagnosisId: uuidSchema.optional(),
  protocolId: uuidSchema.optional(),
  status: z.enum(STATUS_VALUES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(500).default(50),
  sortBy: z.enum(['nextTreatmentDate', 'patientName', 'referenceYear', 'createdAt']).default('referenceYear'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

// ===== Filtros listagem de pacientes (agrupada por prontuário) =====
export const patientListQuery = z.object({
  search: z.string().optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
  year: z.coerce.number().int().optional(),
  doctorId: uuidSchema.optional(),
  diagnosisId: uuidSchema.optional(),
  protocolId: uuidSchema.optional(),
  status: z.enum(STATUS_VALUES).optional(),
  doctorIds: csvList(uuidSchema),
  diagnosisIds: csvList(uuidSchema),
  protocolIds: csvList(uuidSchema),
  statuses: csvList(z.enum(STATUS_VALUES)),
  specialty: z.enum(SPECIALTY_VALUES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(10),
  sortBy: z.enum(['name', 'nextTreatmentDate']).default('name'),
});
