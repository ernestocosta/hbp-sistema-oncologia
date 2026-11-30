import { Navigate, useParams } from 'react-router-dom';

/**
 * Mantido por compatibilidade com links antigos para /pacientes/:id.
 * A ficha do paciente agora abre como painel sobre a lista agrupada em
 * /pacientes (ver PatientDetailPanel), então só redirecionamos pra lá.
 */
export function PacienteDetailPage() {
  const { id = '' } = useParams();
  return <Navigate to={`/pacientes?open=${id}`} replace />;
}
