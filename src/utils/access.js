// Lista de acceso de la organizacion: un documento por correo autorizado en
// orgData/{orgId}/members/{correo en minusculas}. Las reglas de Firestore son
// las que de verdad protegen los datos; esta comprobacion solo evita que una
// cuenta no autorizada entre a una pantalla vacia llena de errores.

export const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

export const memberDocPath = (orgId, email) => ['orgData', orgId, 'members', normalizeEmail(email)];

// Devuelve 'allowed', 'denied' o 'unknown'.
// 'unknown' = no se pudo consultar (sin conexion, sin cache): se deja pasar
// porque el servidor igual rechazara lo que no corresponda, y asi no se bloquea
// a un usuario autorizado que abre la app sin red.
export async function resolveAccess(user, fetchMemberExists) {
  const email = normalizeEmail(user?.email);
  if (!user || !email || !user.emailVerified) return 'denied';
  try {
    return (await fetchMemberExists(email)) ? 'allowed' : 'denied';
  } catch (error) {
    return error?.code === 'permission-denied' ? 'denied' : 'unknown';
  }
}
