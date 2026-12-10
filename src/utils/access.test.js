import { describe, expect, it } from 'vitest';
import { memberDocPath, normalizeEmail, resolveAccess } from './access';

const verified = { email: 'Farmacia@Example.com', emailVerified: true };

describe('normalizeEmail', () => {
  it('pasa a minusculas y quita espacios', () => {
    expect(normalizeEmail('  Ana@Mail.COM ')).toBe('ana@mail.com');
    expect(normalizeEmail(null)).toBe('');
  });

  it('arma la ruta del documento de miembro con el correo normalizado', () => {
    expect(memberDocPath('hsvp', 'Ana@Mail.com')).toEqual(['orgData', 'hsvp', 'members', 'ana@mail.com']);
  });
});

describe('resolveAccess', () => {
  it('permite a un correo verificado que esta en la lista', async () => {
    const seen = [];
    const result = await resolveAccess(verified, async (email) => { seen.push(email); return true; });
    expect(result).toBe('allowed');
    expect(seen).toEqual(['farmacia@example.com']);
  });

  it('niega a un correo que no esta en la lista', async () => {
    expect(await resolveAccess(verified, async () => false)).toBe('denied');
  });

  it('niega sin consultar si el correo no esta verificado o no existe', async () => {
    const fail = async () => { throw new Error('no deberia consultar'); };
    expect(await resolveAccess({ email: 'a@b.com', emailVerified: false }, fail)).toBe('denied');
    expect(await resolveAccess({ email: '', emailVerified: true }, fail)).toBe('denied');
    expect(await resolveAccess(null, fail)).toBe('denied');
  });

  it('niega si las reglas rechazan la lectura', async () => {
    const denied = async () => { throw Object.assign(new Error('x'), { code: 'permission-denied' }); };
    expect(await resolveAccess(verified, denied)).toBe('denied');
  });

  it('deja pasar si no se pudo consultar por falta de conexion', async () => {
    const offline = async () => { throw Object.assign(new Error('x'), { code: 'unavailable' }); };
    expect(await resolveAccess(verified, offline)).toBe('unknown');
  });
});
